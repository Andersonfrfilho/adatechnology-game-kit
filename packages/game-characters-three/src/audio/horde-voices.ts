import type { Vec3 } from '@adatechnology/game-contracts'
import { BALANCE, STATE } from '@adatechnology/game-crowd'
import type { CrowdStore } from '@adatechnology/game-crowd'

import type { SpokenVoice, VoiceMoment } from './sound'

/** When the dead that are near make themselves heard (seconds, metres; design values). */
export const HORDE_VOICE = {
  /** How often it is looked again at who is near. */
  looksEvery: 0.25,
  /** One that found no voice free tries again after this. */
  retries: 0.3,
  /** The nearest ones are heard, as many as `heard`, no farther than `near`. One of them breathes and goes on as long as it is near; the rest call. */
  near: 14,
  heard: 4,
  /** From one breath of the nearest to its next: a take lasts 4.2 s, so one goes out as the next comes in. */
  breathes: [4.2, 4.4],
  /** One that sees someone for the first time from within this. */
  notices: 22,
  /** The others that see someone call out again and again, each at its own time. */
  calls: [3.5, 7],
  /** And one that sees nobody groans. */
  groans: [5, 11],
  /** Between the calls of two bodies: one after the other, never a choir. */
  between: 1.6,
  /** From this near it goes for them. */
  lunges: 1.9,
  lungesEvery: [2.2, 3.4],
  /** With someone in its hands. */
  holds: [1.6, 2.6],
  /** With its mouth full. */
  chews: [0.7, 1.3],
  /** One that is hit grunts, and not again before this: a burst is one grunt. */
  hurts: 0.7,
  mouthUp: 1.5,
  mouthDown: 0.3,
} as const

type Range = readonly [from: number, to: number]
type Speaker = { identity: number; breath: number; call: number }
type HordeMoment = Extract<VoiceMoment, 'breath' | 'idle' | 'notice' | 'chase' | 'attack' | 'feed' | 'hurt'>

/** A body has one mouth: a voice cuts one of a lower rank short and waits for the others. `lasts`: seconds the mouth is taken. */
const MOUTH: Readonly<Record<HordeMoment, { readonly rank: number; readonly lasts: number }>> = {
  breath: { rank: 0, lasts: 4.2 },
  idle: { rank: 1, lasts: 2 },
  notice: { rank: 2, lasts: 1.6 },
  chase: { rank: 2, lasts: 1.4 },
  feed: { rank: 2, lasts: 0.6 },
  attack: { rank: 3, lasts: 1.4 },
  hurt: { rank: 4, lasts: 0.7 },
}
/** The ones that wait for each other from body to body. */
const TAKES_TURNS: ReadonlySet<HordeMoment> = new Set(['idle', 'notice', 'chase'])

export type HordeVoicesOptions = {
  /** Who plays them: `CharacterSound.say`, or the host's own. What it gives back is cut short when the body dies or says something else. */
  readonly play: (moment: VoiceMoment, position: Vec3, row: number) => SpokenVoice | null | undefined
  /** Whether that body is eating: it chews and does not call. */
  readonly isEating?: (identity: number) => boolean
  readonly random?: () => number
}

export type HordeVoices = {
  /** Each frame, with where the listener is. */
  update(dt: number, store: CrowdStore, listener: { readonly x: number; readonly z: number }): void
  /** Something hit that body and it still stands: it grunts. */
  struck(store: CrowdStore, row: number): void
  clear(): void
}

/**
 * The voices of a horde, by what each body is doing. The nearest one breathes, so there is always something of them in the air; the others near call
 * out that they see someone, one after the other, or groan when they see nobody. Whoever is within reach screams as it goes for them, snarls with
 * them in its hands and chews when it eats. A body has one voice at a time and it ends with the body. A host that uses this leaves the crowd's own
 * groans (`CrowdTraits.moans`) out.
 */
export function createHordeVoices(options: HordeVoicesOptions): HordeVoices {
  const random = options.random ?? Math.random
  const within = ([from, to]: Range): number => from + (to - from) * random()
  const speakers: Speaker[] = Array.from({ length: HORDE_VOICE.heard }, () => ({ identity: -1, breath: 0, call: 0 }))
  const nearest = new Int32Array(HORDE_VOICE.heard)
  const nearestAt = new Float64Array(HORDE_VOICE.heard)
  /** Who has noticed someone and not lost them since. */
  const aware = new Set<number>()
  /** Seconds before each may grunt again. */
  const sore = new Map<number, number>()
  /** What each body is saying now. */
  const mouths = new Map<number, { readonly rank: number; readonly voice: SpokenVoice | null | undefined; left: number }>()
  let looksIn = 0
  let turnIn = 0
  let breather = -1

  const isUp = (store: CrowdStore, row: number): boolean => !store.crawl[row] && store.balance[row] !== BALANCE.FALLEN
  const mouthOf = (store: CrowdStore, row: number): Vec3 => [store.x[row]!, store.y[row]! + (isUp(store, row) ? HORDE_VOICE.mouthUp : HORDE_VOICE.mouthDown), store.z[row]!]
  const isAfter = (state: number): boolean => state === STATE.CHASE || state === STATE.GRAB
  const distanceOf = (store: CrowdStore, row: number, listener: { readonly x: number; readonly z: number }): number => Math.hypot(store.x[row]! - listener.x, store.z[row]! - listener.z)
  const rowOf = (store: CrowdStore, identity: number): number => {
    for (let row = 0; row < store.n; row++) if (store.identity[row] === identity) return row
    return -1
  }

  /** Whether it said it: a mouth busy with something that matters as much stays with it, and calls wait for their turn. */
  const say = (moment: HordeMoment, store: CrowdStore, row: number): boolean => {
    const identity = store.identity[row]!
    const { rank, lasts } = MOUTH[moment]
    const now = mouths.get(identity)
    if (now && now.rank >= rank) return false
    if (TAKES_TURNS.has(moment) && turnIn > 0) return false
    const voice = options.play(moment, mouthOf(store, row), row)
    // the mix had no voice for it: it said nothing
    if (voice === null) return false
    if (TAKES_TURNS.has(moment)) turnIn = HORDE_VOICE.between
    now?.voice?.stop()
    mouths.set(identity, { rank, left: lasts, voice })
    return true
  }

  /** The dead for good say nothing more. */
  const hush = (dt: number, store: CrowdStore): void => {
    for (const [identity, mouth] of mouths) {
      mouth.left -= dt
      if (rowOf(store, identity) < 0) mouth.voice?.stop()
      else if (mouth.left > 0) continue
      mouths.delete(identity)
    }
  }

  /** The nearest first, without a list of its own each time. */
  const rank = (row: number, distance: number): void => {
    if (distance > HORDE_VOICE.near) return
    for (let place = 0; place < nearest.length; place++) {
      if (nearest[place]! >= 0 && nearestAt[place]! <= distance) continue
      nearest.copyWithin(place + 1, place, nearest.length - 1)
      nearestAt.copyWithin(place + 1, place, nearestAt.length - 1)
      nearest[place] = row
      nearestAt[place] = distance
      return
    }
  }

  /** One that sees someone calls out; several at once do it one after the other. */
  const notice = (store: CrowdStore, listener: { readonly x: number; readonly z: number }): void => {
    let caller = -1
    let callerAt: number = HORDE_VOICE.notices
    for (let row = 0; row < store.n; row++) {
      const identity = store.identity[row]!
      const state = store.state[row]!
      if (state === STATE.WANDER) aware.delete(identity)
      const distance = distanceOf(store, row, listener)
      rank(row, distance)
      if (isAfter(state) && distance < callerAt && !aware.has(identity)) {
        caller = row
        callerAt = distance
      }
    }
    if (caller >= 0 && say('notice', store, caller)) aware.add(store.identity[caller]!)
  }

  /** The bodies that are near keep their place and their time; the free places go to the ones that came nearer. */
  const seat = (store: CrowdStore): void => {
    // the same one until it is no longer among them: a breath that jumps from body to body leaves holes
    if (!nearest.some((row) => row >= 0 && store.identity[row] === breather)) breather = nearest[0]! < 0 ? -1 : store.identity[nearest[0]!]!
    for (const speaker of speakers) {
      const place = nearest.findIndex((row) => row >= 0 && store.identity[row] === speaker.identity)
      if (place < 0) speaker.identity = -1
      else nearest[place] = -1
    }
    for (const row of nearest) {
      if (row < 0) continue
      const free = speakers.find(({ identity }) => identity < 0)
      if (!free) return
      free.identity = store.identity[row]!
      free.breath = random() * 0.5
      free.call = within(HORDE_VOICE.calls) * random()
    }
  }

  const forgetGone = (store: CrowdStore): void => {
    if (aware.size <= store.n) return
    for (const identity of aware) if (rowOf(store, identity) < 0) aware.delete(identity)
  }

  /** What it has to say now, and how long until the next. */
  const callOf = (identity: number, store: CrowdStore, row: number, distance: number): readonly [moment: HordeMoment | undefined, next: Range] => {
    const state = store.state[row]!
    if (options.isEating?.(identity)) return ['feed', HORDE_VOICE.chews]
    if (state === STATE.GRAB) return ['chase', HORDE_VOICE.holds]
    if (state === STATE.CHASE && distance < HORDE_VOICE.lunges && isUp(store, row)) return ['attack', HORDE_VOICE.lungesEvery]
    // the nearest breathes, and that is all of it until it can reach someone
    if (identity === breather) return [undefined, HORDE_VOICE.lungesEvery]
    if (isAfter(state)) return ['notice', HORDE_VOICE.calls]
    return state === STATE.WANDER ? ['idle', HORDE_VOICE.groans] : [undefined, HORDE_VOICE.calls]
  }

  const speak = (speaker: Speaker, dt: number, store: CrowdStore, listener: { readonly x: number; readonly z: number }): void => {
    speaker.breath -= dt
    speaker.call -= dt
    const breathes = speaker.identity === breather && speaker.breath <= 0
    if (!breathes && speaker.call > 0) return
    const row = rowOf(store, speaker.identity)
    if (row < 0) {
      speaker.identity = -1
      return
    }
    if (speaker.call <= 0) {
      const [moment, next] = callOf(speaker.identity, store, row, distanceOf(store, row, listener))
      // one that has to wait for its turn tries again right after
      speaker.call = !moment || say(moment, store, row) ? within(next) : HORDE_VOICE.between * (0.3 + 0.7 * random())
    }
    if (breathes) speaker.breath = say('breath', store, row) ? within(HORDE_VOICE.breathes) : HORDE_VOICE.retries
  }

  return {
    update(dt, store, listener) {
      looksIn -= dt
      turnIn -= dt
      for (const [identity, left] of sore) {
        if (left > dt) sore.set(identity, left - dt)
        else sore.delete(identity)
      }
      hush(dt, store)
      if (looksIn <= 0) {
        looksIn = HORDE_VOICE.looksEvery
        nearest.fill(-1)
        notice(store, listener)
        seat(store)
        forgetGone(store)
      }
      for (const speaker of speakers) if (speaker.identity >= 0) speak(speaker, dt, store, listener)
    },
    struck(store, row) {
      const identity = store.identity[row]!
      if (sore.has(identity)) return
      sore.set(identity, HORDE_VOICE.hurts)
      say('hurt', store, row)
    },
    clear() {
      for (const speaker of speakers) speaker.identity = -1
      for (const { voice } of mouths.values()) voice?.stop()
      mouths.clear()
      aware.clear()
      sore.clear()
      looksIn = 0
      turnIn = 0
      breather = -1
    },
  }
}

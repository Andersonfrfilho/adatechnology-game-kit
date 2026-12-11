/**
 * The time of a throw (TA.5.0, specs/025-matriz-de-acoes/design/TA5-arremesso.md): the clip of the body says when each phase happens, the timeline plays it and says when the thing leaves the
 * hand. Pure: no engine, no clock of its own, no room. The clip's events are the data (`phase` five times: prepare, arm, accelerate, release, follow; `hold`; `pin`; `release`):
 *  - the clip plays to `hold` and waits there while the button is held (the charge: the longer it waits, the faster it goes, `speedOf(heldSeconds)`); `letGo` lets it run on;
 *  - `pin` comes before `release`: the pin is pulled before the hand opens (only a weapon whose contract `requires` it);
 *  - at `release` the thing leaves the hand along the way the hand is moving, at the speed of the charge, if the contract's requirements are met: a weapon that must be `lit` and is not
 *    does not leave the hand and the throw is aborted.
 * The release is sampled from the hand of the skeleton at the release step, not from the aim: the hand is the truth. Nothing is allocated past `begin`.
 */
import { rotateVector } from './hand-math'
import type { QuatTuple, Vec3Tuple } from './hand-math'

/** What the timeline reads of a throw's contract (`ThrowSpec` of game-weapons): what must be done before the release. */
export interface ThrowTimelineSpec {
  readonly requires?: readonly ('pin' | 'lit')[]
}

/** What the timeline reads of the clip (`PoseClip` of game-characters): its length and its events. */
export interface ThrowTimelineClip {
  readonly duration: number
  readonly events?: readonly { readonly t: number; readonly type: string; readonly data?: Readonly<Record<string, unknown>> }[]
}

/** The hand of the skeleton in the world at a step: where it is, how it is turned and how it moves (m/s). */
export interface ThrowHand {
  readonly position: Vec3Tuple
  readonly quaternion: QuatTuple
  readonly velocity: Vec3Tuple
}

export interface ThrowRelease {
  readonly position: Vec3Tuple
  readonly velocity: Vec3Tuple
  readonly quaternion: QuatTuple
  /** The time (the clock `begin` and `letGo` use) at which the thing left the hand. */
  readonly at: number
  /** Seconds the charge was held at the armed position. */
  readonly held: number
}

export interface ThrowTimeline {
  /** Starts a throw at time `at` (s). `speedOf(heldSeconds)` is the speed (m/s) a charge held that long gives (`throwSpeedOf` of game-weapons, with the thing's mass). Throws when the clip has no `release`, or a required `pin` is missing or after it. */
  begin(spec: ThrowTimelineSpec, clip: ThrowTimelineClip, at: number, speedOf: (heldSeconds: number) => number): void
  /** The button was released at time `at`: the charge stops growing and the clip runs on from the armed position. */
  letGo(at: number): void
  /** Advances `dt` seconds; returns the release in the step the thing leaves the hand (once), else null. `lit`: the fuse or the rag is burning now. */
  step(dt: number, hand: ThrowHand, lit?: boolean): ThrowRelease | null
  /** The name of the phase the clip is in (`hold` while the charge waits), null when no throw is going on, was aborted or has ended. */
  readonly phase: string | null
  /** The pin has been pulled in this throw. */
  readonly pinPulled: boolean
}

const eventTime = (clip: ThrowTimelineClip, type: string): number | undefined => clip.events?.find((event) => event.type === type)?.t

const FORWARD: Vec3Tuple = [0, 0, -1]

export function createThrowTimeline(): ThrowTimeline {
  let clip: ThrowTimelineClip | null = null
  let needs: readonly ('pin' | 'lit')[] = []
  let speedOf: (heldSeconds: number) => number = () => 0
  let holdAt = Infinity
  let pinAt = Infinity
  let releaseAt = 0
  let clock = 0
  let now = 0
  let holdSince = -1
  let letGoAt = -1
  let released = false
  let phase: string | null = null
  let pinPulled = false

  const phaseAt = (time: number): string | null => {
    let name: string | null = null
    for (const event of clip?.events ?? []) if (event.type === 'phase' && event.t <= time) name = typeof event.data?.name === 'string' ? event.data.name : name
    return name
  }

  const releaseOf = (hand: ThrowHand): ThrowRelease => {
    const held = holdSince < 0 ? 0 : Math.max(0, (letGoAt < 0 ? now : letGoAt) - holdSince)
    const [vx, vy, vz] = hand.velocity
    const length = Math.hypot(vx, vy, vz)
    const direction: Vec3Tuple = length > 1e-6 ? [vx / length, vy / length, vz / length] : rotateVector(hand.quaternion, FORWARD)
    const speed = speedOf(held)
    return { position: hand.position, quaternion: hand.quaternion, velocity: [direction[0] * speed, direction[1] * speed, direction[2] * speed], at: now, held }
  }

  return {
    begin(spec, newClip, at, newSpeedOf) {
      const release = eventTime(newClip, 'release')
      if (release === undefined) throw new Error('throw timeline: the clip has no release event')
      const requires = spec.requires ?? []
      const pin = eventTime(newClip, 'pin')
      if (requires.includes('pin') && (pin === undefined || pin > release)) throw new Error('throw timeline: the contract requires the pin, which the clip must pull before the release')
      const hold = eventTime(newClip, 'hold')
      if (hold !== undefined && hold > release) throw new Error('throw timeline: the clip holds after its release')
      clip = newClip
      needs = requires
      speedOf = newSpeedOf
      holdAt = hold ?? Infinity
      pinAt = pin ?? Infinity
      releaseAt = release
      clock = 0
      now = at
      holdSince = -1
      letGoAt = -1
      released = false
      pinPulled = false
      phase = phaseAt(0)
    },
    letGo(at) {
      if (letGoAt < 0) letGoAt = at
    },
    step(dt, hand, lit = false) {
      if (!clip || phase === null) return null
      let remaining = Math.max(0, dt)
      let out: ThrowRelease | null = null
      while (remaining > 0 && clip) {
        const waiting = clock >= holdAt && letGoAt < 0 && !released
        if (waiting) {
          now += remaining
          remaining = 0
          break
        }
        // never run past the hold while the button is down, nor past the release in one go: each is its own instant
        const stop = !released && clock < releaseAt ? releaseAt : clip.duration
        const hold = clock < holdAt && letGoAt < 0 ? holdAt : Infinity
        const target = Math.min(stop, hold, clock + remaining)
        const used = target - clock
        if (used <= 0) break // a remainder too small for the clock to move
        clock = target
        now += used
        remaining -= used
        if (clock >= holdAt && holdSince < 0) holdSince = now
        if (clock >= pinAt) pinPulled = true
        if (!released && clock >= releaseAt) {
          if (needs.includes('lit') && !lit) {
            phase = null
            clip = null
            return null
          }
          released = true
          out = releaseOf(hand)
        }
        if (clock >= clip.duration) {
          phase = null
          clip = null
          break
        }
      }
      if (clip) phase = clock >= holdAt && letGoAt < 0 && !released ? 'hold' : phaseAt(clock)
      return out
    },
    get phase() {
      return phase
    },
    get pinPulled() {
      return pinPulled
    },
  }
}

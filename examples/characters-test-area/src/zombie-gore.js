// What a hit on the dead shows and sounds like, all of it the kit's: the spray of a round (VFX), the blood on the floor and the walls (fluids), the blows and the voices.
import { BLOOD_OF } from '@adatechnology/game-contracts'
import { createCharacterSound, createFluidsBridge, createHordeVoices } from '@adatechnology/game-characters-three'

// the same drops the shooting range's targets throw
const SPRAY = { count: 4, speed: 3, radius: 3.4 }
const SPURT_SPEED = 4.5
const BODY_DEPTH = 0.24
const REFERENCE_JOULES = 500
const MAXIMUM_BLEEDERS = 20
/** @type {[number, number, number]} */
const DOWN = [0, -1, 0]
const CRUSH_WAYS = 5
const UNDEAD_TYPE = 'walker'

/** The radius of what a round's hole soaks, by its energy (design values). */
export const holeRadiusOf = (/** @type {number} */ energy) => 0.02 + 0.016 * Math.sqrt(energy / REFERENCE_JOULES)

/** @typedef {[number, number, number]} Point */
/** @typedef {{ blood: import('@adatechnology/game-characters-three').BloodLook | undefined, isOld: boolean, amount: number }} Flesh */
/** Where a wound is now, or where and which way it faces. @typedef {() => Point | { point: Point, direction: Point } | null} Place */
/** @typedef {(typeof BLOOD_OF)[keyof typeof BLOOD_OF]} WoundRule */
/** @typedef {{ at: Place, rule: WoundRule, body: Flesh, seconds: number, sinceDrop: number, sinceBeat: number }} Bleeder */
/** @typedef {import('@adatechnology/game-characters-three').VoiceMoment} VoiceMoment */

/** @type {Flesh} */
const FRESH = { blood: undefined, isOld: false, amount: 1 }
const SPARKS = { count: 14, speed: 6 }
const CLOTH_DUST = { count: 6, speed: 1.4 }

export function createGore(/** @type {import('@adatechnology/game-test-room').TestRoom} */ room, /** @type {import('@adatechnology/game-contracts').ModuleHost} */ host) {
  const blood = createFluidsBridge({ sink: room.fluids, film: room.film, spray: SPRAY, spurtSpeed: SPURT_SPEED })
  const voice = host.audio ? createCharacterSound(host.audio) : null
  /** @type {(identity: number) => boolean} */
  let isEating = () => false
  const voices = voice && createHordeVoices({ play: (moment, position) => voice.say(UNDEAD_TYPE, moment, position), isEating: (identity) => isEating(identity) })
  /** @type {Bleeder[]} */
  let bleeders = []
  const bleedFrom = (/** @type {Place} */ at, /** @type {WoundRule} */ rule, /** @type {Flesh} */ body) => {
    if (body.amount <= 0) return
    // past the most of them, the one with the least left to bleed gives way
    if (bleeders.length >= MAXIMUM_BLEEDERS) {
      const left = (/** @type {Bleeder} */ { rule: { seconds: whole }, seconds }) => whole - seconds
      bleeders.splice(bleeders.reduce((least, bleeder, n) => (left(bleeder) < left(bleeders[least]) ? n : least), 0), 1)
    }
    bleeders.push({ at, rule, body, seconds: 0, sinceDrop: 0, sinceBeat: Infinity })
  }
  /** The blood in the air, brown and less of it out of a body long dead: a dry one gives a puff of dust. */
  const spray = (/** @type {string} */ effect, /** @type {Point} */ point, /** @type {Point} */ normal, /** @type {number} */ scale, body = FRESH) => {
    if (body.amount <= 0) return void room.renderer.emit('dust', point, normal, 3, 0.8)
    host.effects?.play({ effect: body.isOld ? `${effect}_old` : effect, point, normal, scale: scale * Math.max(0.5, Math.sqrt(body.amount)) })
  }
  /** A bleeder says where it is, or where and which way it faces. */
  const placeOf = (/** @type {ReturnType<Place>} */ at) => /** @type {{ point?: Point } | null} */ (at)?.point ?? /** @type {Point | null} */ (at)
  /** One beat of an open limb, `force` 1 to 0: thrown out the way it faces, a little up. */
  const spurt = (/** @type {Bleeder} */ { at, rule, body }, /** @type {number} */ force) => {
    const end = /** @type {{ point: Point, direction: Point } | null} */ (at())
    if (!end) return
    const way = /** @type {Point} */ ([end.direction[0], end.direction[1] + 0.35, end.direction[2]])
    spray('blood_shot_out', end.point, way, rule.along * (0.35 + 0.65 * force), body)
    blood.bleed(end.point, rule.rate * force, /** @type {NonNullable<WoundRule['spurts']>} */ (rule.spurts).beat, way, true, body.blood)
    if (force > 0.4) blood.wound(end.point, body.blood, way)
  }
  const beyond = (/** @type {Point} */ point, /** @type {Point} */ direction, /** @type {number} */ depth) => /** @type {Point} */ (point.map((value, axis) => value + direction[axis] * depth))

  /** What every wound shows, whatever opened it: one table for the whole game (`BLOOD_OF`). `exit`: where it comes out, else where it went in. */
  /**
   * @param {import('@adatechnology/game-contracts').BloodWoundId} wound
   * @param {{ point: Point, exit?: Point, direction: Point, size?: number, placeOf?: Place, body?: Flesh }} where
   */
  const open = (wound, { point, exit = point, direction, size = 1, placeOf, body = FRESH }) => {
    const rule = BLOOD_OF[wound]
    const back = /** @type {Point} */ (direction.map((value) => -value))
    spray('blood_shot_in', point, back, rule.back * size, body)
    // threads of it both ways: with all of it behind the body who struck sees none
    if (rule.along > 0) spray('blood_shot_out', point, direction, 0.6 * rule.along * size, body)
    if (rule.along > 0 && exit !== point) spray('blood_shot_out', exit, back, rule.along * size, body)
    if (rule.spilt > 0) {
      blood.wound(exit, body.blood, direction)
      blood.bleed(exit, rule.spilt * size, 1, direction, true, body.blood)
    }
    if (rule.rate > 0 && placeOf) bleedFrom(placeOf, rule, body)
  }

  return {
    /**
     * A round that went in at `point`: spatter back, spray and drops on out of the other side.
     * @param {Point} point
     * @param {Point} direction
     * @param {number} energy
     * @param {Place} [placeOf]
     */
    round(point, direction, energy, placeOf, body = FRESH, { isHead = false, isThrough = false } = {}) {
      const size = Math.min(2.2, Math.max(0.6, Math.sqrt(energy / REFERENCE_JOULES)))
      open('round', { point, exit: beyond(point, direction, BODY_DEPTH), direction, size, placeOf, body })
      // under the shot, never over it
      const loud = Math.min(0.8, 0.45 + 0.2 * size)
      host.audio?.play({ sound: isHead ? 'round_bone' : 'round_in', position: point, volume: loud })
      if (isThrough) host.audio?.play({ sound: 'round_out', position: beyond(point, direction, BODY_DEPTH), volume: loud })
    },
    /** It is hit and lives: it grunts. */
    hurts: (/** @type {import('@adatechnology/game-crowd').CrowdStore} */ store, /** @type {number} */ row) => voices?.struck(store, row),
    /** A round stopped by a vest: torn cloth and a dull knock, no blood. */
    vest(/** @type {Point} */ point, /** @type {Point} */ direction) {
      room.renderer.emit('dust', point, /** @type {Point} */ (direction.map((value) => -value)), CLOTH_DUST.count, CLOTH_DUST.speed)
      host.bodySounds?.hit('shove', 'body', point, { energyJ: 260 })
    },
    /** A round stopped by a helmet, which flies off. */
    helmet(/** @type {Point} */ point) {
      room.renderer.emit('sparks', point, [0, 1, 0], SPARKS.count, SPARKS.speed)
      host.audio?.play({ sound: 'clang', position: point, volume: 1 })
    },
    /**
     * @param {Point} point
     * @param {Point} direction
     * @param {{ damage: string, sound: string, energy: number }} blow
     * @param {Place} [placeOf]
     */
    blow(point, direction, blow, placeOf, body = FRESH) {
      const isCut = blow.damage !== 'blunt'
      host.bodySounds?.hit(/** @type {Parameters<NonNullable<typeof host.bodySounds>['hit']>[0]} */ (blow.sound), 'body', point, { energyJ: blow.energy })
      open(isCut ? 'cut' : 'blunt', { point, direction, placeOf, body })
      if (isCut) host.audio?.play({ sound: 'flesh', position: point, volume: 1 })
    },
    rehearse(/** @type {Point} */ point, /** @type {Point} */ direction) {
      for (const effect of ['blood_shot_in', 'blood_shot_out']) spray(effect, point, direction, 1)
      blood.wound(point, undefined, DOWN)
      blood.bleed(point, 0.02, 1, DOWN)
    },
    severed: (/** @type {Point} */ point, body = FRESH) => {
      blood.burst('severed', point, body.blood)
      host.audio?.play({ sound: 'sever', position: point, volume: 1 })
    },
    /** A head that gives under a heel: it goes out along the floor, every way. */
    crushed(/** @type {Point} */ point, body = FRESH) {
      blood.burst('severed', point, body.blood)
      for (let n = 0; n < CRUSH_WAYS; n++) {
        const turn = (n / CRUSH_WAYS) * Math.PI * 2 + Math.random()
        const way = /** @type {Point} */ ([Math.cos(turn), 0.28, Math.sin(turn)])
        spray('blood_shot_out', point, way, 0.9, body)
        if (body.amount > 0) blood.wound([point[0] + way[0] * 0.16, 0.06, point[2] + way[2] * 0.16], body.blood, [way[0], -0.4, way[2]])
      }
      host.audio?.play({ sound: 'head_crush', position: point, volume: 1.2 })
    },
    died: (/** @type {number} */ x, /** @type {number} */ z, body = FRESH) => bleedFrom(() => [x, 0.15, z], BLOOD_OF.severed, body),
    /** Its teeth go in at `point`. */
    bitten(/** @type {Point} */ point, /** @type {Point} */ direction) {
      open('bite', { point, direction, size: 0.7 })
      voice?.voice(UNDEAD_TYPE, 'bite', point)
    },
    /** It goes on bleeding from `at`, as that wound does. */
    bleeds(/** @type {Place} */ at, /** @type {import('@adatechnology/game-contracts').BloodWoundId} */ wound, body = FRESH) { bleedFrom(at, BLOOD_OF[wound], body) },
    /** The flesh comes off in its teeth: it bleeds on from there, a throat in spurts. */
    torn(/** @type {() => Point} */ at, /** @type {Point} */ direction, /** @type {boolean} */ isArtery) {
      open(isArtery ? 'artery' : 'bite', { point: at(), direction, ...(isArtery ? {} : { placeOf: at }) })
      host.audio?.play({ sound: 'sever', position: at(), volume: 0.7 })
    },
    /** A piece torn out of one that lies there. */
    eaten(/** @type {Point} */ point) {
      open('bite', { point, direction: DOWN, size: 0.8 })
      voice?.voice(UNDEAD_TYPE, 'feed', point, 0.9)
    },
    /** What each of them says by what it is doing, each frame. `eating`: whether that one is at a body. */
    /**
     * @param {number} delta
     * @param {import('@adatechnology/game-crowd').CrowdStore} store
     * @param {Parameters<NonNullable<typeof voices>['update']>[2]} listener
     * @param {(identity: number) => boolean} [eating]
     */
    speak(delta, store, listener, eating) {
      if (eating) isEating = eating
      voices?.update(delta, store, listener)
    },
    /** The one bitten: teeth in the flesh, the cry of whoever it is, and the mouthful it takes off. */
    suffers(/** @type {Point} */ point, /** @type {boolean} */ isTorn) {
      voice?.player('hurt')
      if (isTorn) voice?.voice(UNDEAD_TYPE, 'feed', point)
    },
    heard: (/** @type {VoiceMoment} */ moment, /** @type {Point} */ position, type = UNDEAD_TYPE) => voice?.voice(type, moment, position),
    player: (/** @type {'grab' | 'bite' | 'hurt'} */ kind) => voice?.player(kind),
    update(/** @type {number} */ delta) {
      voice?.update(delta)
      for (const bleeder of bleeders) {
        bleeder.seconds += delta
        bleeder.sinceDrop += delta
        bleeder.sinceBeat += delta
        const { spurts } = bleeder.rule
        if (spurts && bleeder.seconds < spurts.seconds && bleeder.sinceBeat >= spurts.beat) {
          bleeder.sinceBeat = 0
          spurt(bleeder, 1 - bleeder.seconds / spurts.seconds)
        }
        if (bleeder.sinceDrop < bleeder.rule.every) continue
        const at = placeOf(bleeder.at())
        if (at) blood.bleed(at, bleeder.rule.rate * (1 - bleeder.seconds / bleeder.rule.seconds), bleeder.sinceDrop, DOWN, false, bleeder.body.blood)
        bleeder.sinceDrop = 0
      }
      bleeders = bleeders.filter(({ seconds, rule }) => seconds < rule.seconds)
    },
    clear() {
      bleeders = []
      voices?.clear()
    },
    dispose: () => voice?.dispose(),
  }
}

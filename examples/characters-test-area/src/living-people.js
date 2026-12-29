// People alive in the room: they walk about, run from the dead, are caught, bitten, get away sick or are eaten, and get up as one of them. Where they go is the crowd's (`createCivilians`, in the
// open), the bodies and the bites are the horde's, the struggle and the sickness are the ones of the player's avatar: here they are put together, one of each for each person.
import { DAMAGE_PRESETS, pointsFromEnergy, skeleton } from '@adatechnology/game-characters'
import { createAvatarSickness, createAvatarStruggle } from '@adatechnology/game-characters-three/testing'
import { drawUndeadLooks, turnedLookOf } from '@adatechnology/game-characters-undead'
import { BALANCE, STATE, createCivilians } from '@adatechnology/game-crowd'
import { PLAYER_DEFAULTS } from '@adatechnology/game-player'

import { createRoomFeast } from './impact-feast.js'
import { createPack, packNear } from './zombie-pack.js'

const { BITE_SECONDS, bitesFrom, bittenPartOf, packPoseOf } = skeleton
const RULES = PLAYER_DEFAULTS.numbers
const MOST_PEOPLE = 8
/** Design values: seconds one holds before it bites, rounds of its jaws, the share of those who shove it off in front of them, and the speed it is thrown back at (m/s). */
const HOLDS_FOR = [1.1, 2.2]
const ROUNDS = 2
const TORN_AT = 0.2
const SHOVES_FREE = 0.35
const SHOVED_BACK = 1.7
/** How fast a body is turned to where the hold wants it (1/s). */
const TURNED_BY = 8
const FALLS_FOR = 1.6
const FALLS_BACK = 1.3
const FEASTS_FOR = 28
const STAYS_DOWN = 30
const BITE_SOAKS = 0.05
const PACK_SOAKS = 0.014
/** What a round takes of a living body by where it goes in (head, trunk, arms, legs), of the points its energy is worth. */
const ROUND_TAKES = [2, 1, 0.45, 0.45, 0.55, 0.55]
/** More than any limb holds by. */
const SEVERS = 999
/** Never turns: seconds till it would. */
const NEVER = 1e9
/** Whoever runs calls out now and then (s), and how far each is heard (m). */
const CALLS_EVERY = [3.5, 7]
const HEARD = { scream: 24, voices: 17 }
const TALKS_EVERY = 5
/** Seconds before the same one screams again. */
const BREATH = 2.4
const VOICES = ['call', 'scream'].flatMap((moment) => ['male', 'female'].map((sex) => `person_${moment}_${sex}`))
/** m/s it runs from. */
const RUNS_FROM = 2.2

const healthy = [
  { colors: { body: 0xc68e6a, joint: 0xb07a5a, lid: 0xa97456, lip: 0xa8604f, hair: 0x2c1f16 }, clothes: { upper: 0x2f6f8f, lower: 0x2a3142, torn: 0, boots: 0x2b2420 }, hair: 'fade' },
  { colors: { body: 0x7a4e35, joint: 0x68412c, lid: 0x5f3b28, lip: 0x6f3d34, hair: 0x120d0a }, clothes: { upper: 0xd0a23a, lower: 0x394457, torn: 0, boots: 0x4a3a2e }, hair: 'ponytail' },
  { colors: { body: 0xd9a583, joint: 0xc49070, lid: 0xbb886a, lip: 0xb86a60, hair: 0x6a452a }, clothes: { upper: 0xb4483e, lower: 0x4a4a52, torn: 0, boots: 0x1e1e22 }, hair: 'norwood_3' },
  { colors: { body: 0x9c6a48, joint: 0x885a3c, lid: 0x7d5237, lip: 0x8a4c40, hair: 0x1b130e }, clothes: { upper: 0xe4e0d4, lower: 0x26406b, torn: 0, boots: 0x8a857c }, hair: 'bob' },
]
/** @typedef {[number, number, number]} Point */
/** What a pack reads of a room, here of a person held by it. @typedef {import('@adatechnology/game-test-room').TestRoom & { avatar: { skeleton: import('@adatechnology/game-characters').skeleton.Skeleton, holdYaw: (yaw: number | null) => void } }} PackRoom */
/** @typedef {import('./zombie-pack.js').PackBite} PackBite */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').Region} Region */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde} MannequinHorde */
/** @typedef {import('@adatechnology/game-characters-three').HordeCivilian} HordeCivilian */
/** @typedef {import('@adatechnology/game-characters-three/testing').AvatarStruggle} AvatarStruggle */
/** One of the crowd's civilians, as the horde draws it. @typedef {import('@adatechnology/game-crowd').Civilian & { action?: HordeCivilian['action'], limp?: HordeCivilian['limp'] }} Person */
/**
 * @typedef {object} Hold
 * @property {number} identity
 * @property {number} bearing
 * @property {boolean} isFront
 * @property {import('@adatechnology/game-characters').skeleton.BiteSite} site
 * @property {'L' | 'R'} side
 * @property {number} seconds
 * @property {boolean} shoves
 * @property {'hold' | 'bite' | 'tear'} moment
 * @property {number} since
 * @property {boolean} isIn
 * @property {boolean} isTorn
 * @property {import('@adatechnology/game-characters').skeleton.BiteHold | null} plan
 * @property {AvatarStruggle | null} struggle
 */
/** @typedef {{ identity: number, rises: number, lain: number, turns: number, isDone: boolean, pulled: { region: Region, by: number } | null }} Fallen */
/**
 * @typedef {object} Fate
 * @property {Hold | null} hold
 * @property {ReturnType<typeof createPack> | null} pack
 * @property {AvatarStruggle | null} struggle
 * @property {number} torn
 * @property {import('@adatechnology/game-characters-three/testing').AvatarSickness | null} sickness
 * @property {{ site: import('@adatechnology/game-characters').skeleton.BittenSite, side: 'L' | 'R' } | null} wound
 * @property {Fallen | null} body
 * @property {ReturnType<typeof createRoomFeast> | null} feast
 * @property {number} callsIn
 */
/** @typedef {{ away: number[], by: number, isThroat: boolean, torn?: Parameters<ReturnType<typeof createRoomFeast>['begin']>[2], pulled?: Fallen['pulled'], turns?: boolean }} Death */

/** The falls solved by the build are those of these bodies (horde-falls.mjs): the people have the same ones, alive. Men and women in turns. */
const bodiesOf = (/** @type {number} */ seed) => {
  const drawn = drawUndeadLooks(seed)
  const [men, women] = ['male', 'female'].map((sex) => drawn.filter((look) => look.sex === sex))
  return healthy.map((worn, n) => {
    const { sex, stature, build, age, muscularity } = (n % 2 ? women : men)[Math.floor(n / 2)]
    const { boots, ...clothes } = worn.clothes
    return { sex, stature, build, age, muscularity, ...worn, clothes, wear: { uniform: { cloth: clothes.lower, gear: boots, isPlain: true } }, coverJoints: 'all' }
  })
}
const castOf = (/** @type {number} */ k) => `turned_person_${k % healthy.length}`
/** How they look alive, and each of them once turned, for the horde. */
export const peopleLooks = (/** @type {number} */ seed) => {
  // the clothes hang the same on them alive and dead: only the rot is missing
  const alive = bodiesOf(seed).map((look, k) => ({ ...look, decay: { amount: 0, seed: k + 1, wounds: 0, filth: 0, fed: 0 } }))
  return { alive, turned: alive.map((look, k) => turnedLookOf({ ...look, cast: castOf(k) }, k + 1)) }
}

const between = (/** @type {number[]} */ [least, most]) => least + Math.random() * (most - least)
const wrapped = (/** @type {number} */ angle) => Math.atan2(Math.sin(angle), Math.cos(angle))
/** How the two stand while the horde has not drawn them: the bite goes on out of sight. */
/** @type {{ ahead: number, left: number, at: Point, out: Point }} */
const UNSEEN = { ahead: 0.45, left: 0, at: [0, 1.4, 0.1], out: [0, 0, 1] }
/** @type {Partial<Record<string, string>>} */
const SITE_NAMES = { shoulder: 'ombro', forearm: 'braço', leg: 'perna' }

/**
 * @param {object} options
 * @param {typeof import('three')} options.THREE
 * @param {import('three').Object3D} options.scene
 * @param {import('@adatechnology/game-contracts').ModuleHost} options.host
 * @param {Crowd} options.crowd
 * @param {() => MannequinHorde} options.hordeOf
 * @param {ReturnType<typeof import('./zombie-gore.js').createGore>} options.gore
 * @param {{ minX: number, minZ: number, maxX: number, maxZ: number }} options.area
 * @param {import('@adatechnology/game-characters-three/testing').SicknessTimes & { reanimateSeconds: number }} options.sickens
 * @param {string} options.walker
 * @param {(identity: number) => boolean} options.isTaken
 * @param {Parameters<typeof createRoomFeast>[0]['onLeft']} options.onLeft
 */
export function createLivingPeople({ THREE, scene, host, crowd, hordeOf, gore, area, sickens, walker, isTaken, onLeft }) {
  /** What each is going through: the hold, the sickness, the body it has once fallen. */
  /** @type {Map<Person, Fate>} */
  const fates = new Map()
  const rowOf = (/** @type {number} */ identity) => crowd.store.identity.subarray(0, crowd.store.n).indexOf(identity)
  const isBusy = (/** @type {number} */ identity) => isTaken(identity) || isTheirs(identity)
  const isTheirs = (/** @type {number} */ identity) => [...fates.values()].some(({ hold, pack, feast }) => hold?.identity === identity || pack?.has(identity) || feast?.has(identity))
  // the first of them to scream is heard: a take not loaded yet is silent
  host.audio?.preload?.(VOICES)
  let seconds = 0
  /** @type {Map<Person, number>} */
  const lastScream = new Map()
  /** It cries out, `call` as it runs or `scream` with teeth in it, in its own voice (men and women take turns, `bodiesOf`); one breath at a time. The dead come for it. */
  const scream = (/** @type {Person} */ n, moment = 'scream') => {
    crowd.emitNoise(n.x, n.z, HEARD.scream)
    if (seconds - (lastScream.get(n) ?? -Infinity) < BREATH) return
    lastScream.set(n, seconds)
    host.audio?.play({ sound: `person_${moment}_${n.k % 2 ? 'female' : 'male'}`, position: [n.x, 1.6, n.z], volume: 0.9 })
  }

  const letGo = (/** @type {Person} */ n, /** @type {Fate} */ fate, /** @type {boolean} */ isShoved) => {
    const { hold } = fate
    if (!hold) return
    fate.hold = null
    hordeOf().biteAs(hold.identity, null)
    hold.struggle?.end()
    const row = rowOf(hold.identity)
    if (row < 0) return
    const { store } = crowd
    if (store.balance[row] !== BALANCE.STANDING) return
    const [dx, dz] = [store.x[row] - n.x, store.z[row] - n.z]
    const far = Math.hypot(dx, dz) || 1
    crowd.asPlayerCrowd().stun(row, isShoved ? 1.1 : 0.5, 0, 0)
    if (!isShoved) return
    store.pushX[row] += (dx / far) * SHOVED_BACK
    store.pushZ[row] += (dz / far) * SHOVED_BACK
    host.bodySounds?.hit('shove', 'body', [n.x + dx / 2, 1.2, n.z + dz / 2], { energyJ: 120 })
  }
  const onReach = (/** @type {Person} */ n, /** @type {number} */ agent) => {
    const fate = fates.get(n)
    const identity = crowd.store.identity[agent]
    if (!fate || isBusy(identity)) return people.release(n.id)
    fate.sickness?.end()
    fate.sickness = null
    n.action = null
    const bearing = Math.atan2(crowd.store.x[agent] - n.x, crowd.store.z[agent] - n.z)
    const where = bitesFrom(Math.sin(bearing - n.yaw), Math.cos(bearing - n.yaw), false)
    const site = where.sites[Math.floor(Math.random() * where.sites.length)]
    const isFront = Math.cos(bearing - n.yaw) > 0.7
    fate.hold = { identity, bearing, isFront, site, side: isFront ? (Math.random() < 0.5 ? 'L' : 'R') : where.side, seconds: between(HOLDS_FOR), shoves: isFront && Math.random() < SHOVES_FREE, moment: 'hold', since: 0, isIn: false, isTorn: false, plan: null, struggle: null }
    scream(n)
    gore.heard('attack', [crowd.store.x[agent], 1.5, crowd.store.z[agent]])
  }
  const people = createCivilians(crowd, {
    people: Array.from({ length: MOST_PEOPLE }, (_, k) => ({ id: `person_${k}`, home: '' })),
    buildings: {},
    open: { ...area, onReach, onSick: (/** @type {Person} */ n) => fallDead(n, /** @type {Fate} */ (fates.get(n)), { away: [-Math.sin(n.yaw), -Math.cos(n.yaw)], by: -1, isThroat: false }) },
  })
  /** An avatar as the struggle and the sickness ask for one. */
  const avatarOf = (/** @type {Person} */ n, /** @type {import('@adatechnology/game-characters').skeleton.Skeleton} */ body) => ({
    skeleton: body,
    setAction: (/** @type {NonNullable<Person['action']> | null} */ source) => { n.action = source },
    locomotion: /** @type {import('@adatechnology/game-characters-three/testing').MannequinAvatar['locomotion']} */ ({ get id() { return /** @type {'idle' | 'walk'} */ (Math.hypot(n.vx, n.vz) < 0.15 ? 'idle' : 'walk') } }),
  })

  const fallDead = (/** @type {Person} */ n, /** @type {Fate} */ fate, /** @type {Death} */ { away, by, isThroat, torn, pulled = null, turns = true }) => {
    const drawn = hordeOf().civilianBodyOf(n)
    fate.sickness?.end()
    letGo(n, fate, false)
    dropPack(fate)
    const i = crowd.spawn(n.x, n.z, crowd.typeIndex(walker), { age: 'fresh', outfit: 'civilian' })
    if (i < 0) return people.leave(n.id)
    const { store } = crowd
    const identity = store.identity[i]
    store.yaw[i] = store.renderYaw[i] = n.yaw
    fate.feast ??= createRoomFeast({ THREE, scene, crowdOf: () => crowd, hordeOf, gore, isBusy, onLeft })
    const lies = FALLS_FOR + (fate.feast.begin(identity, by, torn) > 0 ? FEASTS_FOR : 0)
    if (drawn) hordeOf().arriveAs(identity, { cast: castOf(n.k), posed: drawn.posed, x: n.x, y: 0, z: n.z, yaw: n.yaw, was: n, turnsIn: turns ? lies + sickens.reanimateSeconds : NEVER })
    const rises = store.reaction[i]
    store.reaction[i] = STAYS_DOWN
    crowd.knockDown(i, { x: away[0] * FALLS_BACK, z: away[1] * FALLS_BACK })
    people.fell(n.id, i)
    n.action = null
    fate.body = { identity, rises, lain: 0, turns: lies + sickens.reanimateSeconds, isDone: !turns, pulled }
    if (isThroat) gore.bleeds(() => {
      const row = rowOf(identity)
      const head = row < 0 ? undefined : [...(hordeOf().bodyVolumes(row) ?? [])].find(({ region }) => region === 0)
      return head ? /** @type {Point} */ ([...head.start]) : null
    }, 'artery')
  }
  const lie = (/** @type {Fate} */ fate, /** @type {number} */ delta) => {
    const { body, feast } = /** @type {{ body: Fallen, feast: NonNullable<Fate['feast']> }} */ (fate)
    const row = rowOf(body.identity)
    body.lain += delta
    feast.update(delta, body.lain > FALLS_FOR)
    if (row < 0) return void (fate.body = null)
    if (body.pulled) {
      // the arm stays with the one that had it: what is left can still get up, no weaker for it
      const { hp } = crowd.store
      const had = hp[row]
      crowd.damage(row, { region: body.pulled.region, amount: SEVERS, distance: 1, cut: 1 })
      if (crowd.store.identity[row] === body.identity) hp[row] = had
      feast.showPiece(body.pulled.by)
      body.pulled = null
    }
    // shot, and never bitten: it is dead for good, once they are through with it
    if (body.isDone) {
      if (body.lain <= FALLS_FOR || (feast.isEaten && !feast.isHollow)) return
      feast.end()
      fate.body = null
      return void crowd.kill(row)
    }
    const early = body.turns - sickens.reanimateSeconds
    // the last of them gone, what is left of it turns
    if (body.lain > FALLS_FOR && early > 0 && !feast.isEaten) {
      hordeOf().hastenTurn(body.identity, early)
      body.turns = sickens.reanimateSeconds
    }
    if ((body.turns -= delta) > sickens.reanimateSeconds) return
    if (feast.isHollow) {
      fate.body = null
      return void crowd.kill(row)
    }
    if (body.turns > 0) return
    feast.end()
    crowd.store.reaction[row] = body.rises
    fate.body = null
  }

  const dropPack = (/** @type {Fate} */ fate) => {
    fate.pack?.end(RULES.grabAttackCooldown)
    fate.pack = null
  }
  /** One more of them near: from now on they are a pack, and pull it apart as they do the player (`createPack`). */
  const joinPack = (/** @type {Person} */ n, /** @type {Fate} */ fate) => {
    const held = /** @type {Hold} */ (fate.hold)
    const others = packNear(crowd, n.x, n.z, [held.identity], isBusy)
    if (held.moment === 'tear' || others.length === 0) return false
    const body = hordeOf().civilianBodyOf(n)
    if (!body) return false
    const struggle = held.struggle ?? createAvatarStruggle(avatarOf(n, body.skeleton), { pose: packPoseOf(body.skeleton, 2), side: 'L', isPinned: true })
    const mark = (/** @type {Point} */ point, /** @type {Point} */ out, /** @type {number} */ radius) => hordeOf().woundCivilian(n, { origin: /** @type {Point} */ (point.map((value, k) => value + out[k] * 0.3)), direction: /** @type {Point} */ (out.map((value) => -value)), radius }, 0.4)
    const seat = held.isFront ? 0 : Math.cos(held.bearing - n.yaw) < 0 ? 2 : held.side === 'L' ? 0 : 1
    fate.hold = null
    fate.struggle = struggle
    fate.torn = 0
    fate.pack = createPack({
      room: /** @type {PackRoom} */ ({ avatar: { skeleton: body.skeleton, holdYaw: (/** @type {number | null} */ yaw) => { if (yaw !== null) n.yaw = yaw } }, get playerPosition() { return /** @type {Point} */ ([n.x, 0, n.z]) } }),
      crowdOf: () => crowd,
      hordeOf,
      struggle,
      first: held.identity,
      seat,
      yaw: n.yaw,
      isTaken: isBusy,
      onVoice: (/** @type {number} */ id, /** @type {import('@adatechnology/game-characters-three').VoiceMoment} */ moment) => { const row = rowOf(id); if (row >= 0) gore.heard(moment, [crowd.store.x[row], 1.5, crowd.store.z[row]]) },
      onBite: (/** @type {PackBite} */ { id, at, out, away, isFirst }) => {
        hordeOf().feed(rowOf(id))
        gore.bitten(at(), /** @type {Point} */ (away))
        if (isFirst) mark(at(), out, BITE_SOAKS * 0.6)
      },
      onTorn: (/** @type {PackBite} */ { id, at, out, away, size }) => {
        fate.torn++
        mark(at(), out, BITE_SOAKS + PACK_SOAKS * size)
        fate.feast?.showPiece(id)
        gore.torn(at, /** @type {Point} */ (away.map((value) => -value)), false)
        scream(n)
      },
      onDeath: (/** @type {import('./zombie-pack.js').PackDeath} */ { torn, first, pulled }) => fallDead(n, fate, { away: [-Math.sin(n.yaw) * 0.4, -Math.cos(n.yaw) * 0.4], by: first, isThroat: true, torn: /** @type {Death['torn']} */ (torn), pulled: /** @type {Fallen['pulled']} */ (pulled) }),
    })
    return true
  }
  const packHolds = (/** @type {Person} */ n, /** @type {Fate} */ fate, /** @type {number} */ delta) => {
    if (/** @type {NonNullable<Fate['pack']>} */ (fate.pack).update(delta) || !fate.pack) return
    // the last of them shot off it
    dropPack(fate)
    ;/** @type {AvatarStruggle} */ (fate.struggle).end()
    if (fate.torn > 0 && n.biteTimer <= 0) {
      n.biteTimer = sickens.deathSeconds
      fate.wound = { site: 'forearm', side: 'L' }
    }
    people.release(n.id)
  }

  const hold = (/** @type {Person} */ n, /** @type {Fate} */ fate, /** @type {number} */ delta) => {
    const held = /** @type {Hold} */ (fate.hold)
    const { store } = crowd
    const row = rowOf(held.identity)
    // shot, felled or gone: whoever it had is free
    if (row < 0 || store.balance[row] !== BALANCE.STANDING || store.crawl[row]) {
      letGo(n, fate, false)
      return people.release(n.id)
    }
    store.state[row] = STATE.STUNNED
    store.stateTimer[row] = 1
    if (joinPack(n, fate)) return
    const horde = hordeOf()
    if (!held.plan) {
      const drawn = horde.civilianBodyOf(n)
      held.plan = drawn && horde.biteOf(row, drawn.skeleton, held.site, held.side)
      if (held.plan) {
        horde.biteAs(held.identity, { hold: held.plan, moment: held.moment })
        const isBehind = !held.isFront && Math.cos(held.bearing - n.yaw) < 0
        held.struggle = createAvatarStruggle(avatarOf(n, /** @type {NonNullable<typeof drawn>} */ (drawn).skeleton), { pose: held.plan.victim, side: held.side, isBehind })
      }
    }
    const goOn = (/** @type {Hold['moment']} */ moment) => {
      held.moment = moment
      held.since = 0
      if (held.plan) horde.biteAs(held.identity, { hold: held.plan, moment })
    }
    const { ahead, left, at: [atLeft, up, atAhead], out: [outLeft, outUp, outAhead] } = held.plan ?? UNSEEN
    // the body is turned to where the hold has it
    n.yaw += wrapped(held.bearing - Math.atan2(left, ahead) - n.yaw) * (1 - Math.exp(-delta * TURNED_BY))
    const [hx, hz] = [Math.sin(n.yaw), Math.cos(n.yaw)]
    crowd.asPlayerCrowd().hold(row, n.x + hx * ahead + hz * left, n.z + hz * ahead - hx * left, 1 - Math.exp(-delta * RULES.grabFollow), n.x, n.z)
    if (held.moment === 'hold') {
      if ((held.seconds -= delta) > 0) return
      if (held.shoves) {
        letGo(n, fate, true)
        return people.release(n.id)
      }
      return goOn('bite')
    }
    held.since += delta
    const at = () => /** @type {Point} */ ([n.x + hx * atAhead + hz * atLeft, up, n.z + hz * atAhead - hx * atLeft])
    const out = /** @type {Point} */ ([hx * outAhead + hz * outLeft, outUp, hz * outAhead - hx * outLeft])
    const away = /** @type {Point} */ ([-Math.sin(held.bearing), 0, -Math.cos(held.bearing)])
    const mark = (/** @type {number} */ radius) => horde.woundCivilian(n, { origin: /** @type {Point} */ (at().map((value, k) => value + out[k] * 0.3)), direction: /** @type {Point} */ (out.map((value) => -value)), radius })
    if (held.moment === 'bite') {
      if (!held.isIn && held.since >= BITE_SECONDS.lunge) {
        held.isIn = true
        horde.feed(row)
        gore.bitten(at(), away)
        mark(BITE_SOAKS * 0.6)
        scream(n)
      }
      if (held.since < BITE_SECONDS.lunge + ROUNDS * BITE_SECONDS.chew) return
      return goOn('tear')
    }
    const part = bittenPartOf(held.site)
    if (!held.isTorn && held.since >= TORN_AT) {
      held.isTorn = true
      mark(BITE_SOAKS)
      gore.torn(at, /** @type {Point} */ (away.map((value) => -value)), part === 'neck')
      // a throat torn out does not scream
      if (part !== 'neck') scream(n)
      if (part === 'neck') return fallDead(n, fate, { away: [away[0], away[2]], by: held.identity, isThroat: true })
    }
    if (held.since < BITE_SECONDS.tear) return
    letGo(n, fate, true)
    if (n.biteTimer <= 0) n.biteTimer = sickens.deathSeconds
    fate.wound = { site: /** @type {import('@adatechnology/game-characters').skeleton.BittenSite} */ (part), side: held.side }
    if (part === 'leg') n.limp = held.side
    people.release(n.id)
  }

  let sinceTalk = 0
  const nameOf = (/** @type {Person} */ n) => {
    const fate = fates.get(n)
    if (n.state === 'held') return 'agarrada'
    if (n.biteTimer > 0 && fate?.wound) return `mordida (${SITE_NAMES[fate.wound.site] ?? 'corpo'}), morre em ${Math.ceil(n.biteTimer)} s`
    return n.state === 'roaming' ? 'viva' : null
  }
  return {
    people,
    isBusy,
    /** Whether that one is at one of them (`isBusy` also asks who is at the player). */
    has: isTheirs,
    isEating: (/** @type {number} */ identity) => [...fates.values()].some(({ feast }) => feast?.isEating(identity)),
    /** So many of them, whole and well, on the ground. `isFree(x, z)`: whether one can stand there. */
    fill(/** @type {number} */ count, /** @type {(x: number, z: number) => unknown} */ isFree) {
      this.clear()
      for (const n of people.list.slice(0, count)) {
        let [x, z] = [0, 0]
        for (let tries = 0; tries < 40; tries++) {
          ;[x, z] = [between([area.minX, area.maxX]), between([area.minZ, area.maxZ])]
          if (isFree(x, z) && people.list.every((other) => other.state !== 'roaming' || Math.hypot(other.x - x, other.z - z) > 1.5)) break
        }
        people.place(n.id, x, z)
        fates.set(n, { hold: null, pack: null, struggle: null, torn: 0, sickness: null, wound: null, body: null, feast: null, callsIn: between(CALLS_EVERY) })
      }
    },
    /** A round met it: `region` of the crowd's, `isBrain`, the joules it left in it. Through the head it never gets up again; bitten before, or not, tells whether it does from any other. */
    /**
     * @param {Person} n
     * @param {{ region: number, isBrain: boolean, energy: number, direction: readonly number[] }} round
     */
    shot(n, { region, isBrain, energy, direction }) {
      const fate = fates.get(n)
      if (!fate || fate.body || (n.state !== 'roaming' && n.state !== 'held')) return
      scream(n)
      n.hp -= pointsFromEnergy(energy, DAMAGE_PRESETS.kit) * ROUND_TAKES[region]
      if (region > 3 && !n.limp) n.limp = region === 4 ? 'L' : 'R'
      if (!isBrain && n.hp > 0) return
      const isBitten = n.biteTimer > 0 || fate.torn > 0
      fallDead(n, fate, { away: [direction[0], direction[2]], by: -1, isThroat: false, turns: isBitten && !isBrain })
    },
    /** Where it bleeds from as it goes; null once it is down. */
    bleedsAt: (/** @type {Person} */ n) => (n.state === 'roaming' || n.state === 'held' ? /** @type {Point} */ ([n.x, 0.9, n.z]) : null),
    /** After the crowd's step. */
    settle(/** @type {number} */ delta) { for (const { pack } of fates.values()) pack?.settle(delta) },
    /** Before the crowd's step. */
    update(/** @type {number} */ delta) {
      if (fates.size === 0) return
      people.update(delta)
      sinceTalk += delta
      seconds += delta
      for (const [n, fate] of /** @type {Map<Person, Fate>} */ (fates)) {
        if (fate.pack) packHolds(n, fate, delta)
        else if (fate.hold) hold(n, fate, delta)
        if (fate.body) lie(fate, delta)
        else if (fate.feast && !fate.hold) fate.feast.update(delta, true)
        if (n.state !== 'roaming') continue
        if (n.biteTimer > 0 && fate.wound) {
          if (!fate.sickness && !n.action) {
            const body = hordeOf().civilianBodyOf(n)
            if (body) fate.sickness = createAvatarSickness(avatarOf(n, body.skeleton), fate.wound, sickens)
          }
          fate.sickness?.at(sickens.deathSeconds - n.biteTimer)
        }
        if (Math.hypot(n.vx, n.vz) > RUNS_FROM && (fate.callsIn -= delta) <= 0) {
          fate.callsIn = between(CALLS_EVERY)
          scream(n, 'call')
        }
        // their voices carry: it is them the dead come for
        if (sinceTalk > TALKS_EVERY) crowd.emitNoise(n.x, n.z, HEARD.voices)
      }
      if (sinceTalk > TALKS_EVERY) sinceTalk = 0
    },
    get text() {
      if (fates.size === 0) return ''
      const told = [...fates.keys()].map(nameOf).filter(Boolean)
      const eaten = [...fates.values()].filter(({ body }) => body).length
      const well = told.filter((name) => name === 'viva').length
      return [`Pessoas vivas: ${told.length}`, well < told.length ? told.filter((name) => name !== 'viva').join(', ') : '', eaten ? `no chão: ${eaten}` : ''].filter(Boolean).join(' · ')
    },
    clear() {
      for (const [n, fate] of fates) {
        fate.sickness?.end()
        letGo(n, fate, false)
        dropPack(fate)
        fate.feast?.dispose()
        n.action = null
        n.limp = null
        hordeOf()?.woundCivilian(n, null)
        people.leave(n.id)
      }
      fates.clear()
    },
  }
}

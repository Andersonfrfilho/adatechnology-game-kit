// The player's rounds and blows against the crowd, and what each does to the body it meets: by its infection age (the blood it still has) and by what it wears (a helmet, a vest).
import { bloodLookOfAge } from '@adatechnology/game-characters-three'
import { UNDEAD_AGES } from '@adatechnology/game-characters-undead'
import { BALANCE, SHREDDED_FROM, bladeHit, rayHitCrowd, shootBodies, tornShareOf } from '@adatechnology/game-crowd'

import { holeRadiusOf } from './zombie-gore.js'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-contracts').ModuleHost} ModuleHost */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').CrowdStore} CrowdStore */
/** @typedef {import('@adatechnology/game-crowd').CrowdTarget['state']} CrowdState */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde} MannequinHorde */
/** @typedef {ReturnType<typeof import('./zombie-gore.js').createGore>} Gore */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {typeof import('three')} Three */
/** @typedef {import('@adatechnology/game-contracts').Vec3} Point */
/** @typedef {import('@adatechnology/game-crowd').Region} Region */
/** @typedef {import('@adatechnology/game-crowd').LimbSegment} LimbSegment */
/** @typedef {import('@adatechnology/game-contracts').BallisticExtras} BallisticExtras */
/** @typedef {import('@adatechnology/game-characters-three').HordeCivilian} HordeCivilian */
/** @typedef {NonNullable<ReturnType<MannequinHorde['corpseHit']>> & { civilian?: undefined }} CorpseMet */
/** @typedef {NonNullable<ReturnType<MannequinHorde['civilianHit']>> & { id?: undefined }} CivilianMet */
/** @typedef {{ damage: string, energy: number, mass: number, reach?: number, isBare?: boolean, sound: string }} Blow */
/** @typedef {Blow & { reach: number, what: string, seconds: number }} PendingBlow */
/** @typedef {{ region: Region, segment?: LimbSegment, from: Point, point: Point, direction: Point }} StrikeAt */

const EXIT_SHARE = 1.8
const PELLET_GRAMS = 3.5
/** Of a 00 buck shell. */
const PELLETS = 9
const PISTOL_GRAMS = 7.5
const PELLET_MM = 8.4
const PISTOL_MM = 9
/** The pellets of a charge go in side by side and tear one wound. */
const PELLETS_TEAR = 2
/** How much wider a wound opens on a limb that is in shreds than on a whole one, and how wide at least from then on (m). */
const SHRED = { wider: 0.9, least: 0.066, most: 0.085, pieces: 2 }
const MELEE_SOUND = { slash: 'blade', stab: 'blade', pierce: 'blade', chop: 'chop', blunt: 'blunt' }
const EXTRA_REACH = 0.8
/** An edge that passes this near an eye takes it, metres. */
const EDGE_NEAR_EYE = 0.034
const SHOTGUN = 'remington_870'
/** Below this share of its blood a body's is the brown one. */
const OLD_BLOOD_BELOW = 0.7
/** The regions of a crowd's body. */
const [HEAD, TORSO, ARM_L, ARM_R] = /** @type {const} */ ([0, 1, 2, 3])
const REGION_OF_AIM = { head: HEAD, neck: HEAD, upperArmL: ARM_L, upperArmR: ARM_R }
/** Metres to the middle of a body the butt of the gun gets to with a step in, farther than which it is not even asked, and how far to a side of the view (the cosine). */
const BUTT = { reach: 1.15, asked: 1.8, opening: 0.7 }
const HEAD_HEIGHT = 1.6
/** @type {Record<string, { damage: string, energy: number, mass: number, reach: number }>} */
export const BARE = { hand: { damage: 'blunt', energy: 70, mass: 0.6, reach: 0.7 }, fists: { damage: 'blunt', energy: 70, mass: 0.6, reach: 0.7 }, kick: { damage: 'blunt', energy: 180, mass: 1.4, reach: 0.9 } }

const LOOKS = UNDEAD_AGES.ages.map((age) => ({ blood: bloodLookOfAge(age), isOld: age.blood < OLD_BLOOD_BELOW, amount: age.blood }))

/**
 * @param {object} options
 * @param {Three} options.THREE
 * @param {TestRoom} options.room
 * @param {ModuleHost} options.host
 * @param {CrowdState} options.state
 * @param {Gore} options.gore
 * @param {() => Crowd} options.crowdOf
 * @param {() => MannequinHorde} options.hordeOf
 * @param {() => number} [options.heldByLegOf]
 * @param {(agent: number, what: string) => void} [options.onHurt]
 * @param {(point: Point, direction: Point, pieces: number) => void} [options.onShred]
 * @param {() => Pick<ReturnType<typeof import('./living-people.js').createLivingPeople>, 'bleedsAt' | 'shot'> | null} [options.peopleOf]
 */
export function createFight({ THREE, room, host, state, gore, crowdOf, hordeOf, heldByLegOf = () => -1, onHurt = () => {}, onShred = () => {}, peopleOf = () => null }) {
  const bodyVolumes = (/** @type {number} */ agent) => hordeOf().bodyVolumes(agent)
  const bodyHit = (/** @type {number} */ agent, /** @type {Point} */ origin, /** @type {Point} */ direction) => hordeOf().bodyHit(agent, origin, direction)
  const bloodOf = (/** @type {number} */ agent) => LOOKS[crowdOf().store.age[agent]] ?? LOOKS[0]
  /** Where a body bleeds from as it goes, for as long as it is up; its death leaves a pool of its own. */
  const placeOfBody = (/** @type {number} */ agent) => {
    const { store } = crowdOf()
    const identity = store.identity[agent]
    return () => {
      const at = store.identity[agent] === identity && agent < store.n ? agent : store.identity.subarray(0, store.n).indexOf(identity)
      return at < 0 ? null : /** @type {Vec3} */ ([store.x[at], 0.7, store.z[at]])
    }
  }

  /** What is left of a limb bleeds on as the body goes: one more piece off the same limb starts it again. */
  const LIMBS = /** @type {Region[]} */ ([2, 3, 4, 5])
  const openLimbs = /** @type {Map<string, number>} */ (new Map())
  const bleedOn = (/** @type {number} */ agent, /** @type {Region} */ region) => {
    const identity = crowdOf().store.identity[agent]
    const key = `${identity}:${region}`
    const turn = (openLimbs.get(key) ?? 0) + 1
    openLimbs.set(key, turn)
    gore.bleeds(() => {
      const { store } = crowdOf()
      const row = openLimbs.get(key) === turn ? store.identity.subarray(0, store.n).indexOf(identity) : -1
      return row < 0 ? null : hordeOf().openEndOf(row, region)
    }, 'stump', bloodOf(agent))
  }

  /** The radius of a wound: on a limb it opens wider the more of its flesh is gone. */
  const openedTo = (/** @type {number} */ agent, /** @type {Region} */ region, /** @type {LimbSegment | undefined} */ segment, /** @type {number} */ radius) => {
    const share = tornShareOf(crowdOf().store, agent, region, segment)
    const wide = radius * (1 + SHRED.wider * share)
    return share < SHREDDED_FROM ? wide : Math.min(SHRED.most, Math.max(SHRED.least, wide))
  }
  /** Pieces of a limb in shreds fly off with each hit. */
  const shred = (/** @type {number} */ agent, /** @type {Region} */ region, /** @type {LimbSegment | undefined} */ segment, /** @type {Point} */ point, /** @type {Point} */ direction) => {
    if (tornShareOf(crowdOf().store, agent, region, segment) >= SHREDDED_FROM) onShred(point, direction, SHRED.pieces)
  }

  const wearsVest = (/** @type {number} */ agent, /** @type {Region} */ region) => region === TORSO && crowdOf().pack.outfits[crowdOf().store.outfit[agent]]?.vest !== undefined
  /** How deep it still goes into the things of the world, by the share of its energy it has left. */
  const weakened = (/** @type {BallisticExtras | undefined} */ extras, /** @type {number} */ share) => (extras?.penetration ? { ...extras, penetration: Object.fromEntries(Object.entries(extras.penetration).map(([stuff, mm]) => [stuff, mm * share])) } : extras)

  // the room fires into its world: a round goes through the bodies in its way first, and on with what it has left
  const shoot = room.world.shoot.bind(room.world)
  room.world.shoot = (origin, direction, energy, caliber, source, extras) => {
    if (source === 'player' || source === 'partner') {
      const wall = room.world.raycast(origin, direction, 400)
      const mass = /** @type {BallisticExtras | undefined} */ (extras)?.mass ?? (room.tool.def.id === SHOTGUN ? PELLET_GRAMS : PISTOL_GRAMS)
      const tearing = source === 'player' && room.tool.def.id === SHOTGUN ? PELLETS_TEAR : 1
      const volley = source === 'player' && room.tool.def.id === SHOTGUN ? PELLETS : 1
      const crowd = crowdOf()
      /** @type {number[]} */
      const struck = []
      const dead = /** @type {Set<number>} */ (new Set())
      const met = /** @type {Set<HordeCivilian>} */ (new Set())
      /** Whoever is not one of the crowd: the dead on the floor and the living, the nearest of them. */
      const obstacleAt = (/** @type {number} */ _, /** @type {number} */ to) => {
        const corpse = hordeOf().corpseHit(origin, direction, to, dead)
        return hordeOf().civilianHit?.(origin, direction, corpse?.distance ?? to, met) ?? corpse
      }
      // each body the round meets, alive or on the floor: the hole it goes in by, and the larger one it leaves by when it has enough left
      const onBody = (/** @type {import('@adatechnology/game-crowd').RoundPassage<CorpseMet | CivilianMet>} */ { hit, obstacle, energy: joules, left }) => {
        const wayOut = (/** @type {readonly [number, number, number]} */ skin) => ({ origin: /** @type {Vec3} */ (skin.map((value, axis) => value + direction[axis] * 0.8)), direction: /** @type {Vec3} */ (direction.map((value) => -value)), radius: holeRadiusOf(left) * EXIT_SHARE })
        if (obstacle?.civilian) {
          const { civilian } = obstacle
          met.add(civilian)
          const skin = /** @type {Vec3 | null} */ (hordeOf().woundCivilian(civilian, { origin, direction, radius: holeRadiusOf(joules) }, 1))
          gore.round(skin ?? obstacle.point, direction, joules, () => peopleOf()?.bleedsAt(/** @type {import('./living-people.js').Person} */ (civilian)) ?? null, LOOKS[0], { isHead: obstacle.region === HEAD, isThrough: left > 0 })
          if (skin && left > 0) hordeOf().woundCivilian(civilian, wayOut(skin))
          return peopleOf()?.shot(/** @type {import('./living-people.js').Person} */ (civilian), { region: obstacle.region, isBrain: obstacle.fatalHit === true, energy: joules - left, direction })
        }
        if (obstacle) {
          dead.add(obstacle.id)
          const { data } = /** @type {(typeof crowd.corpses.entries)[number]} */ (crowd.corpses.entries.find(({ id }) => id === obstacle.id))
          const skin = /** @type {Vec3 | null} */ (hordeOf().woundCorpse(obstacle.id, { origin, direction, radius: holeRadiusOf(joules) }))
          return gore.round(skin ?? obstacle.point, direction, joules, () => null, LOOKS[/** @type {number} */ (data.infectionAge)] ?? LOOKS[0], { isThrough: left > 0 })
        }
        const { agent, region, segment, point } = hit
        struck.push(crowd.store.identity[agent])
        onHurt(agent, 'round')
        if (region === HEAD && crowd.store.helmet[agent]) return // the crowd says when it stops the round (`effect`)
        const isOnVest = wearsVest(agent, region)
        const skin = /** @type {Vec3 | null} */ (hordeOf().wound(agent, { origin, direction, radius: openedTo(agent, region, segment, holeRadiusOf(joules) * (isOnVest ? 0.45 : 1)) }))
        shred(agent, region, segment, skin ?? point, direction)
        if (isOnVest) return gore.vest(skin ?? point, direction)
        gore.round(skin ?? point, direction, joules, placeOfBody(agent), bloodOf(agent), { isHead: region === HEAD, isThrough: left > 0 })
        if (skin && left > 0) hordeOf().wound(agent, wayOut(skin))
      }
      const round = shootBodies(crowd, { origin, direction, energy, mass, tearing, volley, caliberMm: mass === PELLET_GRAMS ? PELLET_MM : PISTOL_MM }, {
        bodyVolumes,
        bodyHit,
        maxDistance: wall?.distance ?? 400,
        obstacleAt,
        isStoppedBy: ({ agent, region }) => (region === HEAD && crowd.store.helmet[agent] === 1) || wearsVest(agent, region),
        onBody,
      })
      for (const identity of struck) grunts(identity)
      if (round.left === 0) return []
      if (round.from > 0) return shoot(/** @type {Vec3} */ (origin.map((value, axis) => value + direction[axis] * Math.min(round.from, (wall?.distance ?? 400) - 0.01))), direction, round.left, caliber, source, weakened(/** @type {BallisticExtras | undefined} */ (extras), round.left / energy))
    }
    return shoot(origin, direction, energy, caliber, source, extras)
  }

  /** Whoever was hit and still stands says so. */
  const grunts = (/** @type {number} */ identity) => {
    const { store } = crowdOf()
    const row = store.identity.subarray(0, store.n).indexOf(identity)
    if (row >= 0) gore.hurts(store, row)
  }
  /** @type {PendingBlow[]} */
  const blows = []
  const blowOf = (/** @type {string} */ weapon) => {
    if (BARE[weapon]) return { ...BARE[weapon], isBare: true, sound: weapon === 'kick' ? 'kick' : 'punch' }
    const definition = room.arsenal.weapons.get(weapon)
    if (!definition?.action || definition.action.kind !== 'melee') return null
    return { damage: definition.action.damage, energy: definition.action.energy, reach: definition.action.reach, mass: definition.mass ?? 1, sound: MELEE_SOUND[definition.action.damage] ?? 'blunt' }
  }
  const stopEvents = host.on((event) => {
    if (event.type !== 'motion') return
    const blow = blowOf(event.motion === 'kick' ? 'kick' : event.weapon)
    if (blow) blows.push({ ...blow, what: event.weapon in BARE ? 'fist' : blow.damage === 'blunt' ? 'blunt' : 'blade', seconds: event.phases?.impact ?? event.duration * 0.5 })
  })

  /**
   * A blow that lands on `agent`: `from` where it comes from, `point` what it meets, `direction` the way of the weapon.
   * @param {number} agent
   * @param {Blow} blow
   * @param {StrikeAt} at
   */
  const strike = (agent, blow, { region, segment, from, point, direction }) => {
    const reachTo = new THREE.Vector3(...point).sub(new THREE.Vector3(...from)).normalize().toArray()
    const skin = /** @type {Vec3 | null} */ (hordeOf().wound(agent, { origin: from, direction: reachTo, radius: blow.damage === 'blunt' ? 0.022 : openedTo(agent, region, segment, 0.05) }))
    if (blow.damage !== 'blunt') shred(agent, region, segment, skin ?? point, direction)
    gore.blow(skin ?? point, direction, blow, placeOfBody(agent), bloodOf(agent))
    const identity = crowdOf().store.identity[agent]
    const eyes = region === HEAD && blow.damage !== 'blunt' ? hordeOf().eyesInWay(agent, skin ?? point, direction, EDGE_NEAR_EYE) : 0
    bladeHit(crowdOf(), agent, { eyes, damage: blow.damage, energy: blow.energy, mass: blow.mass, isHard: !blow.isBare, region, segment, point, direction })
    grunts(identity)
  }

  /** Down on the one that has them by the leg: its head, under them. */
  const strikeHolder = (/** @type {number} */ agent, /** @type {Blow} */ blow, /** @type {string} */ what) => {
    const { store } = crowdOf()
    const point = hordeOf().mouthOf(agent) ?? [store.x[agent], 0.3, store.z[agent]]
    const direction = new THREE.Vector3(point[0] - state.x, -1.2, point[2] - state.z).normalize().toArray()
    onHurt(agent, what)
    strike(agent, blow, { region: HEAD, from: [state.x, 1.1, state.z], point, direction })
  }

  const isUp = (/** @type {CrowdStore} */ store, /** @type {number} */ agent) => store.crawl[agent] !== 1 && store.balance[agent] <= BALANCE.STAGGERING
  /** One of them for the blow with the butt (`WhipTarget` of game-characters-three): the hand goes to the part of it under the aim. */
  const buttTargetOf = (/** @type {number} */ identity) => {
    const row = () => crowdOf().store.identity.subarray(0, crowdOf().store.n).indexOf(identity)
    return {
      get down() { return row() < 0 || !isUp(crowdOf().store, row()) },
      aimBody: () => (row() < 0 ? null : hordeOf().aimBodyOf(row())),
      struck(/** @type {Parameters<import('@adatechnology/game-characters-three/testing').WhipTarget['struck']>[0]} */ { at, direction, energy, region }) {
        const agent = row()
        if (agent < 0) return
        const mass = room.tool?.def.mass ?? 1
        onHurt(agent, 'whip')
        strike(agent, { damage: 'blunt', energy, mass, sound: 'blunt' }, { region: REGION_OF_AIM[/** @type {keyof typeof REGION_OF_AIM} */ (region)] ?? TORSO, from: [state.x, /** @type {Vec3} */ (at)[1], state.z], point: /** @type {Vec3} */ (at), direction })
      },
    }
  }
  const near = (/** @type {number} */ metres) => {
    const { store } = crowdOf()
    return [...store.identity.subarray(0, store.n)].filter((_, agent) => isUp(store, agent) && Math.hypot(store.x[agent] - state.x, store.z[agent] - state.z) <= metres)
  }

  const aim = new THREE.Vector3()
  const right = new THREE.Vector3()
  const land = (/** @type {PendingBlow} */ blow) => {
    const holder = heldByLegOf()
    if (holder >= 0) return strikeHolder(holder, blow, blow.what)
    const crowd = crowdOf()
    ;/** @type {import('three').Camera | undefined} */ (host.camera)?.updateMatrixWorld()
    room.camera.getWorldDirection(aim)
    const reach = blow.reach + EXTRA_REACH
    const store = crowd.store
    const distanceOf = (/** @type {number} */ agent) => Math.hypot(store.x[agent] - state.x, store.z[agent] - state.z)
    let hit = rayHitCrowd(store, room.camera.position.toArray(), aim.toArray(), { bodyVolumes, bodyHit, maxDistance: 12 })
    if (!hit || distanceOf(hit.agent) > reach) {
      // aimed past them: the nearest one in front within the weapon's reach
      const flat = Math.hypot(aim.x, aim.z) || 1
      const inFront = [...Array(store.n).keys()]
        .filter((/** @type {number} */ agent) => distanceOf(agent) <= reach && ((store.x[agent] - state.x) * aim.x + (store.z[agent] - state.z) * aim.z) / (flat * (distanceOf(agent) || 1)) > 0.6)
        .sort((a, b) => distanceOf(a) - distanceOf(b))[0]
      if (inFront === undefined) return
      hit = /** @type {import('@adatechnology/game-crowd').CrowdRayHit} */ ({ agent: inFront, region: 1, point: [store.x[inFront], 1.3, store.z[inFront]] })
    }
    right.setFromMatrixColumn(room.camera.matrixWorld, 0)
    const swing = aim.clone().multiplyScalar(0.4).addScaledVector(right, -1).normalize()
    strike(hit.agent, blow, { region: hit.region, segment: hit.segment, from: [state.x, hit.point[1] + 0.05, state.z], point: hit.point, direction: swing.toArray() })
  }

  return {
    placeOfBody,
    bloodOf,
    strike,
    strikeHolder,
    buttTargets: () => (heldByLegOf() >= 0 ? [] : near(BUTT.asked).map(buttTargetOf)),
    /** Somebody up is in front of them, near enough for the butt of the gun. */
    get canButt() {
      const { store } = crowdOf()
      const { yaw } = room.viewControl
      for (let agent = 0; agent < store.n; agent++) {
        const [dx, dz] = [store.x[agent] - state.x, store.z[agent] - state.z]
        const metres = Math.hypot(dx, dz)
        if (metres <= BUTT.reach && isUp(store, agent) && -dx * Math.sin(yaw) - dz * Math.cos(yaw) >= BUTT.opening * metres) return true
      }
      return false
    },
    /** A part of it comes off at `point`. */
    burst: (/** @type {Point} */ point, /** @type {number} */ agent) => gore.severed(point, bloodOf(agent)),
    /** What the crowd says happened to a body (its `effect` event). */
    effect(/** @type {import('@adatechnology/game-crowd').CrowdEventMap['effect']} */ event) {
      if (event.effect === 'limb' && event.severed) {
        gore.severed(event.point, event.agent === undefined ? undefined : bloodOf(event.agent))
        if (event.agent !== undefined && /** @type {Region} */ (event.region) >= 2) bleedOn(event.agent, /** @type {Region} */ (event.region))
      }
      if (event.effect === 'spark') gore.helmet([event.point[0], Math.max(HEAD_HEIGHT, event.point[1]), event.point[2]])
    },
    /** A part that came off: it runs out where it lies. */
    part: (/** @type {number} */ agent, /** @type {Parameters<Gore['bleeds']>[0]} */ torn) => gore.bleeds(torn, 'piece', bloodOf(agent)),
    died(/** @type {import('@adatechnology/game-crowd').CrowdEventMap['kill']} */ { agent, x, z }) {
      for (const region of LIMBS) openLimbs.delete(`${crowdOf().store.identity[agent]}:${region}`)
      gore.died(x, z, bloodOf(agent))
    },
    update(/** @type {number} */ delta) {
      for (let i = blows.length - 1; i >= 0; i--) {
        if ((blows[i].seconds -= delta) > 0) continue
        land(blows.splice(i, 1)[0])
      }
    },
    dispose() {
      stopEvents()
      room.world.shoot = shoot
    },
  }
}

// The impact room (dist/sala-impacto.html): the kit's dead, one kind at a time, against rounds, blows, walls and blasts, with a panel to choose what comes in. The player is the shooting
// room's. Open now: the slow one (`walker`); the other kinds come in as their bodies are done.
import { askKickKeys, createCrushedHeads, createFleshMorsels, createMannequinHorde, createOffFrame, markBite } from '@adatechnology/game-characters-three'
import { readRangeFalls, sharedSolve, createAvatarSickness } from '@adatechnology/game-characters-three/testing'
import { UNDEAD_AGES, UNDEAD_INFECTION, drawUndeadLooks, drawUndeadOutfits, turnedLookOf, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, BLINDED, CROWD_PHYSICS_DEFAULTS, FEAST_GONE, MISSING, STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import { PLAYER_DEFAULTS } from '@adatechnology/game-player'
import { HANDGUNS, MELEE_FAMILIES, createArsenal } from '@adatechnology/game-weapons'

import { horizonOf } from './horde-view.js'
import { createRoomFeast } from './impact-feast.js'
import { createMoves, keepStill } from './impact-moves.js'
import { createPanel } from './impact-panel.js'
import { createBuilding, loadBuilding } from './impact-building.js'
import { createStage, loadStage } from './impact-stage.js'
import { createWatchCamera } from './watch-camera.js'
import { loadInto as loadRange } from './range.js'
import { createLivingPeople, peopleLooks } from './living-people.js'
import { createPlayerNoise } from './player-noise.js'
import { createBite } from './zombie-bite.js'
import { createBumps } from './zombie-bumps.js'
import { BARE, createFight } from './zombie-fight.js'
import { createGore } from './zombie-gore.js'
import { COVER_KEY, createLowCover } from './low-cover.js'
import { createActionButtons, pressKey } from './action-buttons.js'
import { createScatter } from './zombie-scatter.js'
import { PUSH_KICKS } from './push-off.js'
import { createParry } from './zombie-parry.js'
import { createQuickKey } from './quick-key.js'
import { createStomp } from './zombie-stomp.js'

// the build solves the falls of these (horde-falls.mjs)
const LOOKS_SEED = 84
const CAPACITY = 280
const GRID_SIZE = 40
const PLAYER_HEALTH = 100
const PLAYER_BODY = 0.22
/** Middle to middle (m): as near as a mannequin's hands have the other's shoulders; from farther it bit the air. */
const BITE_REACH = 0.8
/** Half of what a hunched body takes with its arms (m): with the crowd's 0.25 the ones that press round the player go into each other. */
const BODY_RADIUS = 0.26
const START = [0, 9]
/** Where the player stands and what they look at: beside the row of the gallery, in the middle for the rest. */
/** @type {Record<string, [at: [number, number, number], target: [number, number, number]]>} */
const STAND = { living: [[0, 0, 13], [0, 1.4, -4]], gallery: [[2.6, 0, 8.6], [-0.4, 1.2, 4]], shooting: [[START[0], 0, START[1]], [0, 1.4, 0]], horde: [[0, 0, 2], [0, 1.4, -8]], obstacles: [[0, 0, 5], [0, 1.4, -4]], crush: [[0, 0, 4.6], [0, 1, -1]], climb: [[0, 0, 6.5], [0, 2, 0]], building: [[6.5, 0, 0], [0, 1.6, 6]], destruction: [[0, 0, 5], [0, 1.4, -4]] }
/** `?descalco=1`: the player without boots, whose foot is an easier bite. The body is dressed as the page loads. */
const BAREFOOT_PARAM = 'descalco'
const IS_BAREFOOT = new URLSearchParams(globalThis.location?.search ?? '').get(BAREFOOT_PARAM) === '1'
const PLAYER_LOOK = { colors: { body: 0xb48663, joint: 0x9c7050, lid: 0x9c7050, lip: 0xa06b57, hair: 0x20160f }, clothes: { upper: 0x3d4a3c, lower: 0x2c3038, ...(IS_BAREFOOT ? {} : { boots: 0x1a1613 }), sleeves: /** @type {const} */ ('long') }, coverJoints: /** @type {const} */ ('all'), uniform: { cloth: 0x343f34, isBarefoot: IS_BAREFOOT } }
/** Pieces that fly off a head under a heel, and how near a low wall is for the button that goes over it. */
const CRUSH_PIECES = 7
const GROUND_KICKS = ['kick_stomp_L', 'kick_stomp_R', 'kick_low_L', 'kick_low_R']
const VAULTS_FROM = 1
const LOW_WALL = { height: 0.95, depth: 0.2 }
const SECONDS_BETWEEN_FLINCHES = 1.4
const SHOTGUN = 'remington_870'
const WALKER = 'walker'
const MIXED = 'mixed'
const CHARGE = 'm67'
const ARRIVE_EVERY = 0.35
const SECONDS_DEAD = 2.5
const COMES_BACK_AT = [[0, 0, 14], [11, 0, 11], [-11, 0, 11], [13, 0, 0], [-13, 0, 0]]
/** The look of the player as one of them (`HordeLook.cast`). */
const TURNED = 'turned_player'
/** The infection's own clock: one bitten in a limb sickens for `deathSeconds` and drops; a dead one lies `reanimateSeconds` and gets up. */
const SICKENS = UNDEAD_INFECTION.accelerated
/** Seconds of its fall, before it lies. */
const FALLS_FOR = 1.6
/** Times faster the sickness goes once it is put forward. */
const HASTENED = 12
/** Seconds after the bite before the sickness shows: the shove comes first. */
const SHOWS_AFTER = 1.2
/** Seconds the pack has the body for itself at most: it begins to turn as the last of them goes. */
const FEASTS_FOR = 28
/** @type {Record<string, string>} */
const SITE_NAMES = { shoulder: 'no ombro', forearm: 'no braço', leg: 'na perna' }
const STAYS_DOWN = 30
const SEVER = 200
/** The ground of the living people: this side of the screens the dead come from. */
const LIVING_AREA = { minX: -14, minZ: -10, maxX: 14, maxZ: 12 }
/** A pack: how much wider than one alone it tears, what each piece soaks more (m), and the share of the fall it is let go with, into their midst. */
const PACK_TEARS = 1.8
const PACK_SOAKS = 0.018
const PACK_LETS_FALL = 0.6
/** Metres a second it goes down backwards at, from the mouth that let it go. */
const FALLS_BACK = 1.3
/** Share of the radius of a blast within which it lames a leg, and how lame one is after a bite through the trouser, one that tore flesh off, and that blast (0 to 1). */
const BLAST_LAMES_WITHIN = 0.5
const LAMES = { bite: 0.4, torn: 0.8, blast: 0.55 }
/** The radius of what a bite soaks (m). */
const BITE_SOAKS = 0.05
// Of ten that come in, how many of each age while they are mixed: the pack's own shares are nine fresh ones, and none of the others would be seen
const MIXED_AGES = ['fresh', 'fresh', 'fresh', 'fresh', 'recent', 'recent', 'recent', 'old', 'old', 'decrepit']
const MIXED_OUTFITS = ['civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian', 'police', 'civilian', 'military', 'firefighter']
/** @type {[string, string][]} */
const OUTFIT_NAMES = [['civilian', 'Civil'], ['police', 'Policial (colete)'], ['military', 'Militar (colete e capacete)'], ['firefighter', 'Bombeiro']]
/** @type {[string, string][]} */
/** A pack of slow ones with a runner in every few of them. */
const PACK_MIX = 'pack'
const RUNNER_IN = 4
const OTHERS = [['crawler', 'Rastejante'], ['brute', 'Brutamonte'], ['bloater', 'Inchado']]
/** Who comes for the people in the building, and how many of them there are at once, in rows, the near ones past the low walls already; and the strip they come from behind the ones that are there (m). */
const SIEGE = { type: 'runner', count: 260, across: 9, rows: 9, near: 5, every: 0.12, from: 15.2, wide: 14 }
/** @type {Record<string, { name: string, layout: string, way: string }>} */
const SCENES = {
  moves: { name: 'Movimentos', layout: 'moves', way: 'still' },
  gallery: { name: 'Vitrine', layout: 'open', way: 'still' },
  shooting: { name: 'Tiro', layout: 'open', way: 'still' },
  horde: { name: 'Horda', layout: 'horde', way: 'attack' },
  obstacles: { name: 'Obstáculos', layout: 'obstacles', way: 'attack' },
  crush: { name: 'Mureta cheia', layout: 'crush', way: 'attack' },
  climb: { name: 'Muro alto', layout: 'climb', way: 'attack' },
  building: { name: 'Prédio', layout: 'building', way: 'attack' },
  living: { name: 'Gente viva', layout: 'living', way: 'hunt' },
  destruction: { name: 'Destruição', layout: 'destruction', way: 'attack' },
}

/** The range's own key for the blow with the butt. */
const BUTT_KEY = 'KeyG'
const released = new Set([...Object.keys(HANDGUNS), SHOTGUN, 'lighter', CHARGE, ...MELEE_FAMILIES.flatMap((family) => family.weapons), ...Object.keys(BARE), 'shove'])
const page = /** @type {{ __areaReady?: Promise<unknown>; __hordeFalls?: string }} */ (/** @type {unknown} */ (globalThis))

/** @typedef {import('@adatechnology/game-test-room').TestRoom & { readonly avatar: import('@adatechnology/game-characters-three/testing').MannequinAvatar | null }} BenchRoom */
/** @typedef {{ from: { x: number, y: number, z: number }, direction: { x: number, y: number, z: number }, energy: number }} Blow */
/**
 * What the range lends to the bench.
 * @typedef {{
 *   range: ReturnType<typeof import('@adatechnology/game-characters-three/testing').createMannequinRangeModule> | null,
 *   whip: ((blow: Blow) => boolean) | null,
 *   buttTargets: (() => ReturnType<ReturnType<typeof createFight>['buttTargets']>) | null,
 * }} Lent
 */
/**
 * One that was bitten, from the bite until it turns. `identity`, `rises` and `lain` come with the fall.
 * @typedef {{
 *   away: [number, number, number], isThroat: boolean, by: number, since: number, falls: number | null, turns: number, isHastened: boolean,
 *   sickness: import('@adatechnology/game-characters-three/testing').AvatarSickness | null,
 *   bite?: { point: [number, number, number], out: [number, number, number] } | null,
 *   bites?: { point: [number, number, number], out: [number, number, number], tears: number }[] | null,
 *   pieces?: Map<number, number>,
 *   pulled?: { region: number, by: number } | null,
 *   site: import('./zombie-bite.js').Bite['site'], side: 'L' | 'R',
 *   identity: number, rises: number, lain: number,
 * }} Turning
 */

/** @param {import('@adatechnology/game-test-room').TestRoom} room */
export function loadInto(room) {
  /** @type {Lent} */
  const lent = { range: null, whip: null, buttTargets: null }
  const report = loadRange(room, { targets: false, reserve: false, onRange: (/** @type {Lent['range']} */ range) => { lent.range = range }, strike: (/** @type {Blow} */ blow) => lent.whip?.(blow) ?? false, inReach: () => lent.buttTargets?.() ?? [], look: PLAYER_LOOK, arsenal: createArsenal({ locale: 'pt-BR', include: (weapon) => released.has(weapon.id) }) })
  const rangeReady = page.__areaReady
  loadStage(room)
  const area = loadBuilding(room)
  let ready = Promise.resolve()
  room.loadModule({
    id: 'impact_room',
    name: 'Zumbis',
    group: 'impact_room',
    items: () => [],
    /** @param {import('@adatechnology/game-contracts').ModuleHost} host */
    attach(host) {
      const bench = createBench(/** @type {BenchRoom} */ (room), host, lent, area)
      ready = bench.ready
      return bench.dispose
    },
  })
  page.__areaReady = Promise.all([rangeReady, ready])
  return report
}

/** @param {BenchRoom} room @param {import('@adatechnology/game-contracts').ModuleHost} host @param {Lent} lent @param {ReturnType<typeof loadBuilding>} area */
function createBench(room, host, lent, area) {
  const THREE = /** @type {typeof import('three')} */ (host.THREE)
  const horizon = horizonOf(THREE)
  const group = new THREE.Group()
  room.scene.add(group)
  const stage = createStage({ room, host })
  const building = createBuilding({ room, area, host, skeletonOf: (person) => horde?.civilianBodyOf(person)?.skeleton ?? null })
  const watch = createWatchCamera({ THREE, host })
  watch.look([0, 5.2, 0], 0.72, 0.3, 24)
  const gore = createGore(room, host)
  const feast = createRoomFeast({ THREE, scene: group, crowdOf: () => crowd, hordeOf: () => horde, gore, isBusy: (/** @type {number} */ identity) => people?.isBusy(identity) ?? false, onLeft: (/** @type {number} */ identity) => {
    const row = rowOf(identity)
    if (row >= 0 && !moves.isOpen && bench.way === 'attack') crowd.asPlayerCrowd().chase(row, 0)
  } })
  const solve = sharedSolve(createOffFrame(() => host.workers, 'impact horde').solve, page.__hordeFalls ? readRangeFalls(page.__hordeFalls) : undefined)
  /** @type {{ health: number, flinchIn: number, deadFor: number, limp: { side: 'L' | 'R', share: number } | null, leg?: 'footL' | 'footR' }} */
  const player = { health: PLAYER_HEALTH, flinchIn: 0, deadFor: 0, limp: null }
  const state = { x: START[0], z: START[1], y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const bench = { scene: 'gallery', way: 'still', toCome: 0, comeIn: 0, born: 0, kills: 0, isImmortal: true, isEndless: false, isWatching: true }
  /** @type {import('@adatechnology/game-crowd').Crowd} */
  let crowd
  /** @type {import('@adatechnology/game-characters-three').MannequinHorde} */
  let horde
  /** @type {import('@adatechnology/game-crowd').NavObstacleBinding} */
  let walls
  /** @type {ReturnType<typeof createLivingPeople>} */
  let people

  // before what holds the mouse in a bite: the camera of the moves goes on turning through it
  const moves = createMoves({
    THREE,
    room,
    host,
    crowdOf: () => crowd,
    hordeOf: () => horde,
    fightOf: () => fight,
    biteOf: () => bite,
    bring: (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ yaw) => bring(x, z, ageOf(bench.born), outfitOf(bench.born), yaw) ?? -1,
    grab: (/** @type {number} */ i) => {
      crowd.store.state[i] = STATE.GRAB
      target.grab(i)
    },
    onBump: (/** @type {[number, number, number]} */ point, /** @type {number} */ speed) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 12 * speed * speed }),
    isTurning: () => turning !== null,
    /** Whether the one bitten is still on its feet. */
    isAlive: () => turning !== null && turning.falls !== null && !turning.isThroat,
    turningText: () => turningText(),
    hasten: () => { if (turning) turning.isHastened = true },
    dropTurning: () => {
      turning?.sickness?.end()
      turning = null
      feast.end()
    },
  })
  const strike = (/** @type {[number, number, number]} */ direction, /** @type {number} */ strength) => room.strikePlayer({ direction, strength, place: 'chest' })
  const awayFrom = (/** @type {number} */ by) => {
    const way = [state.x - crowd.store.x[by], 0, state.z - crowd.store.z[by]]
    const length = Math.hypot(way[0], way[2]) || 1
    return /** @type {[number, number, number]} */ ([way[0] / length, 0, way[2] / length])
  }
  /** A leg hurt by `share`: they spare it from now on, as much as all it took. Whoever comes back is whole. */
  /** @param {'L' | 'R'} side @param {number} share */
  const lameLeg = (side, share) => {
    const { limp } = player
    // hurt in both they spare the worse one
    if (!limp || limp.side === side || share > limp.share) player.limp = { side, share: Math.min(1, share + (limp?.side === side ? limp.share : 0)) }
  }
  /** @param {number} by */
  const biteLeg = (by) => {
    const away = awayFrom(by)
    /** @type {[number, number, number]} */
    const at = [state.x - away[0] * 0.14, 0.24, state.z - away[2] * 0.14]
    horde.feed(by)
    gore.bitten(at, away)
    lameLeg(player.leg === 'footL' ? 'R' : 'L', LAMES.bite)
    room.avatar?.hitBy?.({ direction: away, strength: 1, place: player.leg = player.leg === 'footL' ? 'footR' : 'footL' })
  }
  /** @param {number} amount @param {number} [by] */
  const hurt = (amount, by) => {
    if (player.health <= 0 || (by !== undefined && parry.refuses(by))) return
    // one that crawls takes hold of the leg, and bites it if it is not shaken off
    if (by !== undefined && crowd.store.crawl[by] && !bite.isHolding && !bumps.isSafe && !turning) {
      bite.ask('leg', false)
      return target.grab(by)
    }
    if (!bench.isImmortal) player.health = Math.max(0, player.health - amount)
    if (player.health <= 0) {
      player.deadFor = 0
      bite.end()
    }
    // what the dead strike with is their mouth: whoever got there has hold of them, and the others come in by themselves
    if (by !== undefined && !crowd.store.crawl[by] && !bite.isHolding && !bumps.isSafe && player.health > 0) {
      crowd.store.state[by] = STATE.GRAB
      return target.grab(by)
    }
    if (by === undefined || bite.isHolding || player.flinchIn > 0) return
    player.flinchIn = SECONDS_BETWEEN_FLINCHES
    gore.player('hurt')
    // one on the floor has them by the leg: it gives under them
    if (crowd.store.crawl[by]) return void biteLeg(by)
    strike(awayFrom(by), 0.15)
  }
  const bumps = createBumps({ room, crowdOf: () => crowd, state, onBump: (/** @type {[number, number, number]} */ point, /** @type {number} */ speed) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 12 * speed * speed }), onFall: () => bite.end() })
  // before all that hears a key: while it asks for one, that key is its own
  const quick = createQuickKey()
  const isFree = () => !bite.isHolding && !bumps.isDown && player.health > 0
  const crushed = createCrushedHeads(THREE, group)
  const morsels = createFleshMorsels(THREE, group)
  /** Pieces of flesh that a hit takes out of a body, on the way it goes. */
  /** @param {[number, number, number]} point @param {[number, number, number]} direction @param {number} pieces */
  const tornOff = (point, direction, pieces) => {
    for (let n = 0; n < pieces; n++) {
      const [aside, on] = [(Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.4]
      morsels.tear({ at: () => point, holds: 0.01, size: 0.025 + Math.random() * 0.035, thrown: [direction[0] * on - direction[2] * aside, 0.6 + Math.random(), direction[2] * on + direction[0] * aside], floor: stage.groundAt(point[0], point[2]) })
    }
  }
  // before the shove: they share the key, and a head under the foot comes first
  const stomp = createStomp({
    room,
    host,
    state,
    crowdOf: () => crowd,
    hordeOf: () => horde,
    gore,
    canStart: () => isFree() && !scatter.isPressed,
    isShod: () => !IS_BAREFOOT,
    /** @param {number} row @param {[number, number, number]} head */
    onHead(row, head) {
      const { store } = crowd
      const [dx, dz] = [head[0] - store.x[row], head[2] - store.z[row]]
      const floor = stage.groundAt(head[0], head[2])
      gore.crushed([head[0], floor + 0.05, head[2]], fight.bloodOf(row))
      crushed.crush({ x: head[0], z: head[2], yaw: Math.atan2(dx, dz), floor })
      for (let n = 0; n < CRUSH_PIECES; n++) {
        const turn = (n / CRUSH_PIECES) * Math.PI * 2 + Math.random()
        const speed = 0.7 + Math.random() * 1.1
        morsels.tear({ at: () => [head[0], floor + 0.06, head[2]], holds: 0.01, size: 0.03 + Math.random() * 0.03, thrown: [Math.cos(turn) * speed, 0.9 + Math.random() * 0.8, Math.sin(turn) * speed], floor })
      }
      store.missing[row] |= MISSING.SKULL
      crowd.kill(row, true)
    },
    /** @param {number} row */
    onCaught(row) {
      // it has the foot from where it lies, and comes after them on its belly from then on
      crowd.store.crawl[row] = 1
      crowd.store.balance[row] = BALANCE.STANDING
      crowd.store.state[row] = STATE.GRAB
      bite.ask('leg', false)
      target.grab(row)
    },
  })
  // the kicks at what lies on the floor are solved for the body that throws them, which the page may dress again
  /** @type {import('@adatechnology/game-characters').skeleton.Skeleton | null} */
  let kicker = null
  const learnKicks = () => {
    const skeletonOf = room.avatar?.skeleton
    if (!skeletonOf || skeletonOf === kicker) return
    kicker = skeletonOf
    for (const id of [...GROUND_KICKS, ...PUSH_KICKS]) askKickKeys(skeletonOf, id, solve)
  }
  const lowWallAhead = () => stage.isLowAhead(state.x, state.z, -Math.sin(room.viewControl.yaw), -Math.cos(room.viewControl.yaw), VAULTS_FROM)
  const cover = createLowCover({
    room,
    canStart: () => isFree() && !room.avatar?.isVaulting,
    groundAt: (/** @type {number} */ x, /** @type {number} */ z) => stage.groundAt(x, z),
    // once behind it they may look anywhere: it is still the wall on that side
    wallAhead: (/** @type {number} */ reach, /** @type {readonly [x: number, z: number] | null | undefined} */ away) => stage.lowWallAhead(state.x, state.z, away ? -away[0] : -Math.sin(room.viewControl.yaw), away ? -away[1] : -Math.cos(room.viewControl.yaw), reach),
  })
  const canButt = () => isFree() && room.tool?.def.action?.kind === 'firearm' && fight.canButt
  // nothing to fire and one of them at arm's length: the click is the blow
  /** @param {MouseEvent} event */
  const onEmptyClick = (event) => {
    if (event.button !== 0 || room.tool?.ammo > 0 || !canButt()) return
    event.stopImmediatePropagation()
    pressKey(BUTT_KEY)
  }
  window.addEventListener('mousedown', onEmptyClick, true)
  const buttons = createActionButtons([
    { id: 'stomp', label: 'Pisar na cabeça', code: 'KeyE', when: () => stomp.isReady },
    { id: 'butt', label: 'Coronhada', code: BUTT_KEY, when: canButt },
    { id: 'shove', label: 'Espalhar os zumbis', code: 'KeyE', when: () => scatter.isPressed },
    { id: 'vault', label: 'Pular a mureta', code: 'Space', when: () => isFree() && !room.avatar?.isVaulting && lowWallAhead() },
    { id: 'cover', label: () => (cover.isTaken ? 'Sair da mureta' : 'Esconder-se'), code: COVER_KEY, when: () => cover.isTaken || cover.isReady },
  ])
  const scatter = createScatter({ hasButton: true, room, crowdOf: () => crowd, state, canStart: () => !bite.isHolding && !bumps.isDown, onShove: () => gore.player('grab'), onHit: (/** @type {[number, number, number]} */ point) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 160 }) })
  /** Which way one that was bitten and lives shoves it off. */
  /** @type {[number, number, number] | null} */
  let torn = null
  const bite = createBite({
    quick,
    isTaken: (/** @type {number} */ identity) => people?.has(identity) ?? false,
    room,
    host,
    crowdOf: () => crowd,
    onShove: () => gore.player('grab'),
    onLegBlow: (/** @type {number} */ by, /** @type {Parameters<ReturnType<typeof createFight>['strikeHolder']>[2]} */ what) => fight.strikeHolder(by, { ...BARE.kick, sound: 'kick' }, what),
    onFree: (/** @type {{ x: number, z: number }} */ hold) => scatter.push(hold.x, hold.z),
    onEnd: () => {
      state.grabbedBy = -1
      if (torn) scatter.push(-torn[0], -torn[2])
      torn = null
    },
    hordeOf: () => horde,
    /** @param {import('./zombie-bite.js').Bite} bitten */
    onBite: ({ by, away, at, out }) => {
      horde.feed(by)
      gore.bitten(at(), away)
      gore.suffers(at(), false)
      if (room.avatar?.mannequin) markBite(room.avatar.mannequin, at(), out)
    },
    /** @param {import('./zombie-bite.js').Bite} bitten */
    onTorn: ({ by, away, at, out, site, side }) => {
      if (room.avatar?.mannequin) markBite(room.avatar.mannequin, at(), out, true)
      const isThroat = site === 'neck'
      feast.showPiece(crowd.store.identity[by], isThroat)
      // bitten again while it sickens, it is no better for it: the clock goes on
      if (isThroat || !turning) {
        turning?.sickness?.end()
        turning = /** @type {Turning} */ ({ away, isThroat, bite: { point: at(), out }, site, side, by: crowd.store.identity[by], since: 0, falls: isThroat ? 0 : SICKENS.deathSeconds, turns: FALLS_FOR + SICKENS.reanimateSeconds, isHastened: moves.isShowing, sickness: null })
      }
      gore.torn(at, /** @type {[number, number, number]} */ (away.map((value) => -value)), site === 'neck')
      gore.suffers(at(), true)
      if (site === 'leg') lameLeg(side, LAMES.torn)
      // the throat is the end of it, whoever it is: down where it stood
      if (site === 'neck') return
      strike(away, 0.6)
      hurt(PLAYER_DEFAULTS.numbers.biteDamage)
      torn = away
    },
    onPack: {
      onVoice: (/** @type {number} */ id, /** @type {Parameters<ReturnType<typeof createGore>['heard']>[0]} */ moment) => { const row = rowOf(id); if (row >= 0) gore.heard(moment, [crowd.store.x[row], 1.5, crowd.store.z[row]]) },
      /** @param {import('./zombie-pack.js').PackBite} bitten */
      onBite: ({ id, at, out, away, isFirst }) => {
        horde.feed(rowOf(id))
        gore.bitten(at(), /** @type {[number, number, number]} */ (away))
        if (isFirst && room.avatar?.mannequin) markBite(room.avatar.mannequin, at(), out)
      },
      /** @param {import('./zombie-pack.js').PackBite} bitten */
      onTorn: ({ id, at, out, away, size }) => {
        if (room.avatar?.mannequin) markBite(room.avatar.mannequin, at(), out, true, size * PACK_TEARS)
        feast.showPiece(id)
        gore.torn(at, /** @type {[number, number, number]} */ (away.map((value) => -value)), false)
        gore.suffers(at(), true)
      },
      /** @param {import('./zombie-pack.js').PackDeath} death */
      onDeath: ({ torn: pieces, first, bites, pulled }) => {
        turning?.sickness?.end()
        const facing = /** @type {NonNullable<typeof room.avatar>} */ (room.avatar).root.rotation.y
        turning = /** @type {Turning} */ ({ away: [-Math.sin(facing) * PACK_LETS_FALL, 0, -Math.cos(facing) * PACK_LETS_FALL], isThroat: true, bites, pieces: new Map(pieces), pulled, by: first, since: 0, falls: 0, turns: FALLS_FOR + SICKENS.reanimateSeconds, isHastened: moves.isShowing, sickness: null })
        if (pulled) turning.pieces?.set(pulled.region, FEAST_GONE)
      },
    },
  })
  const parry = createParry({ room, quick, crowdOf: () => crowd, hordeOf: () => horde, state, canStart: () => isFree() && !bumps.isSafe && !moves.isShowing, bite, onShove: () => gore.player('grab'), onHit: (/** @type {[number, number, number]} */ point) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 160 }) })
  /** @param {number} identity */
  const rowOf = (identity) => crowd.store.identity.subarray(0, crowd.store.n).indexOf(identity)
  /** One that was bitten falls dead and gets up as one of them: at once from the throat, from a limb once the sickness is through with it. From the fall on it is a body of the crowd, in the pose it was in. */
  /** @type {Turning | null} */
  let turning = null
  /** @param {number} identity */
  const headOf = (identity) => {
    const row = rowOf(identity)
    const head = row < 0 ? undefined : [...(horde.bodyVolumes(row) ?? [])].find(({ region }) => region === 0)
    return head ? /** @type {[number, number, number]} */ ([...head.start]) : null
  }
  /** Of these places, the one with the dead farthest from it: whoever comes back is not in their hands at once. */
  /** @param {number[][]} places */
  const farthestOf = (places) => {
    const { store } = crowd
    const nearest = (/** @type {number[]} */ [x, , z]) => Array.from({ length: store.n }, (_, i) => Math.hypot(store.x[i] - x, store.z[i] - z)).reduce((least, far) => Math.min(least, far), Infinity)
    return places.reduce((/** @type {number[]} */ best, /** @type {number[]} */ place) => (nearest(place) > nearest(best) ? place : best))
  }
  /** @param {Turning} bitten */
  const fallDead = ({ away, isThroat, sickness, by, pieces }) => {
    sickness?.end()
    const { avatar } = /** @type {{ avatar: NonNullable<BenchRoom["avatar"]> }} */ (room)
    const { x, y, z } = avatar.root.position
    const yaw = avatar.root.rotation.y
    const i = crowd.spawn(x, z, crowd.typeIndex(WALKER), { age: 'fresh', outfit: 'civilian' })
    if (i < 0) return
    const { store } = crowd
    const identity = store.identity[i]
    store.yaw[i] = store.renderYaw[i] = yaw
    const lies = FALLS_FOR + (feast.begin(identity, by, /** @type {ReadonlyMap<import('@adatechnology/game-crowd').Region, number> | undefined} */ (pieces)) > 0 ? FEASTS_FOR : 0)
    horde.arriveAs(identity, { cast: TURNED, posed: avatar.drawn, x, y, z, yaw, turnsIn: lies + SICKENS.reanimateSeconds })
    const rises = store.reaction[i]
    store.reaction[i] = STAYS_DOWN
    crowd.knockDown(i, { x: away[0] * FALLS_BACK, z: away[2] * FALLS_BACK })
    turning = /** @type {Turning} */ ({ ...turning, identity, rises, turns: lies + SICKENS.reanimateSeconds, lain: 0 })
    if (isThroat) gore.bleeds(() => headOf(identity), 'artery')
    avatar.mannequin.holes.clear()
    player.limp = null
    if (moves.isOpen) room.placePlayer(.../** @type {Parameters<typeof room.placePlayer>} */ (moves.PARKED))
    else room.placePlayer(/** @type {[number, number, number]} */ (farthestOf(COMES_BACK_AT)), [x, 1.2, z])
  }
  /** The arm stays with the one that had it: what is left can still get up, a limb less and not weaker. */
  /** @param {number} row @param {NonNullable<Turning['pulled']>} pulled */
  const pullOff = (row, { region, by }) => {
    const { hp } = crowd.store
    const had = hp[row]
    crowd.damage(row, { region: /** @type {import('@adatechnology/game-crowd').Region} */ (region), amount: SEVER, distance: 1, cut: 1 })
    if (crowd.store.identity[row] === turning?.identity) hp[row] = had
    feast.showPiece(by)
  }
  /** @param {number} delta */
  const updateTurning = (delta) => {
    if (!turning) return
    if (turning.falls !== null) {
      const step = turning.isHastened ? delta * HASTENED : delta
      turning.since += step
      // one still being fed on has no time to fall ill
      if (!turning.isThroat && !turning.sickness && !bite.isHolding && turning.since > SHOWS_AFTER && (!moves.isOpen || moves.isEscaping)) turning.sickness = createAvatarSickness(/** @type {NonNullable<BenchRoom['avatar']>} */ (room.avatar), /** @type {Turning & { site: import('@adatechnology/game-characters').skeleton.BittenSite }} */ (turning), SICKENS)
      turning.sickness?.at(turning.since)
      if ((turning.falls -= step) > 0) return
      turning.falls = null
      return fallDead(turning)
    }
    const row = rowOf(turning.identity)
    if (row >= 0 && turning.bites) {
      for (const { point, out, tears } of turning.bites) horde.wound(row, { origin: /** @type {[number, number, number]} */ (point.map((value, n) => value + out[n] * 0.3)), direction: /** @type {[number, number, number]} */ (out.map((value) => -value)), radius: BITE_SOAKS + PACK_SOAKS * tears })
      turning.bites = null
      if (turning.pulled) pullOff(row, turning.pulled)
    }
    if (row >= 0 && turning.bite) {
      // drawn by now: the bite goes over to it, where it was
      const { point, out } = turning.bite
      horde.wound(row, { origin: /** @type {[number, number, number]} */ (point.map((value, n) => value + out[n] * 0.3)), direction: /** @type {[number, number, number]} */ (out.map((value) => -value)), radius: BITE_SOAKS })
      turning.bite = null
    }
    turning.lain += delta
    // the last of them gone, what is left of it turns
    const early = turning.turns - SICKENS.reanimateSeconds
    if (turning.lain > FALLS_FOR && early > 0 && !feast.isEaten) {
      horde.hastenTurn(turning.identity, early)
      turning.turns = SICKENS.reanimateSeconds
    }
    if ((turning.turns -= delta) > SICKENS.reanimateSeconds) return
    // nothing left in its chest: it never gets up
    const isHollow = feast.isHollow
    if (isHollow && row >= 0) {
      turning = null
      return crowd.kill(row)
    }
    if (turning.turns > 0) return
    feast.end()
    if (row >= 0) crowd.store.reaction[row] = turning.rises
    turning = null
  }
  /** What the one bitten is going through, for the page; null when nobody is. */
  const turningText = () => {
    if (!turning) return null
    if (turning.falls === null && feast.isEaten && turning.lain > FALLS_FOR) return feast.isHollow ? 'Devorada: não sobra o que levantar' : 'Sendo devorada'
    if (turning.falls === null) return turning.turns > SICKENS.reanimateSeconds ? 'Morreu da mordida' : `Morto no chão: vira zumbi em ${Math.ceil(Math.max(0, turning.turns))} s`
    if (turning.isThroat) return 'Mordida mortal no pescoço'
    if (moves.isOpen && !moves.isEscaping) return `Mordida ${SITE_NAMES[turning.site]}: ainda viva, ele volta a morder`
    const phase = turning.since < SICKENS.feverSeconds ? 'febre começando' : turning.since < SICKENS.deliriumSeconds ? 'febre alta' : 'delírio'
    return `Mordida ${SITE_NAMES[turning.site]}: ${phase}, morre em ${Math.ceil(turning.falls)} s`
  }
  const target = {
    state,
    /** @param {number} by */
    grab(by) {
      if (bumps.isSafe || parry.refuses(by)) return void crowd.asPlayerCrowd().chase(by, PLAYER_DEFAULTS.numbers.grabAttackCooldown)
      state.grabbedBy = by
      gore.player('grab')
      // held again: the struggle takes the body over, and the sickness comes back after it
      if (turning) {
        turning.sickness?.end()
        turning.sickness = null
      }
      gore.heard('attack', [crowd.store.x[by], 1.5, crowd.store.z[by]])
      bite.begin(by)
    },
    hurt,
    knock: () => void bumps.pressed(),
    rammed: (/** @type {Parameters<typeof bumps.rammed>[0]} */ ram) => bumps.rammed(ram),
    release: () => bite.end(),
  }
  const fight = createFight({ THREE, room, host, state, gore, crowdOf: () => crowd, hordeOf: () => horde, heldByLegOf: () => bite.byLeg, onHurt: (/** @type {number} */ agent, /** @type {Parameters<ReturnType<typeof createBite>['loosen']>[1]} */ what) => bite.loosen(crowd.store.identity[agent], what), onShred: tornOff, peopleOf: () => people })
  lent.buttTargets = fight.buttTargets
  // the butt of the gun, swung at nobody of the range: whoever has them by the leg takes it
  lent.whip = (/** @type {Blow} */ { energy }) => {
    if (bite.byLeg < 0) return false
    fight.strikeHolder(bite.byLeg, { damage: 'blunt', energy, mass: 1, sound: 'blunt' }, 'whip')
    return true
  }

  // ---- who comes in
  /** @param {number} n */
  const ageOf = (n) => (panel.values.age === MIXED ? MIXED_AGES[(n * 7) % MIXED_AGES.length] : /** @type {string} */ (panel.values.age))
  /** @param {number} n */
  const outfitOf = (n) => (panel.values.outfit === MIXED ? MIXED_OUTFITS[(n * 3) % MIXED_OUTFITS.length] : /** @type {string} */ (panel.values.outfit))
  /** @param {number} x @param {number} z @param {string} age @param {string} outfit @param {number} [yaw] */
  const bring = (x, z, age, outfit, yaw) => {
    const asked = /** @type {string} */ (panel.values.type)
    const agent = crowd.spawn(x, z, crowd.typeIndex(asked === PACK_MIX ? (bench.born % RUNNER_IN === RUNNER_IN - 1 ? 'runner' : WALKER) : asked), { age, outfit })
    if (agent < 0) return agent
    bench.born++
    crowd.store.yaw[agent] = crowd.store.renderYaw[agent] = yaw ?? Math.atan2(state.x - x, state.z - z)
    if (bench.way === 'still') keepStill(crowd.store, agent)
    else if (bench.way === 'attack') crowd.asPlayerCrowd().chase(agent, 0)
    return agent
  }
  const clearDead = () => {
    for (let i = crowd.store.n - 1; i >= 0; i--) crowd.remove(i)
    bite.end()
    people.clear()
    turning?.sickness?.end()
    turning = null
    bumps.clear()
    feast.clear()
    gore.clear()
    crushed.clear()
    morsels.clear()
    bench.toCome = 0
  }
  /** @type {Record<string, (count: number) => void>} */
  const PLACES = {
    /** The four ages side by side, a row for each of the bodies asked. */
    gallery(count) {
      const ages = panel.values.age === MIXED ? UNDEAD_AGES.ages.map(({ id }) => id) : [/** @type {string} */ (panel.values.age)]
      const across = ages.length > 1 ? ages.length : 5
      for (let n = 0; n < count; n++) bring(((n % across) - (across - 1) / 2) * 1.3, 5 - Math.floor(n / across) * 1.8, ages[n % ages.length], outfitOf(Math.floor(n / ages.length) + (ages.length === 1 ? n : 0)), 0)
    },
    shooting(count) {
      for (let n = 0; n < count; n++) bring(((n % 5) - 2) * 1.9 + (Math.floor(n / 5) % 2) * 0.9, 3 - (n % 3) * 1.1 - Math.floor(n / 5) * 3.6, ageOf(n), outfitOf(n))
    },
    // behind the screen at the far end, a few at a time
    horde(count) { bench.toCome = count },
    obstacles(count) { bench.toCome = count },
    /** A row of them against the low wall and the others behind it, pushing. */
    crush(count) {
      const across = 7
      for (let n = 0; n < count; n++) bring(((n % across) - (across - 1) / 2) * 1.05 + ((n * 5) % 3 - 1) * 0.12, -1 - Math.floor(n / across) * 0.85 - ((n * 7) % 4) * 0.07, ageOf(n), outfitOf(n))
    },
    /** All of them at a run from behind against a wall too high for one alone. */
    climb(count) {
      const across = 6
      for (let n = 0; n < count; n++) bring(((n % across) - (across - 1) / 2) * 1.1 + ((n * 5) % 3 - 1) * 0.15, -4.5 - Math.floor(n / across) * 1.1 - ((n * 7) % 4) * 0.1, ageOf(n), outfitOf(n))
    },
    /** All of them at a run, for the people in the building: the first past the low walls, the rest from before them. */
    building(count) {
      const { across, rows, near } = SIEGE
      const first = Math.min(count, across * rows)
      bench.toCome = count - first
      for (let n = 0; n < first; n++) {
        const row = Math.floor(n / across)
        // apart enough not to fall over one another as they set off: each row between the ones of the row before
        const z = row < near ? 1.8 + row * 1.3 : 10.6 + (row - near) * 1.05
        bring(((n % across) - (across - 1) / 2 + (row % 2) * 0.5 - 0.25) * 1.55 + (((n * 5) % 3) - 1) * 0.15, z + ((n * 7) % 4) * 0.12, ageOf(n), outfitOf(n), Math.PI)
      }
    },
    living(count) {
      people.fill(Number(panel.values.people), stage.isFree)
      bench.toCome = count
    },
    destruction(count) {
      for (let n = 0; n < count; n++) bring(((n % 7) - 3) * 1.4, -6.3 - Math.floor(n / 7) * 1.2 - (n % 2) * 0.5, ageOf(n), outfitOf(n))
    },
  }
  const comeIn = () => {
    if (bench.scene === 'building') return bring((Math.random() - 0.5) * SIEGE.wide, SIEGE.from + Math.random(), ageOf(bench.born), outfitOf(bench.born), Math.PI)
    const x = (Math.random() - 0.5) * 17
    bring(x, -16.2 - Math.random() * 1.4, ageOf(bench.born), outfitOf(bench.born))
  }
  const fill = () => {
    clearDead()
    if (bench.scene === 'moves') return moves.fresh()
    PLACES[bench.scene](Number(panel.values.count))
  }
  /** @param {string} scene */
  const play = (scene) => {
    moves.close()
    bench.scene = scene
    bench.kills = 0
    bench.way = SCENES[scene].way
    panel.mark(scene)
    clearDead()
    crowd.corpses.clear()
    building.close()
    stage.lay(SCENES[scene].layout)
    if (scene === 'building') building.open(crowd, Number(panel.values.count))
    watch.set(scene === 'building' && bench.isWatching)
    if (STAND[scene]) room.placePlayer(...STAND[scene])
    if (scene === 'moves') moves.open()
    else fill()
  }
  const blindAll = () => { for (let i = 0; i < crowd.store.n; i++) crowd.store.missing[i] |= BLINDED }
  const blast = () => {
    if (moves.isOpen) return moves.press('explode')
    // in the middle of them, never on the player
    const { store } = crowd
    const alive = [...Array(store.n).keys()].filter((i) => Math.hypot(store.x[i] - state.x, store.z[i] - state.z) > 6)
    const middle = alive.length > 0 ? [store.x, store.z].map((axis) => alive.reduce((sum, i) => sum + axis[i], 0) / alive.length) : [0, -5]
    room.blastAt(CHARGE, [middle[0], 0.25, middle[1]])
  }
  /** @param {string} way */
  const setWay = (way) => {
    const move = { still: 'still', walk: 'walk', attack: 'reach' }[way]
    if (moves.isOpen && move) return moves.press(move)
    bench.way = way
    for (let i = 0; i < crowd.store.n; i++) {
      if (way === 'still') keepStill(crowd.store, i)
      else if (way === 'walk' || way === 'hunt') crowd.store.state[i] = STATE.WANDER
      else crowd.asPlayerCrowd().chase(i, 0)
    }
  }
  /** @type {{ type: string | number, count: string | number } | null} */
  let chosen = null
  const leaveSiege = () => {
    for (const [id, value] of Object.entries(chosen ?? {})) panel.choose(id, value)
    chosen = null
  }
  /** The building is for a crowd of runners, whatever was chosen for the scene before, which has it back after; once there it is as the panel says. */
  const siege = () => {
    if (bench.scene !== 'building') {
      chosen = { type: panel.values.type, count: panel.values.count }
      panel.choose('type', SIEGE.type)
      panel.choose('count', SIEGE.count)
    }
    return panel.during('Montando o prédio…', () => play('building'), fill)
  }
  const panel = createPanel({
    scenes: Object.entries(SCENES).map(([id, { name }]) => [id, name]),
    choices: {
      type: { label: 'Tipo', value: WALKER, options: [[WALKER, 'Lento'], ['runner', 'Corredor'], [PACK_MIX, 'Lentos e Corredores'], ...OTHERS.map(([id, name]) => /** @type {[string, string, boolean]} */ ([id, `${name} (a fazer)`, true]))] },
      age: { label: 'Fase', value: MIXED, options: [[MIXED, 'Misturadas'], ...UNDEAD_AGES.ages.map(({ id, name }) => /** @type {[string, string]} */ ([id, name['pt-BR']]))] },
      outfit: { label: 'Roupa', value: MIXED, options: [[MIXED, 'Misturadas'], ...OUTFIT_NAMES] },
      count: { label: 'Quantos', value: 12, options: [1, 4, 8, 12, 20, 35, 60, 80, 120, 150, 180, 220, 260].map((n) => /** @type {[number, string]} */ ([n, String(n)])) },
      people: { label: 'Pessoas (na cena Gente viva)', value: 4, options: [0, 2, 4, 6, 8].map((n) => /** @type {[number, string]} */ ([n, String(n)])) },
      way: { label: 'O que fazem', value: '', options: [['', 'O da cena'], ['still', 'Parados'], ['walk', 'Andando à toa'], ['attack', 'Atacam']] },
    },
    toggles: { boots: { label: 'De botas', value: !IS_BAREFOOT }, slow: { label: 'Câmera lenta', value: false }, immortal: { label: 'Imortal', value: true }, endless: { label: 'Repor mortos', value: false }, watch: { label: 'Assistir de fora (cena Prédio)', value: true } },
    actions: [['refill', 'Trazer de novo'], ['clear', 'Limpar'], ['blast', 'Explodir'], ['attack', 'Mandar atacar'], ['blind', 'Cegar todos'], ['distract', 'Barulho onde olho']],
    onScene: (/** @type {string} */ scene) => (scene === 'building' ? siege() : (leaveSiege(), play(scene))),
    /** @param {string} id @param {string} value */
    onChoice: (id, value) => {
      if (id === 'way') setWay(value || SCENES[bench.scene].way)
      else fill()
    },
    /** @param {string} id @param {boolean} isOn */
    onToggle: (id, isOn) => {
      if (id === 'boots') {
        const search = new URLSearchParams(globalThis.location.search)
        if (isOn) search.delete(BAREFOOT_PARAM)
        else search.set(BAREFOOT_PARAM, '1')
        globalThis.location.search = search.toString()
      }
      if (id === 'slow') room.setSlowMotion(isOn)
      if (id === 'immortal') bench.isImmortal = isOn
      if (id === 'endless') bench.isEndless = isOn
      if (id === 'watch') {
        bench.isWatching = isOn
        watch.set(isOn && bench.scene === 'building')
      }
    },
    onAction: (/** @type {string} */ id) => /** @type {Record<string, () => unknown>} */ ({ refill: fill, clear: clearDead, blast, attack: () => setWay('attack'), blind: blindAll, distract: noise.distract })[id](),
  })

  const looksOfPeople = peopleLooks(LOOKS_SEED)
  /** @param {string} layout */
  const build = (layout) => {
    stage.lay(layout)
    const grid = createNavGrid({ size: GRID_SIZE })
    crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: CAPACITY, grid, target, numbers: { targetBody: PLAYER_BODY, attackRange: BITE_REACH }, physics: { ...CROWD_PHYSICS_DEFAULTS, contact: { .../** @type {Exclude<typeof CROWD_PHYSICS_DEFAULTS.contact, boolean | undefined>} */ (CROWD_PHYSICS_DEFAULTS.contact), radius: BODY_RADIUS }, balance: { .../** @type {Exclude<typeof CROWD_PHYSICS_DEFAULTS.balance, boolean | undefined>} */ (CROWD_PHYSICS_DEFAULTS.balance), shoveFlinch: 1 }, playerPressure: { enabled: true, crushDamagePerSecond: 0 }, worker: 'off' } })
    walls = stage.bind(crowd)
    crowd.on('effect', (event) => fight.effect(event))
    crowd.on('kill', (event) => {
      bench.kills++
      fight.died(event)
      if (bench.isEndless) bench.toCome++
    })
    const bodies = new THREE.Group()
    group.add(bodies)
    horde = createMannequinHorde({ THREE, scene: bodies, crowd, solve, onPart: (agent, torn) => fight.part(agent, torn), groundAt: stage.groundAt, walls: () => (building.isOpen ? [...stage.boxes, ...building.boxes] : stage.boxes), lookByIdentity: true, onBodySound: (sound, position, force) => host.audio?.play({ sound: sound === 'crack' ? 'bone_crack' : 'body_fall', position: /** @type {[number, number, number]} */ (position), volume: 0.35 + 0.65 * force }), castShadow: true, looks: /** @type {import('@adatechnology/game-characters-three').HordeLook[]} */ ([...drawUndeadLooks(LOOKS_SEED), ...drawUndeadOutfits(LOOKS_SEED)].map((look) => ({ ...look, coverJoints: /** @type {const} */ ('all') }))).concat(/** @type {import('@adatechnology/game-characters-three').HordeLook} */ (turnedLookOf({ sex: 'male', colors: PLAYER_LOOK.colors, clothes: PLAYER_LOOK.clothes, wear: { uniform: PLAYER_LOOK.uniform }, coverJoints: 'all', cast: TURNED })), /** @type {import('@adatechnology/game-characters-three').HordeLook[]} */ (looksOfPeople.turned)), civilians: () => (building.isOpen ? building.people : people.people.list), civilianLooks: /** @type {import('@adatechnology/game-characters-three').HordeLook[]} */ (looksOfPeople.alive) })
    ;/** @type {typeof horde & { root?: import('three').Group }} */ (horde).root = bodies
    people = createLivingPeople({ THREE, scene: group, host, crowd, hordeOf: () => horde, gore, area: LIVING_AREA, sickens: SICKENS, walker: WALKER, isTaken: (/** @type {number} */ identity) => feast.has(identity) || bite.has(identity), onLeft: () => {} })
  }
  const noise = createPlayerNoise({ THREE, host, room, crowdOf: () => crowd, state })
  const stopBlasts = host.on((event) => {
    if (event.type !== 'explosion') return
    if (player.health > 0 && Math.hypot(event.point[0] - state.x, event.point[2] - state.z) < event.radius * BLAST_LAMES_WITHIN) lameLeg(Math.random() < 0.5 ? 'L' : 'R', LAMES.blast)
    crowd.blast({ point: event.point, energy: event.energy, radius: event.radius, ...(event.lethalRadius === undefined ? {} : { lethalRadius: event.lethalRadius }), reach: (point) => host.blastReach?.(event.point, /** @type {import('@adatechnology/game-contracts').Vec3} */ (point)) ?? 1 })
  })

  const stopFrame = host.onFrame((delta) => {
    const [x, , z] = room.playerPosition
    Object.assign(state, { x, y: 0, z, floor: 0, alive: player.health > 0 && (bench.way === 'attack' || bench.way === 'hunt') })
    player.flinchIn -= delta
    if (player.health <= 0 && (player.deadFor += delta) > SECONDS_DEAD) {
      player.health = PLAYER_HEALTH
      player.limp = null
      room.placePlayer(...(STAND[bench.scene] ?? STAND.shooting))
      fill()
    }
    if (bench.toCome > 0 && (bench.comeIn -= delta) <= 0 && horde.kinds.every(({ ready }) => ready)) {
      bench.comeIn = bench.scene === 'building' ? SIEGE.every : ARRIVE_EVERY
      bench.toCome--
      comeIn()
    }
    if (moves.isOpen) moves.update(delta, state)
    else if (bench.way === 'still') for (let i = 0; i < crowd.store.n; i++) if (crowd.store.balance[i] === BALANCE.STANDING) keepStill(crowd.store, i)
    room.avatar?.spareLeg?.(player.limp)
    bite.update(delta)
    updateTurning(delta)
    people.update(delta)
    feast.update(delta, turning !== null && turning.lain > FALLS_FOR)
    gore.update(delta)
    gore.speak(delta, crowd.store, state, (identity) => feast.isEating(identity) || people.isEating(identity))
    fight.update(delta)
    stage.update(delta)
    walls.sync()
    // watched from outside, they are after the ones in the building, not the player
    const isLured = building.isOpen && watch.camera !== null
    const own = { x: state.x, y: state.y, z: state.z }
    if (isLured) Object.assign(state, building.lure)
    building.update(delta)
    crowd.update(delta)
    // one gets in, another comes
    bench.toCome += building.settle()
    Object.assign(state, own)
    bite.settle(delta)
    people.settle(delta)
    quick.update(delta)
    if (!moves.isOpen) {
      parry.update(delta)
      bumps.update(delta)
      scatter.update(delta)
      stomp.update(delta)
      crushed.update(delta)
      morsels.update(delta)
    }
    learnKicks()
    cover.update(delta)
    state.crouch = room.viewControl.crouching || cover.isTaken
    noise.update(delta)
    buttons.update()
    watch.update()
    horde.update(delta, { ...horizon(moves.camera ?? watch.camera ?? room.camera), target: state })
    crowd.updateCorpses(delta, () => true)
    panel.say(player.health <= 0 ? 'Você morreu: a cena recomeça.' : `De pé: ${crowd.store.n}   Derrubados: ${bench.kills}${bench.isImmortal ? '' : `   Vida: ${Math.round(player.health)}`}${turning ? `   ${turningText()}` : ''}${bench.scene === 'living' ? `   ${people.text}` : ''}`)
  })

  build(SCENES.gallery.layout)
  panel.mark('gallery')
  room.placePlayer(...STAND.gallery)
  // the move over the low walls takes half a second to solve: with the page's loading, not at the first jump
  const built = () => horde
  const ready = built().warm().then(fill).then(() => { room.avatar?.vault?.(LOW_WALL) })
  ;/** @type {{ impactRoom?: unknown }} */ (globalThis).impactRoom = { room, get crowd() { return crowd }, get horde() { return horde }, get people() { return people }, bench, building, watch, moves, panel, play, fill, setWay, blast, bite, stage, state, player, stomp, cover, host, quick, parry }
  return {
    ready,
    dispose() {
      stopFrame()
      moves.dispose()
      stopBlasts()
      noise.dispose()
      fight.dispose()
      building.close()
      watch.dispose()
      stage.dispose()
      walls?.dispose()
      bite.dispose()
      scatter.dispose()
      stomp.dispose()
      cover.dispose()
      crushed.dispose()
      morsels.dispose()
      window.removeEventListener('mousedown', onEmptyClick, true)
      buttons.dispose()
      quick.dispose()
      gore.dispose()
      feast.dispose()
      panel.dispose()
      horde.dispose()
      room.scene.remove(group)
    },
  }
}

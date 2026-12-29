// The playable mission (dist/sala-jogo.html): the shooting room's player (body, weapons in hand, cameras) against the kit's dead, in the place of `mission-site.js`. The room fires and
// swings; this page only hands its rounds and blows to the crowd and the crowd's attacks to the player.
import { createMannequinHorde, createOffFrame } from '@adatechnology/game-characters-three'
import { readRangeFalls, sharedSolve } from '@adatechnology/game-characters-three/testing'
import { drawUndeadLooks, drawUndeadOutfits, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import { PLAYER_DEFAULTS } from '@adatechnology/game-player'
import { HANDGUNS, MELEE_FAMILIES, createArsenal } from '@adatechnology/game-weapons'
import { createBodyShields } from '@adatechnology/game-weapons-three'

import { loadInto as loadRange } from './range.js'
import { createBite } from './zombie-bite.js'
import { createBumps } from './zombie-bumps.js'
import { createScatter } from './zombie-scatter.js'
import { horizonOf } from './horde-view.js'
import { BARE, createFight } from './zombie-fight.js'
import { createGore } from './zombie-gore.js'
import { createMission, itemDrawing } from './mission.js'
import { PISTOL } from './mission-script.js'
import { createPartner } from './mission-partner.js'
import { createSite, loadSite } from './mission-site.js'

/** @typedef {import('@adatechnology/game-test-room').TestRoom} TestRoom */
/** @typedef {import('@adatechnology/game-contracts').ModuleHost} ModuleHost */
/** @typedef {import('@adatechnology/game-crowd').Crowd} Crowd */
/** @typedef {import('@adatechnology/game-crowd').CrowdTarget} CrowdTarget */
/** @typedef {import('@adatechnology/game-characters-three').MannequinHorde & { root: import('three').Group }} RoomHorde */
/** @typedef {import('./range.js').RangeExtra} RangeExtra */
/**
 * What the range lends, as it loads.
 * @typedef {{
 *   guns: Parameters<NonNullable<RangeExtra['onGuns']>>[0] | null, range: Parameters<NonNullable<RangeExtra['onRange']>>[0] | null,
 *   strike: RangeExtra['strike'] | null, buttTargets: RangeExtra['inReach'] | null,
 * }} Lent
 */
/** @typedef {NonNullable<Lent['guns']>} Guns */
/** @typedef {NonNullable<Lent['range']>} Range */

const DEFAULT_LOOKS = 8
// the build solves the falls of these (horde-falls.mjs)
const LOOKS_SEED = 84
const CAPACITY = 14
const GRID_SIZE = 80
const NIGHT_SHARE = 0.22
const MOON_SHARE = 0.35
const MOON_COLOR = 0x8fa6d8
const PLAYER_HEALTH = 100
// the player's own half width: the dead stop at it, and are pushed aside by it
const PLAYER_BODY = 0.22
const BITE_DAMAGE = PLAYER_DEFAULTS.numbers.biteDamage
// a claw shows on the player's body at most this often, or the view never rests
const SECONDS_BETWEEN_FLINCHES = 1.4
const REHEARSAL_FRAMES = 14
const REHEARSAL_SECONDS = 15
const CALM_FRAME = 0.15
const SHOTGUN = 'remington_870'
// the pair of the military police: the same uniform, the partner in the riot helmet
const officer = /** @type {(skins: { skin: number, shade: number, lip: number, hair: number, head: 'cap' | 'helmet' }) => NonNullable<RangeExtra['look']> & Parameters<typeof createPartner>[0]['look']} */ (({ skin, shade, lip, hair, head }) => ({
  colors: { body: skin, joint: shade, lid: shade, lip, hair },
  clothes: { upper: 0x6f7d92, lower: 0x4a5568, boots: 0x121316, sleeves: 'long', gloves: 0x17181b },
  coverJoints: 'all',
  uniform: { cloth: 0x5a677b, head, kneePads: head === 'helmet', radio: true, beltGear: true, patch: { text: 'POLÍCIA', field: 0x1a2230, border: 0xd8b13a } },
  carry: { vest: { color: 0x3a3e45, dark: 0x26292e, label: 'POLÍCIA' } },
}))
const PLAYER_LOOK = officer({ skin: 0xb48663, shade: 0x9c7050, lip: 0xa06b57, hair: 0x20160f, head: 'cap' })
const PARTNER_LOOK = officer({ skin: 0x8a5f43, shade: 0x744e36, lip: 0x744a3d, hair: 0x15100c, head: 'helmet' })
// what the player and the partner carry by the role the player takes
/** @type {Record<'shield' | 'gun', { player: string, partner: string, partnerRole: import('./mission-partner.js').Role }>} */
const ROLES = {
  shield: { player: PISTOL, partner: SHOTGUN, partnerRole: 'gun' },
  gun: { player: SHOTGUN, partner: PISTOL, partnerRole: 'shield' },
}
const SHIELD_COVERS = 0.35
const SHIELD_REACH = 1.7
const SHIELD_SHOVE = 3
const BRIEFING = 'Você é Rocha. Seu parceiro é Nunes. Um leva o escudo, o outro a calibre 12: escolha o seu papel. Chegue à delegacia, ponha o rádio no ar e saia vivo.\n\nWASD anda · mouse mira e atira · R recarrega · 1 a 0 troca a arma · V troca a câmera\nE abre portas e usa · U usa o kit médico · T liga e desliga a lanterna\nParceiro de escudo: vai à frente para onde você olha · Q manda ficar ou vir\nCom o escudo: G golpeia · Shift+J larga e pega'

// the lighter is kept because the arsenal's molotov declares it
const released = new Set([...Object.keys(HANDGUNS), SHOTGUN, 'lighter', ...MELEE_FAMILIES.flatMap((family) => family.weapons), ...Object.keys(BARE), 'shove'])
const page = /** @type {{ __areaReady?: Promise<unknown>; __hordeFalls?: string }} */ (/** @type {unknown} */ (globalThis))

const mark = (/** @type {string} */ what) => console.info(`missao ${what} ${(performance.now() / 1000).toFixed(1)}s`)

export function loadInto(/** @type {TestRoom} */ room) {
  mark('sala')
  const search = new URLSearchParams(globalThis.location?.search ?? '')
  /** @type {Lent} */
  const lent = { guns: null, range: null, strike: null, buttTargets: null }
  const report = loadRange(room, { targets: false, reserve: false, onGuns: (guns) => { lent.guns = guns }, onRange: (range) => { lent.range = range }, strike: (blow) => lent.strike?.(blow) ?? false, inReach: () => lent.buttTargets?.() ?? [], look: PLAYER_LOOK, arsenal: createArsenal({ locale: 'pt-BR', include: (weapon) => released.has(weapon.id) }) })
  const rangeReady = page.__areaReady
  mark('jogador')
  const loaded = loadSite(room, { models: itemDrawing })

  let hordeReady = Promise.resolve()
  room.loadModule({
    id: 'zombie_hall',
    name: 'Zumbis',
    group: 'zombie_hall',
    items: () => [],
    attach(host) {
      const bench = createBench(room, host, loaded, lent, { looks: Number(search.get('visuais')) || DEFAULT_LOOKS, isImmortal: search.get('imortal') === '1' })
      hordeReady = bench.ready
      return bench.dispose
    },
  })
  page.__areaReady = Promise.all([rangeReady, hordeReady])
  return report
}

/** The place is lit by its lamps and the player's flashlight: the room's own sky is left as moonlight. */
function dimDaylight(/** @type {import('three').Scene} */ scene) {
  scene.traverse((object) => {
    const light = /** @type {import('three').Light & { isDirectionalLight?: boolean, isHemisphereLight?: boolean, isAmbientLight?: boolean }} */ (object)
    if (!light.isDirectionalLight && !light.isHemisphereLight && !light.isAmbientLight) return
    light.intensity *= light.isDirectionalLight ? MOON_SHARE : NIGHT_SHARE
    light.color.lerp(light.color.clone().setHex(MOON_COLOR), 0.6)
  })
}

/**
 * @param {TestRoom} room
 * @param {ModuleHost} host
 * @param {ReturnType<typeof loadSite>} loaded
 * @param {Lent} lent
 * @param {{ looks: number, isImmortal: boolean }} options
 */
function createBench(room, host, loaded, lent, { looks, isImmortal }) {
  const THREE = /** @type {typeof import('three')} */ (host.THREE)
  const horizon = horizonOf(THREE)
  const group = new THREE.Group()
  room.scene.add(group)
  dimDaylight(room.scene)
  const site = createSite({ THREE, room, host, group, loaded })
  mark('lugar')
  const gore = createGore(room, host)
  // what the build solved ahead (horde-falls.mjs) is not solved again here
  const solve = sharedSolve(createOffFrame(() => host.workers, 'mission horde').solve, page.__hordeFalls ? readRangeFalls(page.__hordeFalls) : undefined)

  const player = { health: PLAYER_HEALTH, flinchIn: 0, isImmortal }
  const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  /** @type {Crowd} */
  let crowd
  /** @type {RoomHorde} */
  let horde
  /** @type {import('@adatechnology/game-crowd').NavGrid} */
  let grid
  /** @type {ReturnType<ReturnType<typeof createSite>['bind']>} */
  let walls
  /** Behind the shield, held up toward (x, z). */
  const isCovered = (/** @type {number} */ x, /** @type {number} */ z) => {
    if (!(/** @type {Range} */ (lent.range)).isGuarding) return false
    const [dx, dz] = [x - state.x, z - state.z]
    const yaw = room.viewControl.yaw
    return -dx * Math.sin(yaw) - dz * Math.cos(yaw) > Math.hypot(dx, dz) * SHIELD_COVERS
  }
  const onShield = (/** @type {number} */ by) => {
    ;/** @type {Guns} */ (lent.guns).hear?.('shield_clash')
    crowd.asPlayerCrowd().stun(by, 0.7, 0, 0)
  }
  /** @param {number} amount @param {number} [by] */
  const hurt = (amount, by) => {
    if (!state.alive) return
    if (by !== undefined && isCovered(crowd.store.x[by], crowd.store.z[by])) return onShield(by)
    if (!player.isImmortal) player.health = Math.max(0, player.health - amount)
    state.alive = player.health > 0
    if (!state.alive) bite.end()
    if (by === undefined || !crowd || bite.isHolding || player.flinchIn > 0) return
    player.flinchIn = SECONDS_BETWEEN_FLINCHES
    gore.player('hurt')
    strike(awayFrom(by), 0.15)
  }
  const awayFrom = (/** @type {number} */ by) => {
    const way = [state.x - crowd.store.x[by], 0, state.z - crowd.store.z[by]]
    const length = Math.hypot(way[0], way[2]) || 1
    return /** @type {[number, number, number]} */ ([way[0] / length, 0, way[2] / length])
  }
  const strike = (/** @type {[number, number, number]} */ direction, /** @type {number} */ strength) => room.strikePlayer({ direction, strength, place: 'chest' })
  const bumps = createBumps({
    room,
    crowdOf: () => crowd,
    state,
    onBump: (point, speed) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 12 * speed * speed }),
    onFall: () => bite.end(),
  })
  const scatter = createScatter({ room, crowdOf: () => crowd, state, canStart: () => isPlaying && !bite.isHolding && !bumps.isDown, onShove: () => gore.player('grab'), onHit: (point) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 160 }) })
  const bite = createBite({
    room,
    host,
    crowdOf: () => crowd,
    onShove: () => gore.player('grab'),
    onFree: (hold) => scatter.push(hold.x, hold.z),
    onEnd: () => { state.grabbedBy = -1 },
    hordeOf: () => horde,
    onBite: ({ by, away, at }) => {
      horde.feed(by)
      gore.bitten(at(), away)
      gore.suffers(at(), false)
    },
    onTorn: ({ away, at, site }) => {
      gore.torn(at, /** @type {[number, number, number]} */ (away.map((value) => -value)), site === 'neck')
      gore.suffers(at(), true)
      strike(away, 0.6)
      hurt(BITE_DAMAGE)
    },
    onLegBlow: (by, what) => fight.strikeHolder(by, { ...BARE.kick, sound: 'kick' }, what),
    onPack: {
      onVoice: (id, moment) => { const row = rowOf(id); if (row >= 0) gore.heard(moment, [crowd.store.x[row], 1.5, crowd.store.z[row]]) },
      onBite: ({ id, at, away }) => {
        horde.feed(rowOf(id))
        gore.bitten(at(), /** @type {[number, number, number]} */ (away))
      },
      onTorn: ({ at, away }) => {
        gore.torn(at, /** @type {[number, number, number]} */ (away.map((value) => -value)), false)
        gore.suffers(at(), true)
        hurt(BITE_DAMAGE)
      },
      // whoever cannot die here is let go of
      onDeath: () => {
        hurt(player.health)
        if (state.alive) bite.end()
      },
    },
  })
  const rowOf = (/** @type {number} */ identity) => crowd.store.identity.subarray(0, crowd.store.n).indexOf(identity)
  const target = {
    state,
    grab(/** @type {number} */ by) {
      // on the floor or just up: it only paws at the player
      if (isCovered(crowd.store.x[by], crowd.store.z[by])) return onShield(by)
      if (bumps.isSafe) return void crowd.asPlayerCrowd().chase(by, PLAYER_DEFAULTS.numbers.grabAttackCooldown)
      state.grabbedBy = by
      gore.player('grab')
      bite.begin(by)
    },
    hurt,
    knock: () => void bumps.pressed(),
    release: () => bite.end(),
  }

  const fight = createFight({ THREE, room, host, state, gore, crowdOf: () => crowd, hordeOf: () => horde })
  lent.buttTargets = fight.buttTargets
  // nothing comes in until the player presses the button
  let isPlaying = false
  const curtain = document.createElement('div')
  curtain.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;flex-direction:column;gap:14px;align-items:center;justify-content:center;background:#0009;color:#fff;font:16px system-ui'
  const headline = document.createElement('p')
  headline.style.cssText = 'white-space:pre-line;text-align:center;max-width:720px;line-height:1.5'
  const begin = document.createElement('button')
  begin.style.cssText = 'font:600 22px system-ui;padding:14px 40px;border-radius:10px;border:0;background:#c98a2b;color:#111;cursor:pointer'
  const other = /** @type {HTMLButtonElement} */ (begin.cloneNode())
  const choices = document.createElement('div')
  choices.style.cssText = 'display:flex;gap:18px'
  choices.append(begin, other)
  other.style.display = 'none'
  curtain.append(headline, choices)
  document.body.appendChild(curtain)
  const prepare = async (/** @type {string} */ message) => {
    headline.textContent = 'Preparando a missão…'
    begin.style.display = 'none'
    curtain.style.background = '#0b0a09'
    curtain.style.display = 'flex'
    await rehearse()
    mark('ensaio')
    offer(message, 'Atirador: calibre 12', 'Escudeiro: escudo e pistola')
  }
  const offer = (/** @type {string} */ message, /** @type {string} */ action, second = '') => {
    other.textContent = second
    other.style.display = second ? '' : 'none'
    begin.style.display = ''
    curtain.style.background = '#0009'
    headline.textContent = message
    begin.textContent = action
    curtain.style.display = 'flex'
  }
  /** @type {keyof typeof ROLES | null} */
  let role = null
  /** Dresses the pair for the role: the player's hands by the room's own ways, the partner's by `createPartner`. */
  const takeRole = (/** @type {keyof typeof ROLES} */ next) => {
    role = next
    const kit = ROLES[next]
    room.setTool(kit.player)
    ;/** @type {Range} */ (lent.range).carryShield(next === 'shield')
    ;/** @type {NonNullable<typeof partner>} */ (partner).equip(kit.partnerRole, kit.partner)
  }
  const play = () => {
    if (!state.alive) {
      // the bodies are the same ones: only their places are made again
      clearDead()
      Object.assign(state, { alive: true, grabbedBy: -1 })
      Object.assign(player, { health: PLAYER_HEALTH, flinchIn: 0 })
      mission.resume()
    } else if (isOver) {
      isOver = false
      clearDead()
      player.health = PLAYER_HEALTH
      mission.toStart()
      mission.start()
    } else mission.start()
    curtain.style.display = 'none'
    isPlaying = true
    room.webgl?.domElement.requestPointerLock?.()
  }
  begin.addEventListener('click', () => {
    if (other.style.display !== 'none') takeRole('gun')
    play()
  })
  other.addEventListener('click', () => {
    takeRole('shield')
    play()
  })
  const start = () => {
    if (horde) {
      horde.dispose()
      group.remove(horde.root)
    }
    Object.assign(player, { health: PLAYER_HEALTH, flinchIn: 0 })
    bite.end()
    bumps.clear()
    gore.clear()
    Object.assign(state, { alive: true, grabbedBy: -1 })
    walls?.dispose()
    grid = createNavGrid({ size: GRID_SIZE })
    site.fill(grid)
    crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: CAPACITY, grid, target, numbers: { targetBody: PLAYER_BODY }, physics: { ...CROWD_PHYSICS_DEFAULTS, balance: { .../** @type {import('@adatechnology/game-crowd').CrowdBalanceOptions} */ (CROWD_PHYSICS_DEFAULTS.balance), shoveFlinch: 1 }, playerPressure: { enabled: true, crushDamagePerSecond: 0 }, worker: 'off' } })
    crowd.setHunt((i) => partner?.huntStep(i) ?? false)
    crowd.on('effect', (event) => fight.effect(event))
    walls = site.bind(crowd)
    crowd.on('kill', (event) => {
      fight.died(event)
      mission.killed()
    })
    crowd.on('sound', (event) => { if (event.sound === 'groan') gore.heard('idle', event.position) })
    const bodies = new THREE.Group()
    group.add(bodies)
    horde = /** @type {RoomHorde} */ (createMannequinHorde({ THREE, scene: bodies, crowd, solve, onPart: (agent, torn) => fight.part(agent, torn), looks: [...drawUndeadLooks(LOOKS_SEED).slice(0, looks), ...drawUndeadOutfits(LOOKS_SEED)].map((look) => ({ ...look, coverJoints: 'all' })) }))
    horde.root = bodies
    return horde.warm()
  }

  // Every look, the marks and the blood are drawn once behind the curtain: the GPU makes their programs and takes their buffers then, not when a body first walks in.
  /** @type {{ frames: number, calm: number, seconds: number, point: import('@adatechnology/game-contracts').Vec3, way: import('@adatechnology/game-contracts').Vec3, resolve: () => void } | null} */
  let rehearsal = null
  const rehearse = () => new Promise((/** @type {(value?: void) => void} */ resolve) => {
    const aim = new THREE.Vector3()
    room.camera.getWorldDirection(aim)
    const flat = Math.hypot(aim.x, aim.z) || 1
    const [ax, az] = [aim.x / flat, aim.z / flat]
    for (let i = 0; i < looks; i++) {
      const [ahead, aside] = [3 + (i % 3), ((i % 5) - 2) * 0.7]
      const agent = crowd.spawn(state.x + ax * ahead - az * aside, state.z + az * ahead + ax * aside, 0)
      if (agent >= 0) crowd.store.state[agent] = STATE.DORMANT
    }
    rehearsal = { frames: 0, calm: 0, seconds: 0, point: [state.x + ax * 2, 1.2, state.z + az * 2], way: [ax, 0, az], resolve }
  })
  const stepRehearsal = (/** @type {number} */ delta) => {
    const now = /** @type {NonNullable<typeof rehearsal>} */ (rehearsal)
    now.frames++
    now.seconds += delta
    now.calm = delta < CALM_FRAME ? now.calm + 1 : 0
    if (now.frames === 3) {
      horde.wound(0, { origin: room.camera.position.toArray(), direction: new THREE.Vector3(crowd.store.x[0], 1.2, crowd.store.z[0]).sub(room.camera.position).normalize().toArray(), radius: 0.02 })
      gore.rehearse(now.point, now.way)
    }
    if (now.frames < REHEARSAL_FRAMES || (now.calm < 6 && now.seconds < REHEARSAL_SECONDS)) return
    for (let i = crowd.store.n - 1; i >= 0; i--) crowd.remove(i)
    rehearsal = null
    now.resolve()
  }

  const clearDead = () => {
    for (let i = crowd.store.n - 1; i >= 0; i--) crowd.remove(i)
    bite.end()
    bumps.clear()
    gore.clear()
  }
  let isOver = false
  /** @type {ReturnType<typeof createPartner> | null} */
  let partner = null
  // the player's shield thrown forward: who is before it goes down
  lent.strike = ({ from }) => {
    const { store } = crowd
    let isMet = false
    for (let i = 0; i < store.n; i++) {
      const [dx, dz] = [store.x[i] - state.x, store.z[i] - state.z]
      const metres = Math.hypot(dx, dz) || 1
      if (metres > SHIELD_REACH || !isCovered(store.x[i], store.z[i])) continue
      isMet = true
      crowd.knockDown(i, { x: (dx / metres) * SHIELD_SHOVE, z: (dz / metres) * SHIELD_SHOVE })
    }
    if (isMet) host.bodySounds?.hit('shove', 'body', from.toArray(), { energyJ: 160 })
    return isMet
  }
  const mission = createMission({
    THREE, room, host, group, site, state, player,
    crowdOf: () => crowd,
    gridOf: () => grid,
    onStand: (x, z, dx, dz) => {
      const length = Math.hypot(dx, dz) || 1
      const [ux, uz] = [dx / length, dz / length]
      partner?.standAt(x - uz * 1.1, z + ux * 1.1, Math.atan2(ux, uz))
    },
    partnerLine: () => (partner ? `Nunes: ${partner.target.down ? 'caído' : partner.role === 'shield' ? partner.isPosted ? 'segurando a posição (Q chama)' : 'no escudo, à sua frente (Q: fica aqui)' : partner.isLoading ? 'recarregando, cubra a frente!' : `calibre 12, ${partner.loaded} no tubo`}` : ''),
    isBusy: () => bite.isHolding || bumps.isDown || !state.alive,
    onEnd: ({ seconds, kills }) => {
      isPlaying = false
      isOver = true
      document.exitPointerLock?.()
      offer(`Você saiu vivo em ${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s. Zumbis derrubados: ${kills}.`, 'Jogar de novo')
    },
  })
  partner = createPartner({
    THREE, room, host, group, solve, state,
    guns: /** @type {Parameters<typeof createPartner>[0]['guns']} */ (lent.guns),
    shields: createBodyShields(/** @type {NonNullable<ModuleHost['addObject']>} */ (host.addObject).bind(host)),
    look: PARTNER_LOOK,
    crowdOf: () => crowd,
    gridOf: () => grid,
    isSeen: mission.isSeen,
    onRound: ({ origin, direction, energy, caliber, mass }) => room.world.shoot(origin, direction, energy, caliber.diameter, 'partner', { mass }),
    onShoved: (point) => host.bodySounds?.hit('shove', 'body', point, { energyJ: 120 }),
  })
  mission.toStart()

  let lastFrameAt = performance.now()
  const handleCommand = (/** @type {KeyboardEvent} */ event) => {
    if (event.code !== 'KeyQ' || event.repeat || !isPlaying || !partner.command()) return
    event.stopImmediatePropagation()
    host.gesture?.({ gesture: 'press', at: () => [state.x - Math.sin(room.viewControl.yaw) * 0.6, 1.4, state.z - Math.cos(room.viewControl.yaw) * 0.6], onAct() {} })
  }
  window.addEventListener('keydown', handleCommand, true)
  const stopFrame = host.onFrame((delta) => {
    const [x, , z] = room.playerPosition
    Object.assign(state, { x, y: 0, z, floor: 0 })
    player.flinchIn -= delta
    bite.update(delta)
    gore.update(delta)
    gore.speak(delta, crowd.store, state)
    if (isPlaying && !state.alive) {
      isPlaying = false
      mission.pause()
      document.exitPointerLock?.()
      offer('Você morreu. A missão volta ao último objetivo.', 'Continuar')
    }
    mission.update(delta)
    fight.update(delta)
    if (rehearsal) stepRehearsal(Math.max(delta, (performance.now() - lastFrameAt) / 1000))
    else {
      walls.sync()
      crowd.update(delta)
    }
    lastFrameAt = performance.now()
    partner.update(delta, isPlaying && !rehearsal)
    bumps.update(delta)
    scatter.update(delta)
    horde.update(delta, { ...horizon(room.camera), target: state })
    crowd.updateCorpses(delta, () => true)
  })

  const ready = start()
  void ready.then(() => mark('zumbis'))
  void ready.then(() => prepare(BRIEFING))
  ;/** @type {{ zombieRoom?: Record<string, unknown> }} */ (globalThis).zombieRoom = { bite, bumps, get crowd() { return crowd }, get horde() { return horde }, get partner() { return partner }, get role() { return role }, range: lent.range, mission, player, site, state }
  return {
    ready,
    dispose() {
      fight.dispose()
      stopFrame()
      window.removeEventListener('keydown', handleCommand, true)
      mission.dispose()
      partner.dispose()
      walls?.dispose()
      site.dispose()
      bite.dispose()
      scatter.dispose()
      gore.dispose()
      horde.dispose()
      room.scene.remove(group)
      curtain.remove()
    },
  }
}

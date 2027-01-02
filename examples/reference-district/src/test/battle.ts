import { createHeldRig, createOffFrame, createSurvivorBodies } from '@adatechnology/game-characters-three'
import type { SurvivorBodies } from '@adatechnology/game-characters-three'
import { SustainedFires } from '@adatechnology/game-contracts'
import { createTracers } from '@adatechnology/game-render-three'
import type { EffectRequest, Shot, Vec3 } from '@adatechnology/game-contracts'
import { createSurvivors, shootThrough } from '@adatechnology/game-crowd'
import type { CrowdTarget, Survivor, Survivors } from '@adatechnology/game-crowd'
import { createArsenal } from '@adatechnology/game-weapons'
import type { WeaponState } from '@adatechnology/game-weapons'
import { createFirearmInHand, createWeaponAudio, createWorldEffects } from '@adatechnology/game-weapons-three'
import type { FirearmInHand } from '@adatechnology/game-weapons-three'
import { createFlightPath, flyAlong } from '@adatechnology/game-vehicles-driving'
import { createAircraftFlight } from '@adatechnology/game-vehicles-three'
import type { AircraftFlight } from '@adatechnology/game-vehicles-three'

import type { CameraChoice, District } from '../game/options'
import type { BattleCamera, BattleEvent, BattlePlan } from './battle-plan'
import { BATTLE_PLAN } from './battle-plan'
import { createExplosives } from './explosives'
import { yawToward } from './scenario'

/** What the page and the measure read of the running battle. */
export type BattleRun = {
  /** Seconds of simulation since the start. */
  readonly time: number
  readonly done: boolean
  /** The phase the battle is in. */
  readonly phase: string
  /** The camera's shot now (`shoulder`, `first`, `wide`, `follow`). */
  readonly shot: string
  /** What happened so far: the horde's dead, rounds fired, hits on bodies, survivors standing, the aircraft in the air, cars burning. */
  info(): BattleInfo
  dispose(): void
}

export type BattleInfo = {
  readonly kills: number
  readonly rounds: number
  readonly hits: number
  readonly survivors: number
  readonly survivorStates: readonly string[]
  readonly aircraft: ReadonlyArray<{ readonly id: string; readonly active: boolean; readonly x: number; readonly y: number; readonly z: number; readonly rotors: number }>
  readonly burning: number
  readonly zombies: number
  readonly revives: number
}

const PLAYER_ID = 'jogador'
const EYE_HEIGHT = 1.55
/** The scripted player (`roteiro=1`) does not die: the horde's reach and blows land on its entry (never on the rig's `game-player`, whose hold and death prompts are the game's). */
const PLAYER_HP = 1e9
/** Metres beside the box a survivor stops to take rounds, and how near it takes them. */
const SUPPLY_SIDE = 0.9
const SUPPLY_REACH = 1.4
/** Seconds a survivor sent to the box stands still before it takes its rounds where it is (it can get no nearer). */
const SUPPLY_STUCK = 0.6
/** Metres a second under which a survivor on its way counts as standing still (pressed against a car, a wall). */
const SUPPLY_CREEP = 0.2
const LAUNCH_SPEED = 115
const LAUNCH_HEIGHT = 1.5
const FIRE_HEIGHT = 0.9
const FIRE_SIZE = 2.4
/** How far ahead of the eye the wide shots ease to their place, per second (the cut is a cut; the follow shot eases). */
const FOLLOW_RATE = 4
const ARRIVED = 0.6
const BLOOD_EFFECT = 'impact_flesh'
const BLOOD_AGE = 'recent'

/** The blood of a round in a body: out of where it went in, the way it goes (a surface's effect faces its normal: here, back at the gun). */
export const bloodOf = (hit: { readonly point: Vec3 }, shot: { readonly direction: Vec3 }): EffectRequest => ({
  effect: BLOOD_EFFECT,
  point: hit.point,
  normal: [-shot.direction[0], -shot.direction[1], -shot.direction[2]],
  param: BLOOD_AGE,
})
/** Metres a tracer runs when its round meets nothing. */
const TRACER_REACH = 120

/** The keys of the playable battle: R reloads the player's gun (the trigger is the left button, with the mouse taken by a click). */
const RELOAD_KEY = 'KeyR'
/** Metres from the ammunition box within which the player's gun is filled from it. */
const BOX_REACH = 2.5
/** Metres behind the player's spot (down the street, away from the horde) the box stands. */
const BOX_BEHIND = 3
/** Radians the scripted view looks up at most. */
const VIEW_UP = 0.12

export type BattleOptions = {
  /**
   * `true` (`?cena=batalha&roteiro=1`, the prints and the stress measure): the player is the script's (it aims and fires by itself, runs to the second line, cannot die) and the camera
   * cuts by the plan. `false` (`?cena=batalha`): the player plays: the game's controls and camera, the left button fires the player's gun, R reloads, the box at the line refills it; the horde
   * hurts the player's `game-player`, which comes back at the barricade when it dies. The survivors, the waves, the blasts and the aircraft run on the same timeline in both.
   */
  readonly scripted?: boolean
}

type Gunner = { readonly survivor: Survivor<Shot>; readonly weapon: string; readonly firearm: FirearmInHand | null }

/**
 * Runs the battle on the district's live loop (`BATTLE_PLAN`): the survivors (`createSurvivors` of `game-crowd`) and the player (a survivor too, its body the rig's: the view turns to
 * what it aims at) fire their guns of `game-weapons` down the same path (`shootThrough`: the bodies of the horde, then the walls), the grenades and the rockets go off through the SDK
 * (`createExplosives`), the aircraft fly (`createAircraftFlight` over `flyAlong`), the cars a blast reached burn (`SustainedFires`), and the camera cuts between the player's views and wide
 * shots. Every step of it is in the fixed step (`fixedSimulate`); the drawing in `lateSimulate`.
 */
export function startBattle(district: District, plan: BattlePlan = BATTLE_PLAN, options: BattleOptions = {}): BattleRun {
  const scripted = options.scripted ?? true
  const { world, player: rig, horde, THREE } = district
  const camera = world.view.camera
  const scene = world.view.scene
  const arsenal = createArsenal({ seed: plan.seed, locale: 'pt-BR' })
  const groundAt = (x: number, z: number): number => world.ground.at(x, z)
  const handOf = (): Vec3 => [rig.player.state.x, rig.player.state.y + EYE_HEIGHT, rig.player.state.z]
  const pointOf = (to: readonly [number, number], height: number): Vec3 => [to[0], groundAt(to[0], to[1]) + height, to[1]]
  const fires = new SustainedFires(() => world.effects)
  const burning = new Set<string>()
  const cars = plan.props.filter((prop) => prop.kind === 'vehicle')
  const explosives = createExplosives({
    district,
    arsenal,
    handOf,
    pointOf,
    onBlast(detonation) {
      for (const car of cars) if (Math.hypot(car.at[0] - detonation.point[0], car.at[1] - detonation.point[2]) <= plan.burnRadius) burning.add(car.id)
    },
  })
  const worldEffects = createWorldEffects({ arsenal })
  const audio = world.sound.audio ? createWeaponAudio(0.6, { engine: world.sound.audio }) : null
  const gun = (weapon: string): WeaponState => arsenal.create(weapon, { reserve: plan.reserve })
  const categoryOf = (weapon: string): string => arsenal.weapons.get(weapon)?.category ?? 'rifle'
  let rounds = 0
  let hits = 0
  let revives = 0

  // the player is a survivor of the fight too: its gun fires down the same path, its body is the rig's
  const members = [
    { id: PLAYER_ID, x: rig.player.state.x, z: rig.player.state.z, yaw: rig.view.yaw + Math.PI, gun: gun(plan.playerWeapon), auto: true, hp: PLAYER_HP, manual: !scripted },
    ...plan.survivors.map((spec) => ({ id: spec.id, x: spec.at[0], z: spec.at[1], yaw: Math.PI / 2, gun: gun(spec.weapon), auto: spec.auto, hp: plan.survivorHp })),
  ]
  const weaponOf = new Map<string, string>([[PLAYER_ID, plan.playerWeapon], ...plan.survivors.map((spec) => [spec.id, spec.weapon] as const)])
  const firearms = new Map<string, FirearmInHand>()
  /** The muzzle energy of each gunner's last round, for its gunshot. */
  const energyOf = new Map<string, number>()
  // the tracers: a streak from the drawn muzzle to where the round stopped (a body, the world, or its reach)
  const tracers = createTracers(THREE, scene)
  const tracerFrom = new THREE.Vector3()
  /** Rounds the player fired since its gun was last drawn (the kick of its body). */
  let playerFired = 0
  const bodyVolumes = (i: number) => horde.crowd.pack.types[horde.crowd.store.type[i]!]!.traits?.limbCombat ? horde.renderer.bodyVolumes(i) : undefined
  const shoot = (survivor: Survivor<Shot>, shot: Shot): void => {
    rounds++
    energyOf.set(survivor.id, shot.energy)
    if (survivor.id === PLAYER_ID) playerFired++
    const hit = shootThrough(horde.crowd, world.destruction.world, shot, { groundAt, bodyVolumes, source: 'player' })
    if (hit) {
      hits++
      world.effects.play(bloodOf(hit, shot))
    }
    const wall = hit ? null : world.destruction.world.raycast(shot.origin, shot.direction, TRACER_REACH)
    const reach = hit ? hit.distance : wall ? wall.distance : TRACER_REACH
    const firearm = firearms.get(survivor.id)
    const from: Vec3 = firearm ? firearm.model.localToWorld(tracerFrom.set(firearm.muzzle.x, firearm.muzzle.y, firearm.muzzle.z)).toArray() : shot.origin
    tracers.draw(from, [shot.origin[0] + shot.direction[0] * reach, shot.origin[1] + shot.direction[1] * reach, shot.origin[2] + shot.direction[2] * reach], false)
  }
  const survivors: Survivors<Shot> = createSurvivors(horde.crowd, {
    members,
    shoot,
    groundAt,
    numbers: { range: plan.range, stalledMargin: plan.stalledMargin },
    lineOfSight(from, to) {
      const dx = to[0] - from[0]
      const dy = to[1] - from[1]
      const dz = to[2] - from[2]
      const length = Math.hypot(dx, dy, dz)
      return length < 1e-6 || world.destruction.world.raycast(from, [dx / length, dy / length, dz / length], length * 0.95) === null
    },
  })
  const playerEntry = survivors.list[0] as Survivor<Shot>
  const others = survivors.list.slice(1)
  // the horde's target is the scripted player: where the rig's body stands, its blows on the battle's entry (a hold is a bite's worth of `game-player`: no prompt to break free, nobody to press it)
  // its state is its own: where it stands is the rig's, what the horde writes on it (a burn, a hold) never reaches the rig's `game-player`
  const rigState = rig.player.state
  const scriptedPlayer: CrowdTarget = {
    state: {
      get x() {
        return rigState.x
      },
      get z() {
        return rigState.z
      },
      get y() {
        return rigState.y
      },
      get floor() {
        return rigState.floor
      },
      get yaw() {
        return rigState.yaw
      },
      get crouch() {
        return rigState.crouch
      },
      alive: true,
      turned: false,
      bleeding: 0,
      scentTimer: 0,
      screamBoost: 0,
      grabbedBy: -1,
      blind: 0,
      burnTimer: 0,
    },
    grab: () => void (playerEntry.hp -= rig.player.numbers.biteDamage),
    hurt: (amount) => void (playerEntry.hp -= amount),
    knock: () => undefined,
    release: () => undefined,
  }
  // the playable player is the rig's own `game-player`: the horde holds and hurts it as in the game
  if (scripted) horde.crowd.target = scriptedPlayer
  // a survivor out of rounds runs to the ammunition box, takes `resupply` rounds and runs back to its post
  const gunOf = new Map(members.map((member) => [member.id, member.gun] as const))
  const posts = new Map<string, readonly [number, number]>(plan.survivors.map((spec) => [spec.id, spec.at] as const))
  /** The survivors sent to the box, and the seconds each has stood still on the way (one that cannot get nearer takes its rounds where it stopped). */
  const fetching = new Map<string, number>()
  // the ammunition box stands behind the line the group holds (`BOX_BEHIND` metres behind the player's spot, the start and then each line it falls back to); the scripted player refills
  // its own gun when it runs dry, the playable one at the box
  const box: [number, number] = [plan.start.x - BOX_BEHIND, plan.start.z]
  const resupply = (dt: number): void => {
    const playerGun = gunOf.get(PLAYER_ID)
    const supplyX = box[0]
    const supplyZ = box[1]
    if (playerGun && playerGun.reserve === 0 && (scripted ? playerGun.ammo === 0 : Math.hypot(playerEntry.x - box[0], playerEntry.z - box[1]) < BOX_REACH)) playerGun.reserve = plan.resupply
    for (const survivor of others) {
      const gunHeld = gunOf.get(survivor.id)
      if (!survivor.alive || !gunHeld) {
        fetching.delete(survivor.id)
        continue
      }
      const still = fetching.get(survivor.id)
      if (still === undefined) {
        if (gunHeld.ammo + gunHeld.reserve > 0) continue
        fetching.set(survivor.id, 0)
        survivors.moveTo(survivor.id, supplyX, supplyZ + (survivor.z > supplyZ ? SUPPLY_SIDE : -SUPPLY_SIDE))
        continue
      }
      fetching.set(survivor.id, survivor.speed > SUPPLY_CREEP ? 0 : still + dt)
      if (Math.hypot(survivor.x - supplyX, survivor.z - supplyZ) > SUPPLY_REACH && (fetching.get(survivor.id) ?? 0) < SUPPLY_STUCK) continue
      gunHeld.reserve = plan.resupply
      fetching.delete(survivor.id)
      const post = posts.get(survivor.id)
      if (post) survivors.moveTo(survivor.id, post[0], post[1])
    }
  }
  const gunners: Gunner[] = survivors.list.map((survivor) => ({ survivor, weapon: weaponOf.get(survivor.id) ?? plan.playerWeapon, firearm: null }))

  // the bodies: the survivors as mannequins with their gun in the hands, the player's own mannequin with its gun
  const offFrame = createOffFrame(() => world.workers.coordinator ?? undefined, 'battle survivors')
  const bodies: SurvivorBodies = createSurvivorBodies({
    THREE,
    scene,
    survivors: others,
    groundAt,
    solve: offFrame.solve,
    looks: plan.survivors.map((spec) => ({ body: { sex: spec.sex } })),
    toolOf(survivor) {
      const firearm = createFirearmInHand({ THREE, weapon: weaponOf.get(survivor.id) ?? plan.playerWeapon })
      firearms.set(survivor.id, firearm)
      return firearm
    },
  })
  const playerFirearm = createFirearmInHand({ THREE, weapon: plan.playerWeapon })
  firearms.set(PLAYER_ID, playerFirearm)
  const playerView = { camera, root: rig.avatar.root }
  const playerHeld = createHeldRig(rig.avatar.skeleton, rig.avatar.mannequin, playerFirearm)
  rig.avatar.setHeld(playerHeld)
  for (const gunner of gunners) (gunner as { firearm: FirearmInHand | null }).firearm = firearms.get(gunner.survivor.id) ?? null

  // the aircraft: full detail (the rotors and the propeller turn), flown along the plan's waypoints, kept for the next pass. Each one is built here, with the
  // scene (a build of the full model takes hundreds of milliseconds, never inside a frame), hidden in the hangar until its first entry
  const pathOf = (event: Extract<BattleEvent, { kind: 'aircraft' }>) =>
    flyAlong(createFlightPath({ kind: event.flight, waypoints: event.waypoints, seed: event.id, ...(event.speed === undefined ? {} : { speed: event.speed }) }))
  const aircraft = new Map<string, AircraftFlight>()
  const hangar = new Map<string, AircraftFlight>()
  for (const event of plan.events) {
    if (event.kind !== 'aircraft' || hangar.has(event.id)) continue
    const { vehicles } = district.props
    const built = vehicles.build(event.ref, { quality: 'high', seed: plan.seed })
    const flight = createAircraftFlight(THREE, vehicles.kit, built, pathOf(event), { onLeave: 'hide' })
    flight.root.visible = false
    scene.add(flight.root)
    hangar.set(event.id, flight)
  }
  const fly = (event: Extract<BattleEvent, { kind: 'aircraft' }>): void => {
    const flight = hangar.get(event.id)
    if (!flight) return
    flight.restart(pathOf(event))
    aircraft.set(event.id, flight)
  }

  // the camera: the player's views, or a shot of its own placed after the rig's (a cut), or one that follows an aircraft
  let cameraShot: BattleCamera = { mode: rig.camera.mode === 'first' ? 'first' : 'shoulder' }
  const look = new THREE.Vector3()
  const lookNow = new THREE.Vector3()
  let isCut = true
  const setCamera = (next: BattleCamera): void => {
    cameraShot = next
    isCut = true
    if (next.mode === 'first' || next.mode === 'shoulder') rig.setMode(next.mode as CameraChoice)
    else rig.setMode('shoulder')
  }

  // the player's run to the second line: the rig walks it (keys held by the script), the view along the way
  let playerGoal: readonly [number, number] | null = null
  const runPlayer = (): void => {
    if (!playerGoal) return
    const { state } = rig.player
    if (Math.hypot(playerGoal[0] - state.x, playerGoal[1] - state.z) < ARRIVED) {
      playerGoal = null
      rig.held.forward = 0
      rig.held.run = false
      return
    }
    rig.view.yaw = yawToward({ x: state.x, z: state.z }, { x: playerGoal[0], z: playerGoal[1] })
    rig.held.forward = 1
    rig.held.run = true
  }

  const run = (event: BattleEvent): void => {
    switch (event.kind) {
      case 'release':
        horde.release(event.zone, event.count)
        return
      case 'grenade':
        explosives.throwFrom({ at: time, kind: 'throw', explosive: 'm67', to: event.target }, 0)
        return
      case 'rpg': {
        const by = survivors.list.find((survivor) => survivor.id === event.by && survivor.alive) ?? playerEntry
        const from: Vec3 = [by.x, groundAt(by.x, by.z) + LAUNCH_HEIGHT, by.z]
        const to = pointOf(event.target, event.height)
        explosives.launch('pg7v', from, to, LAUNCH_SPEED, 0)
        const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1
        world.effects.play({ effect: 'launcher_backblast', point: from, direction: [(from[0] - to[0]) / length, (from[1] - to[1]) / length, (from[2] - to[2]) / length] })
        audio?.launch('rocket', 1, Math.hypot(camera.position.x - from[0], camera.position.z - from[2]))
        return
      }
      case 'fallback':
        if (scripted) playerGoal = event.player
        box[0] = event.player[0] - BOX_BEHIND
        box[1] = event.player[1]
        for (const [id, spot] of Object.entries(event.survivors)) {
          posts.set(id, spot)
          survivors.moveTo(id, spot[0], spot[1])
        }
        return
      case 'aircraft':
        fly(event)
        return
      case 'camera':
        if (scripted) setCamera(event)
        return
    }
  }

  let time = 0
  let isDone = false
  let nextEvent = 0
  const muzzleAt = new THREE.Vector3()
  // the playable player's trigger: the left button while the mouse is taken (the rig's click), R reloads; the round leaves the eye along the view (the crosshair)
  let triggerDown = false
  let triggerWas = false
  const canvas = world.view.domElement
  const onMouseDown = (event: MouseEvent): void => {
    if (event.button === 0 && canvas && document.pointerLockElement === canvas) triggerDown = true
  }
  const onMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) triggerDown = false
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === RELOAD_KEY && !scripted) playerEntry.gun.reload()
  }
  if (!scripted) {
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('keydown', onKeyDown)
  }
  const eye: Vec3 = [0, 0, 0]
  const view: Vec3 = [0, 0, 0]
  const viewDirection = new THREE.Vector3()
  const firePlayer = (dt: number): void => {
    playerEntry.yaw = rig.view.yaw + Math.PI
    playerEntry.pitch = -rig.view.pitch
    if (!rig.player.state.alive || !triggerDown) {
      if (triggerWas) playerEntry.gun.release()
      triggerWas = false
      if (playerEntry.state !== 'reload') playerEntry.state = 'idle'
      return
    }
    camera.getWorldDirection(viewDirection)
    eye[0] = camera.position.x
    eye[1] = camera.position.y
    eye[2] = camera.position.z
    view[0] = viewDirection.x
    view[1] = viewDirection.y
    view[2] = viewDirection.z
    const { shots } = playerEntry.gun.trigger(eye, view, dt, triggerWas)
    triggerWas = true
    for (const shot of shots) shoot(playerEntry, shot)
    playerEntry.fired = shots.length
    if (playerEntry.state !== 'reload') playerEntry.state = shots.length > 0 ? 'fire' : 'aim'
  }
  const stops = [
    // before the horde's step: the script's events, the player's run, the player's place in the fight
    world.frame.add(
      (context) => {
        if (isDone) return
        const dt = context.dt
        time += dt
        while (nextEvent < plan.events.length && (plan.events[nextEvent]?.at ?? Infinity) <= time) run(plan.events[nextEvent++] as BattleEvent)
        if (!rig.player.state.alive && !scripted) {
          // the player who dies comes back at the barricade (the start), its gun full: the fight goes on around it
          rig.backToStart()
          const playerGun = gunOf.get(PLAYER_ID)
          if (playerGun) playerGun.reserve = Math.max(playerGun.reserve, plan.resupply)
          revives++
        } else if (!rig.player.state.alive) {
          // the body that dies is stood up where it fell, looking the way it looked (the fight goes on in the frame)
          const { x, z } = rig.player.state
          const { yaw, pitch } = rig.view
          rig.backToStart()
          rig.player.state.x = x
          rig.player.state.z = z
          rig.snap()
          rig.view.yaw = yaw
          rig.view.pitch = pitch
          revives++
        }
        runPlayer()
        playerEntry.x = rig.player.state.x
        playerEntry.z = rig.player.state.z
        resupply(dt)
        for (const flight of aircraft.values()) flight.step(dt)
        if (time >= plan.seconds) isDone = true
      },
      { phase: 'fixedSimulate', order: 400, id: 'battle.director' },
    ),
    // after the horde's step: the survivors aim and fire at where the horde is now
    world.frame.add(
      (context) => {
        survivors.update(context.dt)
        if (!scripted) firePlayer(context.dt)
        // the scripted player's view turns with its aim, unless it is running to the second line
        if (scripted && !playerGoal) {
          rig.view.yaw = playerEntry.yaw + Math.PI
          // the survivor's pitch is up-positive, the view's down-positive (`game-camera`); the view rises at most `VIEW_UP` over the level when the target climbs the pile (the frame
          // stays on the horde, not the sky)
          rig.view.pitch = Math.max(-VIEW_UP, Math.min(0.35, -playerEntry.pitch))
        }
        // one flash and one gunshot a step for each gun that fired (the rounds of the step in it)
        for (const gunner of gunners) {
          const { survivor, firearm } = gunner
          if (survivor.fired === 0) continue
          const direction: Vec3 = [Math.sin(survivor.yaw) * Math.cos(survivor.pitch), Math.sin(survivor.pitch), Math.cos(survivor.yaw) * Math.cos(survivor.pitch)]
          let origin: Vec3 = [survivor.x, groundAt(survivor.x, survivor.z) + 1.42, survivor.z]
          if (firearm) {
            firearm.model.localToWorld(muzzleAt.set(firearm.muzzle.x, firearm.muzzle.y, firearm.muzzle.z))
            origin = [muzzleAt.x, muzzleAt.y, muzzleAt.z]
          }
          worldEffects.handle({ type: 'shot', weapon: gunner.weapon, shots: survivor.fired, recoil: [0, 0], rounds: survivor.fired, origin, direction }, world.effects)
          audio?.shot(energyOf.get(survivor.id) ?? 0, categoryOf(gunner.weapon), { distance: Math.hypot(camera.position.x - origin[0], camera.position.y - origin[1], camera.position.z - origin[2]), position: origin })
        }
      },
      { phase: 'fixedSimulate', order: 1600, id: 'battle.survivors' },
    ),
    world.frame.add(
      (context) => {
        for (const flight of aircraft.values()) flight.render(context.alpha)
        bodies.update(context.dt)
        tracers.update(context.dt, () => null)
        // the player's gun: its kick and its magazine change, aimed down the sights from the eye in the first person
        playerFirearm.update(context.dt, { fired: playerFired, reloading: playerEntry.state === 'reload' || playerEntry.state === 'clear' })
        playerFired = 0
        playerFirearm.setView((scripted ? cameraShot.mode === 'first' : rig.camera.isFirstPerson()) && playerEntry.alive ? playerView : null)
        fires.begin()
        for (const car of cars) if (burning.has(car.id)) fires.burn({ key: `battle:${car.id}`, kind: 'fire', pos: [car.at[0], groundAt(car.at[0], car.at[1]) + FIRE_HEIGHT, car.at[1]], size: FIRE_SIZE, intensity: 1, ownSmoke: 1.2 })
        fires.settle()
      },
      { phase: 'lateSimulate', order: 99, id: 'battle.draw' },
    ),
    // the camera's own shots, after the rig placed it and before the horde is drawn from it
    world.frame.add(
      (context) => {
        if (cameraShot.mode === 'wide') {
          camera.position.set(cameraShot.eye[0], cameraShot.eye[1], cameraShot.eye[2])
          camera.lookAt(cameraShot.look[0], cameraShot.look[1], cameraShot.look[2])
        } else if (cameraShot.mode === 'follow') {
          const flight = aircraft.get(cameraShot.aircraft)
          camera.position.set(cameraShot.eye[0], cameraShot.eye[1], cameraShot.eye[2])
          if (flight?.active) look.copy(flight.root.position)
          else look.set(90, 10, 0)
          if (isCut) lookNow.copy(look)
          else lookNow.lerp(look, Math.min(1, FOLLOW_RATE * context.dt))
          camera.lookAt(lookNow)
        }
        isCut = false
      },
      { phase: 'lateSimulate', order: 100.5, id: 'battle.camera' },
    ),
  ]

  const phaseOf = (): string => plan.phases.find((phase) => time >= phase.from && time < phase.to)?.id ?? plan.phases[plan.phases.length - 1]?.id ?? ''
  const distanceOf = (agent: number): number => Math.hypot((horde.crowd.store.x[agent] ?? 0) - playerEntry.x, (horde.crowd.store.z[agent] ?? 0) - playerEntry.z)
  const frontOf = (): { readonly metres: number; readonly at: readonly [number, number] } => {
    let nearest = Infinity
    let at: [number, number] = [0, 0]
    for (let agent = 0; agent < horde.crowd.store.n; agent++) {
      const distance = distanceOf(agent)
      if (distance >= nearest) continue
      nearest = distance
      at = [Math.round(horde.crowd.store.x[agent] ?? 0), Math.round(horde.crowd.store.z[agent] ?? 0)]
    }
    return { metres: Math.round(nearest), at }
  }
  const inRangeOf = (): number => {
    let count = 0
    for (let agent = 0; agent < horde.crowd.store.n; agent++) if (distanceOf(agent) < plan.range) count++
    return count
  }
  return {
    get time() {
      return time
    },
    get done() {
      return isDone
    },
    get phase() {
      return phaseOf()
    },
    get shot() {
      return cameraShot.mode
    },
    info: () => ({
      kills: horde.crowd.stats.kills,
      rounds,
      hits,
      survivors: others.filter((survivor) => survivor.alive).length,
      survivorStates: survivors.list.map((survivor) => `${survivor.id}:${survivor.state}:${Math.round(survivor.hp)}:${survivor.gun.ammo}/${survivor.gun.reserve}`),
      aircraft: [...aircraft.entries()].map(([id, flight]) => ({ id, active: flight.active, x: flight.root.position.x, y: flight.root.position.y, z: flight.root.position.z, rotors: flight.rotors })),
      burning: burning.size,
      zombies: horde.crowd.store.n,
      // how far the horde's front is from the player, metres, and how many run within the survivors' range: the fight is in the frame
      front: frontOf(),
      inRange: inRangeOf(),
      revives,
    }),
    dispose() {
      stops.forEach((stop) => stop())
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('keydown', onKeyDown)
      explosives.dispose()
      tracers.dispose()
      fires.clear()
      rig.avatar.setHeld(null)
      playerHeld.dispose()
      bodies.dispose()
      for (const flight of hangar.values()) flight.dispose()
      audio?.dispose()
    },
  }
}

import type * as THREE_NS from 'three'
import { releaseObject3D } from '@adatechnology/game-shapes-three'
import type { BlastOptions, DestructionWorld, HitResult, Vec3 } from '@adatechnology/game-destruction'
import type { DestructionRenderer, PacedBlast } from '@adatechnology/game-destruction-three'
import type { VfxWorld } from '@adatechnology/game-vfx'
import { ExplosiveBody, backblastEffect, blastEffect, createExplosiveBody, sweepGround, tripwireSegment } from '@adatechnology/game-weapons'
import type { Arsenal, Detonation, SurfaceProbe, Use } from '@adatechnology/game-weapons'
import { SMOKE_COLOR_OF_CAUSE, SmokeCause, SustainedFires, stopperedVessel } from '@adatechnology/game-contracts'
import type { EffectPose, HostEvent, HostLiquid, SustainedFireSink, SustainedSource } from '@adatechnology/game-contracts'
import type { BodyId, SeamWorld } from '@adatechnology/game-physics'
import type { AudioEngine, AudioLoopHandle } from '@adatechnology/game-audio'

import { segmentTouchesBox } from './segment-box'
import { dropThrown, readThrown, spawnThrown } from './thrown-body'
import type { ProjectileBody, ProjectileModel, ProjectileQuery } from './types'
import { flyingBodyHit } from './flying-body'

type Vars = Record<string, string | number>
type Fire = { temperature: number; radius: number; seconds: number }

/** Puffs per second a burning smoke canister gives, how long each lives (a multiplier of the smoke kind's life), how fast they leave it and how big they start. */
const SMOKE_PUFFS_PER_SECOND = 36
const SMOKE_PUFF_LIFE = 3.2
const SMOKE_PUFF_SPEED = 1.7
const SMOKE_PUFF_SIZE = 5
const SMOKE_PUFF_ALPHA = 1.5
/** The hiss of the burning canisters: the loop id, its level next to one canister, the metres at which it is half that, and the most it rises with many. */
export const SMOKE_HISS = { loop: 'smoke_grenade_hiss', volume: 0.7, halfAt: 6, max: 1 } as const
/** The emitter of game-vfx that lays a rocket's smoke along its path. */
export const ROCKET_TRAIL = 'smoke_trail'
/** The emitter of game-vfx that makes a burning tracer a bright point riding on its round. */
export const ROUND_TRACER = 'tracer'
/** The motor of a rocket in flight: the loop placed on each round while its sustainer burns, and its level (game-audio falls it off, muffles it and shifts it by Doppler). */
export const ROCKET_MOTOR = { loop: 'rocket_motor_loop', volume: 0.9 } as const
/** The pin pulled from a hand grenade as it is thrown. */
export const GRENADE_PIN_SOUND = 'grenade_pin_pull'

/** A canister that is burning: where it lies, the seconds left and the colour of its smoke. */
type SmokeSource = { readonly point: Vec3; left: number; owed: number; readonly color: number }

/** Radius of the blast a cone gives to each object inside it: the blast is the object's own, not the area around it. */
const CONE_BLAST_RADIUS = 0.5
/** Seconds a dud lies where it fell before the room takes it away. */
export const DUD_LIE_SECONDS = 20
/** Share of its speed a dud keeps, thrown back off what it hit, and the most m/s that is: the fuze did not fire, the body still stops there. */
const DUD_REBOUND = 0.15
const DUD_MAX_REBOUND = 2
/** Metres a dud is put back out of the surface it hit, along the way it came, so it does not start inside it. */
const DUD_BACKOFF = 0.03
/** Metres above the ground a flying round counts as touching it (about its radius). */
const GROUND_CLEARANCE = 0.045

interface Projectile {
  mesh: THREE_NS.Object3D
  pos: THREE_NS.Vector3
  vel: THREE_NS.Vector3
  weapon: string
  /** Metres the fuze needs to arm (0: armed at once): a hit before it is a dud. */
  armDistance?: number
  fuse: number
  burstOnImpact: boolean
  energy: number
  radius: number
  /** Half the width of its body across its flight (the narrowest side of its mesh): it meets what that body meets, not only what its centre line does. */
  halfWidth: number
  fire?: Fire | undefined
  age: number
  /** The explosive that flies or waits (`game-weapons`): when set, it decides the flight and the blast. */
  body?: ExplosiveBody | undefined
  /** The body that flies it in the physics engine (a hand grenade with a collider, when the room steps its pieces with an engine): the engine moves it, the explosive body only counts its fuse. */
  engine?: BodyId
  /** The fire on its lit rag (a molotov in flight), followed on the rag's `wick` mark (or its centre) until it bursts. */
  rag?: SustainedSource
  /** Takes out what its vessel is filled with (a molotov's fuel, `ExplosiveDef.contents`), drawn in it while it flies. */
  dropLiquid?: () => void
  /** Points along its velocity (a rocket). */
  aligned?: boolean
  /** The axis of the mesh that points along its velocity (default +y). */
  axis?: THREE_NS.Vector3
  /** Set down where it was used: waits for its trigger instead of flying. */
  placed?: boolean
  /** The wire of a charge that waits for a body to cross it, and the bodies already touching it when it was set (they are let out first). */
  wire?: { from: Vec3; to: Vec3; letThrough: Set<string> }
  /** What shows where it was set down (marker and wire), taken away with it. */
  attached?: THREE_NS.Object3D[]
  /** A dud: the round hit before it armed, so it no longer flies on its explosive; it falls off what it hit and lies there for these seconds, inert. */
  inert?: number
  /** The roar of its sustainer while it burns (`ROCKET_MOTOR`), riding the round. */
  roar?: AudioLoopHandle | undefined
}

/** What a blast did, summed over everything it reached: the share that got to the most sheltered target (0..1), the pressure multiplier, the fragment hits. */
export type BlastSummary = { readonly shelter: number; readonly confinement: number; readonly fragmentHits: number; readonly targets: number }

export const summarizeBlast = (results: readonly HitResult[]): BlastSummary | undefined => {
  const reports = results.flatMap((r) => (r.blast ? [r.blast] : []))
  if (reports.length === 0) return undefined
  return {
    shelter: Math.min(...reports.map((r) => r.shelter)),
    confinement: reports[0]!.confinement,
    fragmentHits: reports.reduce((n, r) => n + r.fragmentHits, 0),
    targets: reports.length,
  }
}

/** A body that can set off a trip wire: the player, a physics object, or anything a module brings. */
export type CrossingBody = { readonly id: string; readonly box: THREE_NS.Box3 }

/** What the explosives need from the room: the world to blast, the renderer to draw it, the log and the host to tell, and the few room rules (ground, held object, fire). */
export type ExplosivesContext = {
  readonly THREE: typeof THREE_NS
  readonly scene: THREE_NS.Scene
  readonly camera: THREE_NS.Camera
  readonly world: Pick<DestructionWorld, 'raycast' | 'explode'>
  readonly renderer: Pick<DestructionRenderer, 'emit' | 'explode'>
  /** The effects world that draws the blast of an explosive by its id; the renderer keeps the shove on pieces and the sound. */
  readonly effects: Pick<VfxWorld, 'explosion' | 'spawn' | 'play'>
  /** The host's effect sink (`host.effects`), where the lasting fire of a lit rag in flight burns: the same fire it had in the hand. */
  readonly fires?: SustainedFireSink
  /** The host's liquids (`ModuleHost.holdLiquid`): what a thrown vessel is filled with (a molotov's fuel) is drawn in it as it flies. */
  readonly holdLiquid?: (object: unknown, liquid: HostLiquid) => () => void
  readonly arsenal: Pick<Arsenal, 'explosives' | 'rules'>
  /** The roots of the objects a blast can reach (the arena is not one). */
  readonly objects: () => readonly THREE_NS.Object3D[]
  /** The bodies that set off a trip wire when they cross it: their world boxes, now. */
  readonly bodies: () => readonly CrossingBody[]
  readonly toolId: () => string
  readonly toolName: (id?: string) => string
  readonly withoutHeld: <TResult>(run: () => TResult) => TResult
  readonly groundAt: (x: number, z: number) => number
  /** The blast options every explosion starts with (the room's toggles). */
  readonly blast: () => BlastOptions
  /** What the last blast did, once it carried a report (shelter, confinement, fragment hits). */
  readonly blasted: (summary: BlastSummary) => void
  readonly translate: (key: string, vars?: Vars) => string
  readonly format: (value: number, digits?: number) => string
  readonly action: (type: string, text: string, extra?: { data?: Record<string, unknown> }) => void
  readonly emitHost: (event: HostEvent) => void
  readonly startFire: (weapon: string, at: Vec3, fire: Fire, isImpact: boolean) => void
  readonly say: (message: string) => void
  /** A number in [0, 1) for the scatter of the smoke (default `Math.random`). */
  readonly random?: () => number
  /** The host's model for a projectile or a charge; without it, or when it answers nothing, the room draws a primitive. */
  readonly projectileModel?: ((query: ProjectileQuery) => ProjectileModel | null | undefined) | undefined
  /** The physics world a thrown hand grenade with a collider (`ProjectileModel.body`) flies in; without it, or for any other projectile, the room flies it itself. */
  readonly physics?: SeamWorld | undefined
  /** The room's sound engine: a burning canister hisses (`SMOKE_HISS`), a hand grenade's pin clicks when it is thrown. Without it they are silent. */
  readonly audio?: Pick<AudioEngine, 'loop' | 'play'> | null
  /** A charge that goes off in or over water: the host draws what the water does and says whether it went off under it (then there is no fireball and no fire). */
  readonly water?: (detonation: Detonation) => { readonly underwater: boolean } | null
  /** The water surface at (x, z), or null where there is none: whatever crosses it (a thrown charge, a rocket, a 40 mm grenade) goes in with a splash. */
  readonly waterLevelAt?: (x: number, z: number) => number | null
  /** A thrown charge falls into the water at `point` with `velocity`. */
  readonly splash?: (point: Vec3, velocity: Vec3) => void
  /**
   * The pacer that spreads a blast with a casing over frames (spec 018 D2, `TestRoomOptions.blastPacing`): the fireball shows at once, and everything that needs what
   * the blast did (the report, the shove and sound of `renderer.explode`, the log, the host event, the fire) comes when it ends. Without it every blast is one-shot.
   */
  readonly blasts?: { readonly begin: (blast: PacedBlast, onDone: (results: HitResult[]) => void) => void; readonly clear: () => void } | undefined
}

export type Explosives = {
  throwUse: (use: Extract<Use, { kind: 'throw' }>) => void
  placeUse: (use: Extract<Use, { kind: 'place' }>) => void
  backblastUse: (use: Extract<Use, { kind: 'backblast' }>) => void
  /** Sets off the charges set down that wait for the remote detonator; returns how many went off. A trip wire charge goes off by itself, when a body crosses the wire. */
  detonateCharges: () => number
  /** Sets the explosive `explosive` off at `point` at once, as if `weapon` had put it there (the test table's blast); false for an unknown explosive. */
  blastAt: (weapon: string, explosive: string, point: Vec3) => boolean
  update: (dt: number) => void
  /** Seconds the canisters burning now still have, one per canister. */
  smokeLeft: () => readonly number[]
  /** Removes every projectile and charge, and their meshes. */
  clear: () => void
}

const toArray = (vector: THREE_NS.Vector3): Vec3 => [vector.x, vector.y, vector.z]

/** The four points of a flying body's rim across its flight, in its two cross directions. */
const RIM: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** Two unit directions across `direction` (unit), square to it and to each other. */
const acrossOf = (direction: Vec3): [Vec3, Vec3] => {
  const [x, y, z] = direction
  // across the flight and level when the flight is not straight up or down
  const level = Math.hypot(x, z) > 1e-6
  const side: Vec3 = level ? [-z / Math.hypot(x, z), 0, x / Math.hypot(x, z)] : [1, 0, 0]
  const lift: Vec3 = [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]
  return [side, lift]
}

/** The projectiles (grenades, molotovs, rockets) and charges set down: an `ExplosiveBody` of game-weapons flies or waits, the room only draws it and applies the blast. */
export function createExplosives(context: ExplosivesContext): Explosives {
  const { THREE, scene, camera, world, renderer, arsenal, translate, format, action } = context
  const projectiles: Projectile[] = []
  const smokeSources: SmokeSource[] = []
  const random = context.random ?? Math.random
  const meshes: THREE_NS.Object3D[] = []
  const up = new THREE.Vector3(0, 1, 0)
  const sizeBox = new THREE.Box3()
  const size = new THREE.Vector3()
  /** Half the narrowest side of what is drawn for a projectile (a 40 mm grenade: 2 cm; a rocket: half its calibre): the width it flies with. */
  const crossHalfWidth = (mesh: THREE_NS.Object3D): number => {
    mesh.updateMatrixWorld(true)
    sizeBox.setFromObject(mesh).getSize(size)
    const narrowest = Math.min(size.x, size.y, size.z)
    return Number.isFinite(narrowest) ? narrowest / 2 : 0
  }
  let smokeHiss: AudioLoopHandle | null = null

  // one loop for every canister burning: its level is the canisters' sum, each fading with its distance to the camera
  const hissSmoke = (): void => {
    if (!context.audio) return
    if (smokeSources.length === 0) {
      smokeHiss?.stop()
      smokeHiss = null
      return
    }
    const at = camera.position
    let level = 0
    for (const source of smokeSources) {
      const distance = Math.hypot(source.point[0] - at.x, source.point[1] - at.y, source.point[2] - at.z)
      level += SMOKE_HISS.volume / (1 + (distance / SMOKE_HISS.halfAt) ** 2)
    }
    smokeHiss ??= context.audio.loop(SMOKE_HISS.loop)
    smokeHiss.set({ volume: Math.min(SMOKE_HISS.max, level) })
  }

  // each burning rocket carries its own loop, so its pitch follows its own motion (Doppler) and it stops the instant its sustainer burns out
  const roarRockets = (): void => {
    for (const rocket of projectiles) {
      if (!rocket.roar) continue
      if (!rocket.body?.motorBurning) {
        rocket.roar.stop()
        rocket.roar = undefined
      } else rocket.roar.set({ volume: ROCKET_MOTOR.volume, position: rocket.body.position, velocity: rocket.body.velocity })
    }
  }

  // a projectile's mesh is its own (geometry, material, the model the host built for it): freed when it leaves the scene, keeping what the scene still draws
  const drop = (objects: THREE_NS.Object3D[]): void => {
    for (const object of objects) object.removeFromParent()
    releaseObject3D(objects, { keep: scene })
  }

  const rags = new SustainedFires(() => context.fires)
  let ragCount = 0
  const ragAt = new THREE.Vector3()

  const clear = (): void => {
    rags.clear()
    // a blast still spread over frames goes with the room: nothing of it lands on what comes back
    context.blasts?.clear()
    smokeSources.length = 0
    smokeHiss?.stop()
    smokeHiss = null
    for (const projectile of projectiles) projectile.roar?.stop()
    for (const projectile of projectiles) if (projectile.engine !== undefined && context.physics) dropThrown(context.physics, projectile.engine)
    projectiles.length = 0
    drop(meshes)
    meshes.length = 0
  }

  const addMesh = (geometry: THREE_NS.BufferGeometry, color: number, metalness: number, at: Vec3): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness }))
    mesh.castShadow = true
    mesh.position.set(at[0], at[1], at[2])
    scene.add(mesh)
    meshes.push(mesh)
    return mesh
  }

  /** Puts the host's model of a projectile in the scene, or undefined when the host has none. */
  const addModel = (query: ProjectileQuery, at: Vec3): { mesh: THREE_NS.Object3D; axis?: THREE_NS.Vector3; body?: ProjectileBody; vessel?: NonNullable<ProjectileModel['vessel']> } | undefined => {
    const custom = context.projectileModel?.(query)
    if (!custom) return undefined
    custom.model.position.set(at[0], at[1], at[2])
    custom.model.traverse((child) => {
      child.castShadow = true
    })
    scene.add(custom.model)
    meshes.push(custom.model)
    return { mesh: custom.model, ...(custom.axis ? { axis: new THREE.Vector3(custom.axis[0], custom.axis[1], custom.axis[2]).normalize() } : {}), ...(custom.body ? { body: custom.body } : {}), ...(custom.vessel ? { vessel: custom.vessel } : {}) }
  }

  /** The fire of a lit rag thrown (`ExplosiveDef.ignition`): as wide and sooty as it burnt in the hand, on the rag's tip while the bottle flies. */
  const ragOf = (projectile: Pick<Projectile, 'mesh' | 'pos'>, ignition: { readonly flame: number; readonly smoke: number }, key: string): Projectile['rag'] => {
    const pose: { point: [number, number, number] } = { point: [projectile.pos.x, projectile.pos.y, projectile.pos.z] }
    const wick = projectile.mesh.getObjectByName('wick')
    const track = (): EffectPose => {
      const at = wick ? wick.getWorldPosition(ragAt) : projectile.pos
      pose.point[0] = at.x
      pose.point[1] = at.y
      pose.point[2] = at.z
      return pose
    }
    return { key, kind: 'fire', pos: pose.point, size: ignition.flame, intensity: 1, smokeCause: SmokeCause.FIRE, smokeColor: SMOKE_COLOR_OF_CAUSE[SmokeCause.FIRE], ownSmoke: ignition.smoke, track }
  }

  /**
   * Plays a game-vfx emitter on a round for as long as `burns` says (it stops then, or when the round is gone): the sustainer's smoke along its path (`smoke_trail`,
   * `ExplosiveBody.motorBurning`) from the ignition, the tracer's bright point (`tracer`, `ExplosiveBody.tracerBurning`) from the launch.
   */
  const rideOn = (projectile: Projectile, id: string, burns: (body: ExplosiveBody) => boolean, values?: Readonly<Record<string, number>>): void => {
    const at: { point: [number, number, number] } = { point: [0, 0, 0] }
    context.effects.play(id, [projectile.pos.x, projectile.pos.y, projectile.pos.z], {
      ...(values ? { values } : {}),
      track: () => {
        if (!projectile.body || !burns(projectile.body)) return null
        at.point[0] = projectile.pos.x
        at.point[1] = projectile.pos.y
        at.point[2] = projectile.pos.z
        return at
      },
    })
  }

  const remove = (projectile: Projectile): void => {
    projectile.body = undefined
    projectile.dropLiquid?.()
    projectile.roar?.stop()
    for (const extra of projectile.attached ?? []) {
      const extraAt = meshes.indexOf(extra)
      if (extraAt >= 0) meshes.splice(extraAt, 1)
    }
    const meshAt = meshes.indexOf(projectile.mesh)
    if (meshAt >= 0) meshes.splice(meshAt, 1)
    drop([...(projectile.attached ?? []), projectile.mesh])
    if (projectile.engine !== undefined && context.physics) dropThrown(context.physics, projectile.engine)
    const at = projectiles.indexOf(projectile)
    if (at >= 0) projectiles.splice(at, 1)
  }

  const throwUse = (use: Extract<Use, { kind: 'throw' }>): void => {
    const isMolotov = !!use.fire
    const isRocket = use.trigger === 'impact' && (use.armDistance ?? 0) > 0
    const modeled = addModel({ weapon: context.toolId(), ...(use.explosive !== undefined ? { explosive: use.explosive } : {}), kind: isRocket ? 'rocket' : isMolotov ? 'molotov' : 'grenade' }, use.origin)
    const mesh = modeled?.mesh ?? addMesh(isRocket ? new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8) : isMolotov ? new THREE.CylinderGeometry(0.035, 0.04, 0.2, 8) : new THREE.SphereGeometry(0.045, 8, 6), isMolotov ? 0x3b7a3b : isRocket ? 0x6b705c : 0x4b5320, isMolotov ? 0 : 0.4, use.origin)
    const explosiveBody = use.explosive !== undefined ? createExplosiveBody(use, arsenal.explosives, arsenal.rules.explosives) : undefined
    const engine = context.physics && modeled?.body && !isRocket && !isMolotov && explosiveBody?.isTriggeredBy('timer') ? spawnThrown(context.physics, modeled.body, use.origin, use.velocity) : undefined
    projectiles.push({
      mesh,
      ...(modeled?.axis ? { axis: modeled.axis } : {}),
      ...(engine !== undefined ? { engine } : {}),
      pos: new THREE.Vector3(use.origin[0], use.origin[1], use.origin[2]),
      vel: new THREE.Vector3(use.velocity[0], use.velocity[1], use.velocity[2]),
      weapon: context.toolId(),
      armDistance: use.armDistance ?? 0,
      fuse: use.fuse,
      burstOnImpact: isMolotov && use.trigger !== 'timer',
      energy: use.energy,
      radius: use.radius,
      halfWidth: crossHalfWidth(mesh),
      fire: use.fire,
      age: 0,
      ...(use.explosive !== undefined ? { body: explosiveBody, aligned: isRocket } : {}),
    })
    const ignition = explosiveBody?.explosive.ignition
    const thrown = projectiles.at(-1)
    if (ignition && thrown) thrown.rag = ragOf(thrown, ignition, `rag:${++ragCount}`)
    const contents = explosiveBody?.explosive.contents
    if (contents && thrown && modeled?.vessel && context.holdLiquid) thrown.dropLiquid = context.holdLiquid(modeled.vessel.object, { container: stopperedVessel(modeled.vessel.shape, contents) })
    const tracer = explosiveBody?.tracerBurning ? explosiveBody.explosive.flight?.tracer : undefined
    if (tracer) rideOn(projectiles.at(-1)!, ROUND_TRACER, (body) => body.tracerBurning, { life: tracer.burn })
    if (!isRocket && !isMolotov && use.explosive !== undefined) context.audio?.play(GRENADE_PIN_SOUND, { position: use.origin })
    const key = isRocket ? 'act.launch' : isMolotov ? 'act.throw.molotov' : 'act.throw.grenade'
    action(isRocket ? 'launch_projectile' : 'throw_projectile', translate(key, { weapon: context.toolName(), fuse: format(use.fuse, 1), arm: format(use.armDistance ?? 0, 0) }), {
      data: { weapon: context.toolId(), fuse: use.fuse, explosive: use.explosive },
    })
  }

  /** A charge goes where the player aims, on the first surface within reach, else on the floor 2 m ahead. */
  const placementPoint = (use: Extract<Use, { kind: 'place' }>): Vec3 => {
    const hit = context.withoutHeld(() => world.raycast(use.origin, use.direction, 3))
    if (hit) return [hit.point[0] + hit.normal[0] * 0.03, hit.point[1] + hit.normal[1] * 0.03, hit.point[2] + hit.normal[2] * 0.03]
    const x = use.origin[0] + use.direction[0] * 2
    const z = use.origin[2] + use.direction[2] * 2
    return [x, context.groundAt(x, z) + 0.03, z]
  }

  /** The marker that shows where a charge was set down: a stake with a flag, so it can be found (and avoided). */
  const markerAt = (at: Vec3): THREE_NS.Group => {
    const marker = new THREE.Group()
    marker.name = 'charge_marker'
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0x8b6b3d, roughness: 0.8 }))
    stake.position.y = 0.2
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff3300, emissiveIntensity: 0.4 }))
    flag.position.y = 0.46
    marker.add(stake, flag)
    marker.position.set(at[0] + 0.12, at[1] - 0.03, at[2])
    scene.add(marker)
    meshes.push(marker)
    return marker
  }

  const wireLine = (from: Vec3, to: Vec3): THREE_NS.Line => {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)])
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xe8e4c8 }))
    line.name = 'charge_wire'
    scene.add(line)
    meshes.push(line)
    return line
  }

  /** The bodies whose box the wire touches right now. */
  const touching = (wire: NonNullable<Projectile['wire']>): string[] =>
    context
      .bodies()
      .filter((body) => segmentTouchesBox(wire.from, wire.to, toArray(body.box.min), toArray(body.box.max)))
      .map((body) => body.id)

  const placeUse = (use: Extract<Use, { kind: 'place' }>): void => {
    const at = placementPoint(use)
    const placed = { ...use, origin: at }
    const body = createExplosiveBody(placed, arsenal.explosives, arsenal.rules.explosives)
    if (!body) return
    const modeled = addModel({ weapon: context.toolId(), explosive: use.explosive, kind: 'charge' }, at)
    const mesh = modeled?.mesh ?? addMesh(new THREE.BoxGeometry(0.18, 0.06, 0.1), use.explosive === 'claymore' ? 0x556b2f : 0xc2a878, 0.1, at)
    mesh.rotation.y = Math.atan2(use.direction[0], use.direction[2])
    const attached: THREE_NS.Object3D[] = [markerAt(at)]
    const segment = tripwireSegment(placed)
    const projectile: Projectile = { mesh, pos: new THREE.Vector3(at[0], at[1], at[2]), vel: new THREE.Vector3(), weapon: context.toolId(), fuse: 0, burstOnImpact: false, energy: use.energy, radius: use.radius, halfWidth: 0, age: 0, body, placed: true, attached }
    if (segment) {
      const wire = { from: segment.from, to: segment.to, letThrough: new Set<string>() }
      for (const id of touching(wire)) wire.letThrough.add(id)
      attached.push(wireLine(segment.from, segment.to))
      projectile.wire = wire
    }
    projectiles.push(projectile)
    action('place_charge', translate('act.place', { weapon: context.toolName(), triggers: use.triggers.join('/') || '-' }), { data: { weapon: context.toolId(), explosive: use.explosive, triggers: [...use.triggers], point: at, ...(segment ? { wire: segment } : {}) } })
  }

  /** The blast behind a launcher: a puff of dust in the cone and what lies inside it, counted. */
  const backblastUse = (use: Extract<Use, { kind: 'backblast' }>): void => {
    renderer.emit('smoke', use.origin, use.direction, 14, use.radius)
    let reached = 0
    for (const object of context.objects()) if (backblastEffect(use, toArray(object.position)) > 0) reached++
    const onPlayer = backblastEffect(use, toArray(camera.position))
    action('backblast', translate('act.backblast', { weapon: context.toolName(), radius: format(use.radius, 0), n: reached, player: format(onPlayer, 2) }), {
      data: { weapon: context.toolId(), radius: use.radius, halfAngleDeg: use.halfAngleDeg, objects: reached, onPlayer },
    })
  }

  /**
   * The first thing a body `halfWidth` wide meets moving `length` along `direction` from `from`: its centre line and the four lines along its rim across the flight, so a round
   * as wide as a 40 mm grenade does not go through a gap narrower than itself as its centre line alone would; a body of no width is its centre line. The point is where the
   * body's centre is when it touches.
   */
  const meetAlong = (from: Vec3, direction: Vec3, length: number, halfWidth: number) =>
    context.withoutHeld(() => {
      // a flying body strikes the core behind a pole's lost cover and the bars across its cut, where a ray of sight goes on through the gap
      let best = flyingBodyHit(world, from, direction, length)
      if (halfWidth <= 0) return best
      const [side, lift] = acrossOf(direction)
      for (const [a, b] of RIM) {
        const origin: Vec3 = [from[0] + (side[0] * a + lift[0] * b) * halfWidth, from[1] + (side[1] * a + lift[1] * b) * halfWidth, from[2] + (side[2] * a + lift[2] * b) * halfWidth]
        const hit = flyingBodyHit(world, origin, direction, length)
        // the rim touched first: the body is where its centre is then, not on the rim
        if (hit && (!best || hit.distance < best.distance)) best = { ...hit, point: [from[0] + direction[0] * hit.distance, from[1] + direction[1] * hit.distance, from[2] + direction[2] * hit.distance] }
      }
      return best
    })

  /** What a flying body `halfWidth` wide meets on its step (`SurfaceProbe`): the world's surfaces by its swept box, and the ground. */
  const surfaceProbeOf = (halfWidth: number): SurfaceProbe => (from, to) => {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const dz = to[2] - from[2]
    const length = Math.hypot(dx, dy, dz)
    if (length < 1e-6) return null
    const direction: Vec3 = [dx / length, dy / length, dz / length]
    const ray = meetAlong(from, direction, length + 0.03, halfWidth)
    let best: { point: Vec3; normal: Vec3; ground: boolean; at: number } | null = ray && ray.distance <= length + 0.03 ? { point: ray.point, normal: ray.normal, ground: ray.normal[1] > 0.7, at: ray.distance } : null
    // the ground is read along the whole step, not only at its end: a fast round crossing a lot, a heap or a crater rim meets it
    const ground = sweepGround(from, to, context.groundAt, { clearance: GROUND_CLEARANCE })
    if (ground && (!best || ground.distance < best.at)) best = { point: ground.point, normal: ground.normal, ground: true, at: ground.distance }
    return best ? { point: best.point, normal: best.normal, ground: best.ground } : null
  }

  /** Where the step from `from` to `to` goes down through the water surface, or null. */
  const waterCrossing = (from: Vec3, to: Vec3): Vec3 | null => {
    if (!context.waterLevelAt || to[1] >= from[1]) return null
    const level = context.waterLevelAt(to[0], to[2])
    if (level === null || from[1] < level || to[1] > level) return null
    const share = (from[1] - level) / (from[1] - to[1])
    const point: Vec3 = [from[0] + (to[0] - from[0]) * share, level, from[2] + (to[2] - from[2]) * share]
    return context.waterLevelAt(point[0], point[2]) === null ? null : point
  }
  /** The point of the object's box (its center, its corners, the closest to the charge) that takes the most of the blast, or undefined when none is inside the cone. */
  const mostExposedPoint = (box: THREE_NS.Box3, detonation: Detonation): Vec3 | undefined => {
    const { min, max } = box
    const candidates: Vec3[] = [toArray(box.getCenter(new THREE.Vector3())), toArray(box.clampPoint(new THREE.Vector3(...detonation.point), new THREE.Vector3()))]
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) candidates.push([x, y, z])
    let best: { point: Vec3; falloff: number } | undefined
    for (const point of candidates) {
      const effect = blastEffect(detonation, point)
      if (effect.zone !== 'none' && (!best || effect.falloff > best.falloff)) best = { point, falloff: effect.falloff }
    }
    return best?.point
  }

  /** A directional charge only reaches what is inside its cone: each object whose box has a point in reach takes a blast of its own there, scaled by how close that point is. */
  const coneBlast = (detonation: Detonation): number => {
    let reached = 0
    for (const object of context.objects()) {
      const box = new THREE.Box3().setFromObject(object)
      if (box.isEmpty()) box.expandByPoint(object.position)
      const at = mostExposedPoint(box, detonation)
      if (!at) continue
      const results = world.explode(at, detonation.energy * blastEffect(detonation, at).falloff, CONE_BLAST_RADIUS, 'player', context.blast())
      reached += results.length
      told(results)
    }
    return reached
  }

  /** Tells the room what a blast with a report did (for its metrics and its log). */
  const told = (results: readonly HitResult[]): void => {
    const summary = summarizeBlast(results)
    if (!summary) return
    context.blasted(summary)
    action('blast_report', translate('act.blast_report', { shelter: format(summary.shelter * 100, 0), confinement: format(summary.confinement, 2), fragments: summary.fragmentHits, n: summary.targets }), { data: { ...summary } })
  }

  /** What a blast showed when it went off: whether under water, whether the effects drew the fireball, and where the player stood (the share it took is read there). */
  type Shown = { readonly isUnderwater: boolean; readonly isPlayed: boolean; readonly playerAt: Vec3 }
  const showBlast = (detonation: Detonation): Shown => {
    // under the water the water takes the blast: a column and a dome of white water, no fireball
    const isUnderwater = detonation.energy > 0 && context.water?.(detonation)?.underwater === true
    const isPlayed = detonation.energy > 0 && !isUnderwater && context.effects.explosion(detonation.explosive, detonation.point, { direction: detonation.direction }) !== null
    return { isUnderwater, isPlayed, playerAt: toArray(camera.position) }
  }

  /** The only place a blast is applied: the world, the drawing, the log, the player's share, the host event and the fire. */
  const detonate = (projectile: Projectile, detonation: Detonation): void => {
    const reach = Math.max(detonation.injuryRadius, detonation.lethalRadius)
    if (detonation.smoke) {
      const [shortest, longest] = detonation.smoke.seconds
      smokeSources.push({ point: detonation.point, left: shortest + (longest - shortest) * random(), owed: 0, color: detonation.smoke.color })
      action('smoke', translate('act.smoke', { weapon: context.toolName(projectile.weapon), seconds: format(smokeSources[smokeSources.length - 1]!.left, 0) }), { data: { weapon: projectile.weapon, explosive: detonation.explosive, point: detonation.point } })
      return
    }
    const options: BlastOptions = { ...context.blast(), charge: { ...(detonation.tnt !== undefined ? { tnt: detonation.tnt } : {}), ...(detonation.casing ? { casing: detonation.casing } : {}) } }
    // a blast with a casing goes through the pacer when the room has one: the flash now, the rest when the blast has run
    if (context.blasts && detonation.energy > 0 && !detonation.cone && detonation.casing) {
      const shown = showBlast(detonation)
      context.blasts.begin({ point: detonation.point, energy: detonation.energy, radius: reach, source: 'player', options }, (results) => blasted(projectile, detonation, results, shown))
      return
    }
    const results = detonation.energy <= 0 || detonation.cone ? [] : world.explode(detonation.point, detonation.energy, reach, 'player', options)
    blasted(projectile, detonation, results)
  }

  /** What follows a blast once the world has it: the report, the drawing, the log, the player's share, the host event and the fire; `shown` when the flash already played. */
  const blasted = (projectile: Projectile, detonation: Detonation, results: readonly HitResult[], shown?: Shown): void => {
    const weaponName = context.toolName(projectile.weapon)
    const reach = Math.max(detonation.injuryRadius, detonation.lethalRadius)
    const reached = detonation.energy <= 0 ? 0 : detonation.cone ? coneBlast(detonation) : results.length
    if (!detonation.cone) told(results)
    const { isUnderwater, isPlayed, playerAt } = shown ?? showBlast(detonation)
    if (detonation.energy > 0) renderer.explode(detonation.point, detonation.energy, reach, { visual: !isPlayed && !isUnderwater, report: results, effect: detonation.explosive })
    if (detonation.stunSeconds !== undefined) renderer.emit('flash', detonation.point, [0, 1, 0], 1, 1)
    // the player's share is read where they stood when it went off, not where they are when a spread blast ends
    const onPlayer = blastEffect(detonation, playerAt)
    action('explode', translate('act.explode', { weapon: weaponName, energy: format(detonation.energy, 0), radius: format(reach, 1), n: reached, x: format(detonation.point[0], 1), z: format(detonation.point[2], 1) }), {
      data: { weapon: projectile.weapon, explosive: detonation.explosive, cause: detonation.cause, energyJ: detonation.energy, radius: reach, point: detonation.point, player: onPlayer.zone, stunSeconds: onPlayer.stunSeconds },
    })
    if (onPlayer.zone !== 'none') {
      action('blast_player', translate('act.blast_player', { weapon: weaponName, zone: translate(`blast.zone.${onPlayer.zone}`), distance: format(onPlayer.distance, 1), stun: format(onPlayer.stunSeconds, 1) }), { data: { ...onPlayer } })
    }
    context.emitHost({
      type: 'explosion',
      source: projectile.weapon,
      point: detonation.point,
      energy: detonation.energy,
      radius: reach,
      cause: detonation.cause,
      explosive: detonation.explosive,
      lethalRadius: detonation.lethalRadius,
      ...(detonation.tnt !== undefined ? { tnt: detonation.tnt } : {}),
    })
    if (detonation.fire && !isUnderwater) context.startFire(projectile.weapon, detonation.point, detonation.fire, detonation.cause === 'impact')
  }

  /** A projectile with no `ExplosiveBody` (a use that names no explosive) blasts a sphere of its own radius, with the same effects as any other. */
  const detonateBare = (projectile: Projectile, isImpact: boolean): void => {
    detonate(projectile, {
      explosive: projectile.weapon,
      cause: isImpact ? 'impact' : 'timer',
      point: toArray(projectile.pos),
      direction: [0, 1, 0],
      at: projectile.age,
      energy: projectile.energy,
      lethalRadius: 0,
      injuryRadius: projectile.radius,
      noise: 0,
      destructionLevel: 0,
      ...(projectile.fire ? { fire: projectile.fire } : {}),
    })
  }

  const blastAt = (weapon: string, explosive: string, point: Vec3): boolean => {
    const def = arsenal.explosives.get(explosive)
    if (!def) return false
    const event = new ExplosiveBody({ explosive: def, origin: point, triggers: ['remote'], rules: arsenal.rules.explosives }).trigger('remote')
    if (event?.type !== 'detonate') return false
    detonate({ weapon } as Projectile, event.detonation)
    return true
  }

  const detonateCharges = (): number => {
    let count = 0
    for (const projectile of [...projectiles]) {
      if (!projectile.placed || !projectile.body) continue
      const event = projectile.body.trigger('remote')
      if (event?.type !== 'detonate') continue
      detonate(projectile, event.detonation)
      remove(projectile)
      count++
    }
    if (count === 0) context.say(translate('hud.no_charges'))
    return count
  }

  /** The engine flies a thrown grenade: its pose is the explosive body's, which stands still for the step and so only counts the fuse and goes off where the engine put it. */
  const followEngine = (mesh: THREE_NS.Object3D, id: BodyId, body: ExplosiveBody, world: SeamWorld): void => {
    body.position = readThrown(world, id, mesh)
    body.velocity = [0, 0, 0]
  }

  const stepBody = (projectile: Projectile, body: ExplosiveBody, dt: number): void => {
    const from: Vec3 = [body.position[0], body.position[1], body.position[2]]
    if (projectile.engine !== undefined && context.physics) followEngine(projectile.mesh, projectile.engine, body, context.physics)
    const events = body.step(dt, surfaceProbeOf(projectile.halfWidth))
    // water is no hard target: whatever crosses its surface (a thrown charge, a rocket, a 40 mm grenade) goes in with a splash, and an impact fuze goes off on what it meets under it
    const entry = waterCrossing(from, body.position)
    if (entry) context.splash?.(entry, body.velocity)
    projectile.pos.set(body.position[0], body.position[1], body.position[2])
    projectile.mesh.position.copy(projectile.pos)
    if (projectile.aligned && body.velocity[0] ** 2 + body.velocity[1] ** 2 + body.velocity[2] ** 2 > 1e-6) {
      projectile.mesh.quaternion.setFromUnitVectors(projectile.axis ?? up, new THREE.Vector3(body.velocity[0], body.velocity[1], body.velocity[2]).normalize())
    } else if (!projectile.placed && projectile.engine === undefined) projectile.mesh.rotation.x += dt * 8
    for (const event of events) {
      if (event.type === 'dud') {
        action('dud', translate('act.dud', { weapon: context.toolName(projectile.weapon), distance: format(body.travelled, 1), arm: format(projectile.armDistance ?? 0, 0) }), { data: { weapon: projectile.weapon, point: event.point } })
        lieInert(projectile, body, event.point)
      } else if (event.type === 'detonate') detonate(projectile, event.detonation)
      else if (event.type === 'ignite') {
        rideOn(projectile, ROCKET_TRAIL, (body) => body.motorBurning)
        projectile.roar = context.audio?.loop(ROCKET_MOTOR.loop)
      }
    }
  }

  /** A dud stays a round: it stops on what it hit, falls back off it and lies there, never to go off (`DUD_LIE_SECONDS`). */
  const lieInert = (projectile: Projectile, body: ExplosiveBody, point: Vec3): void => {
    const [vx, vy, vz] = body.velocity
    const speed = Math.hypot(vx, vy, vz)
    const back = speed > 1e-6 ? DUD_BACKOFF / speed : 0
    projectile.pos.set(point[0] - vx * back, point[1] - vy * back, point[2] - vz * back)
    const rebound = speed > 1e-6 ? Math.min(DUD_REBOUND * speed, DUD_MAX_REBOUND) / speed : 0
    projectile.vel.set(-vx * rebound, -vy * rebound, -vz * rebound)
    projectile.body = undefined
    projectile.inert = DUD_LIE_SECONDS
    projectile.mesh.position.copy(projectile.pos)
    projectile.mesh.userData.dud = true
  }

  /** Moves a bare projectile one step (gravity, bounce on the first surface or the ground); true when it bursts on impact. */
  const flyBare = (projectile: Projectile, dt: number): boolean => {
    const { gravity } = arsenal.rules.explosives
    let isBurst = false
    projectile.vel.y -= gravity * dt
    const speed = projectile.vel.length()
    const step = speed * dt
    if (step > 1e-6) {
      const direction: Vec3 = [projectile.vel.x / speed, projectile.vel.y / speed, projectile.vel.z / speed]
      const hit = meetAlong(toArray(projectile.pos), direction, step + 0.05, projectile.halfWidth)
      if (hit && hit.distance <= step + 0.04) {
        projectile.pos.set(hit.point[0] - direction[0] * 0.03, hit.point[1] - direction[1] * 0.03, hit.point[2] - direction[2] * 0.03)
        if (projectile.burstOnImpact) isBurst = true
        else {
          const normal = hit.normal
          const normalSpeed = projectile.vel.x * normal[0] + projectile.vel.y * normal[1] + projectile.vel.z * normal[2]
          projectile.vel.x = (projectile.vel.x - 2 * normalSpeed * normal[0]) * 0.35
          projectile.vel.y = (projectile.vel.y - 2 * normalSpeed * normal[1]) * 0.35
          projectile.vel.z = (projectile.vel.z - 2 * normalSpeed * normal[2]) * 0.35
        }
      } else projectile.pos.addScaledVector(projectile.vel, dt)
    }
    const ground = context.groundAt(projectile.pos.x, projectile.pos.z) + 0.045
    if (projectile.pos.y < ground) {
      projectile.pos.y = ground
      if (projectile.burstOnImpact) isBurst = true
      else {
        projectile.vel.y = Math.abs(projectile.vel.y) * 0.35
        projectile.vel.x *= 0.7
        projectile.vel.z *= 0.7
      }
    }
    return isBurst
  }

  /** A body crossed the wire: the charge goes off. Bodies already on the wire when it was set are let through until they step off it. */
  const checkWire = (projectile: Projectile, body: ExplosiveBody): void => {
    const wire = projectile.wire
    if (!wire) return
    const crossing = touching(wire)
    for (const id of [...wire.letThrough]) if (!crossing.includes(id)) wire.letThrough.delete(id)
    const crosser = crossing.find((id) => !wire.letThrough.has(id))
    if (crosser === undefined) return
    const event = body.trigger('wire')
    if (event?.type !== 'detonate') return
    action('tripwire', translate('act.tripwire', { weapon: context.toolName(projectile.weapon), who: crosser }), { data: { weapon: projectile.weapon, body: crosser } })
    detonate(projectile, event.detonation)
  }

  /** Each burning canister lets out puffs of its colour until its filling is spent. */
  const burnSmoke = (dt: number): void => {
    for (let index = smokeSources.length - 1; index >= 0; index--) {
      const source = smokeSources[index]!
      source.left -= dt
      source.owed += SMOKE_PUFFS_PER_SECOND * dt
      for (; source.owed >= 1; source.owed -= 1) {
        const angle = random() * Math.PI * 2
        const speed = SMOKE_PUFF_SPEED * (0.4 + random())
        const velocity: Vec3 = [Math.cos(angle) * speed, 0.5 + random() * 0.8, Math.sin(angle) * speed]
        context.effects.spawn('smoke', [source.point[0], source.point[1] + 0.08, source.point[2]], velocity, { color: source.color, size: SMOKE_PUFF_SIZE, life: SMOKE_PUFF_LIFE, alpha: SMOKE_PUFF_ALPHA })
      }
      if (source.left <= 0) smokeSources.splice(index, 1)
    }
    hissSmoke()
  }

  /** Keeps the fire on every lit rag still flying; one that burst or is gone goes out. */
  const burnRags = (): void => {
    rags.begin()
    for (const projectile of projectiles) if (projectile.rag && projectile.body && !projectile.body.done) rags.burn(projectile.rag)
    rags.settle()
  }

  const update = (dt: number): void => {
    burnSmoke(dt)
    burnRags()
    for (let index = projectiles.length - 1; index >= 0; index--) {
      const projectile = projectiles[index]
      if (!projectile) continue
      projectile.age += dt
      if (projectile.body) {
        if (projectile.wire && !projectile.body.done) checkWire(projectile, projectile.body)
        stepBody(projectile, projectile.body, dt)
        if (projectile.body?.done || (projectile.body && !projectile.placed && projectile.age > 60)) remove(projectile)
        continue
      }
      if (projectile.inert !== undefined) {
        flyBare(projectile, dt)
        projectile.mesh.position.copy(projectile.pos)
        projectile.inert -= dt
        if (projectile.inert <= 0) remove(projectile)
        continue
      }
      const isBurst = flyBare(projectile, dt)
      projectile.mesh.position.copy(projectile.pos)
      projectile.mesh.rotation.x += dt * 8
      projectile.fuse -= dt
      if (isBurst || (!projectile.burstOnImpact && projectile.fuse <= 0) || projectile.age > 30) {
        detonateBare(projectile, isBurst)
        remove(projectile)
      }
    }
    roarRockets()
  }

  return { throwUse, placeUse, backblastUse, detonateCharges, blastAt, update, clear, smokeLeft: () => smokeSources.map((source) => source.left) }
}
export { flyingBodyHit } from './flying-body'

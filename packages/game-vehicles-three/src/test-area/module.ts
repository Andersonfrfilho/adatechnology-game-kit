import type * as THREE_NS from 'three'
import { DEFERRED_PRIORITY, DEFERRED_QUEUE_ID, footprintBlocker, footprintSolid } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { AnimationClipSpec, Footprint, BenchChange, ItemSeat, ModuleArea, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, ModuleScenario, TestableItem, TestableModule, Vec3 } from '@adatechnology/game-contracts'
import { buildVehicleItem, crackedGlassMaterial, createCreaseQueue, createVehicleDestructible, createVehicleKit, trunkCarpetMaterial } from '@adatechnology/game-vehicles'
import type { ParticleMaterials, VehicleContext, VehicleItem, VehicleKit } from '@adatechnology/game-vehicles'
import { isRenderPools } from '@adatechnology/game-render-three'
import { createArcadeDriver, createSemiSimDriver, createSurfaces, vehicleCorners } from '@adatechnology/game-vehicles-driving'

import { colorFromSeed, fleetDims, fleetHullCeilingOf, fleetHullLevelOf, installFleet, paintPalettes, paletteOf } from '@adatechnology/game-vehicles-fleet'

import { createVehiclesThree, primaryPaint } from '../build'
import { createVehicleColliders } from '../colliders'
import { createHullPlanCache } from '../hull-plan-cache'
import { createVehicleLod, createVehicleLodQueue } from '../vehicle-lod'
import type { VehicleLod } from '../vehicle-lod'
import { createCabinSmoke } from '../cabin-smoke'
import type { BuiltVehicle } from '../build'
import { driverStation } from '../driver-station'
import { createVehicleRainCovers } from '../rain-cover'
import { bodyworkValues, skinHitSound } from './bodywork-effect'
import type { VehicleEffectEvent } from './bodywork-effect'
import { cabinIdsOf, glassEffectsOf, isGlassEvent, paneIdsOf } from './glass-effect'
import type { DescribedPart } from './glass-effect'
import { createLaneDamage, LANE_DAMAGE } from './lane-damage'
import type { LaneDamage } from './lane-damage'
import { createPhysicalCar, physicalCarColliders, physicsServicesOf } from './physical-car'
import { createRunOverLink } from './run-over-link'
import type { RunOverLink } from './run-over-link'
import type { PhysicalCar } from './physical-car'
import { createScenarios } from './scenarios'
import { fill, TEXT } from './text'
import { LIBRARY_BANK } from '@adatechnology/game-audio'
import { DEFAULT_TEST_WRECKS, defaultEffectIds, defaultSoundIds } from './types'
import type { EffectsLike, VehiclesContext, VehiclesTestFleet, VehiclesTestOptions } from './types'
import { createVehicleSound, slideOfGrip } from '../audio/vehicle-sound'
import type { VehicleSound } from '../audio/vehicle-sound'
import { VEHICLE_PRELOAD_SOUNDS, VEHICLE_SOUND_BANK } from '../audio/bank'

export const VEHICLES_AREA_ID = 'vehicles_area'

/** The eight vehicles of the Frota test page, in its order, and the item id each one has in the area. */
export const DEFAULT_TEST_VEHICLES: readonly string[] = ['compact_hatch', 'midsize_sedan', 'midsize_pickup', 'sport_bike', 'box_truck', 'city_bus', 'battle_tank', 'attack_helicopter']
const ITEM_OF: Readonly<Record<string, string>> = { compact_hatch: 'hatch', midsize_sedan: 'sedan', midsize_pickup: 'pickup', sport_bike: 'sport_bike', box_truck: 'box_truck', city_bus: 'city_bus', battle_tank: 'battle_tank', attack_helicopter: 'attack_helicopter' }
const itemId = (key: string): string => ITEM_OF[key] ?? key

/** One item of the area: the fleet vehicle it is built from, its item id and, for a wreck, the scenario built into it. */
type Entry = { readonly key: string; readonly id: string; readonly scenario?: string }

/** Triangles of collider work per update when a vehicle is placed: a car fills in over about ten updates. */
const COLLIDER_BUDGET = 25000
const LANE = { z: 11, from: -12, wall: 13 }
const CRASH_WALL = { length: 6, height: 2, thickness: 0.15 } as const
/** A rim on the road throws a burst of sparks this often. */
const SPARK_EVERY_S = 0.08
/** The lane damages of a tyre. */
const TYRE_DAMAGE: ReadonlySet<LaneDamage> = new Set<LaneDamage>(['flat_tyre', 'torn_tyre', 'run_flat'])
/** Radians a door, hood or lid may be off its rest and still count as shut. */
const LEAF_REST_RADIANS = 0.02
const MATERIAL_COLOURS: Record<string, number> = { metal: 0xcccccc, glass: 0x44aaff, rubber: 0xff9900, fuel: 0xff3300 }
/** Seconds the lane car idles after the key is turned (the starter and the engine catching) before it pulls away. */
const LANE_START_S = 1.2
const ZONE_COLOURS: Record<string, number> = { door: 0x55dd55, hood: 0xdddd33, lid: 0xdd9933, bumper: 0xdd55dd, glass: 0x44aaff, light: 0xffffff, wheel: 0xff7733 }

type Three = typeof THREE_NS
/** Parts whose bottom is above this (m, from the ground) are overhead: the player walks under them (the helicopter's rotor, the tank's gun). */
const BODY_HEIGHT = 1.7
type Placed = {
  readonly root: THREE_NS.Group
  readonly key: string
  /** The damage scenario built into a wreck (its size is not the design size, so it is left out of the size error). */
  readonly scenario?: string
  readonly item: VehicleItem
  readonly index: number
  paint?: THREE_NS.MeshStandardMaterial
  /** Near in full, far fused (`createVehicleLod`); none in the light quality, which is fused already. */
  lod?: VehicleLod
  /** Hit: its damage only exists on the full model. */
  touched?: boolean
  /** Leaves away from their rest (an open door): drawn in full while any is. */
  posedParts?: Set<string>
  size?: { length: number; width: number; height: number }
  /** What the walking player bumps into, in the root's own space: the box of the parts low enough to hit a body (a rotor overhead is walked under). */
  footprint?: Footprint
  helpers: THREE_NS.Object3D[]
}

/**
 * The vehicles test area as a `TestableModule`: the vehicles of the Frota test (hatch, sedan, pickup, sport bike, box truck, city bus, battle tank, attack helicopter), each with its own
 * `DestructibleImpl` and its door, hood and trunk clips, the eleven scenarios of that page (literal) and two for the drivers. The bench sets the quality (full or light mode), the paint
 * by seed and palette, the driving mode and the surface, and shows the damageable boxes by material, the zones by type and the axes of the output frame. Effects (fire, glass, sparks,
 * exhaust) are requested by id through `host.effects` when the host has it; this module draws none.
 */
export function createVehiclesTestModule(options: VehiclesTestOptions = {}): TestableModule<VehiclesContext> & { readonly placed: ReadonlyMap<string, unknown> } {
  const fleet: VehiclesTestFleet = options.fleet ?? { colorFromSeed, fleetDims, hullCeilingOf: fleetHullCeilingOf, hullLevelOf: fleetHullLevelOf, installFleet, paintPalettes, paletteOf }
  const locale = options.locale ?? 'pt-BR'
  const text = TEXT[locale] ?? (TEXT['pt-BR'] as (typeof TEXT)[string])
  const keys = options.vehicles ?? DEFAULT_TEST_VEHICLES
  const wrecks = options.wrecks ?? DEFAULT_TEST_WRECKS
  const entries: Entry[] = [...keys.map((key): Entry => ({ key, id: itemId(key) })), ...wrecks.map((w): Entry => ({ key: w.vehicle, id: w.key, scenario: w.scenario }))]
  const effectIds = { ...defaultEffectIds, ...options.effects }
  const soundIds = { ...defaultSoundIds, ...options.sounds }
  const settings = { quality: 'high', paint: false, seed: 1, palette: 'auto', driving: 'arcade', surface: 'dry_asphalt', damage: 'none' as LaneDamage }
  const kits = new WeakMap<object, VehicleKit>()
  const placed = new Map<string, Placed>()
  // the driver's seat of each item, in the item's frame: known from its first build (the kit records the seats as it draws the cabin), and the same array is
  // handed out every time the items are read, so the room finds it filled when the player sits
  const seatsOf = new Map<string, ItemSeat[]>()
  const itemSeats = (itemKey: string): ItemSeat[] => {
    let seats = seatsOf.get(itemKey)
    if (!seats) seatsOf.set(itemKey, (seats = []))
    return seats
  }
  // the cabins hold the room's smoke out: through a shut car it does not pass, it gets in only by an open door, a broken window or a bullet hole
  const cabins = createCabinSmoke()
  // and the rain keeps off what the cabins roof over: a broken roof or windshield lets it in
  const rainCovers = createVehicleRainCovers()
  let host: ModuleHost | null = null
  const physicalCars = new Set<PhysicalCar>()
  let runOverLink: RunOverLink | undefined
  const planCache = createHullPlanCache()
  let three: Three | null = null
  let counter = 0
  let helpersShown = ''
  let axes: THREE_NS.Object3D[] = []
  let lane: Lane | null = null

  type Lane = { car: ReturnType<ReturnType<typeof createVehiclesThree>['build']>; group: THREE_NS.Object3D; wall: THREE_NS.Object3D | null; mode: 'arcade' | 'semi'; step(dt: number): void; speed(): number; distance(): number; done: boolean; stopped: number }

  const effects = (): EffectsLike | undefined => host?.effects
  // the sounds are asked of the host's shared engine by id (the sink may be absent, and then the module is silent)
  const audio = () => host?.audio
  // the lane car's engine, tyres and crashes (the vehicle bank of this package)
  let carSound: VehicleSound | undefined
  const stopEngine = (): void => {
    carSound?.dispose()
    carSound = undefined
  }

  /** The puffs' materials come from the host's pool when it lends one (read at each puff: the host attaches after the first build). */
  const particleMaterials: ParticleMaterials = {
    own: <TMaterial>(build: () => TMaterial): TMaterial => (isRenderPools(host?.pools) ? (host.pools.materials.own(build as never) as unknown as TMaterial) : build()),
    release: (material) => (isRenderPools(host?.pools) ? host.pools.materials.release(material as never) : (material as { dispose?(): void }).dispose?.()),
  }

  const kitFor = (THREE: Three): VehicleKit => {
    three = THREE
    let kit = kits.get(THREE)
    if (!kit) {
      if (options.createKit) kit = options.createKit(THREE)
      else {
        kit = createVehicleKit({ THREE, locale, particleMaterials, effects: () => host?.effects, ...(options.document ? { document: options.document as never } : {}) })
        fleet.installFleet(kit)
      }
      kits.set(THREE, kit)
    }
    return kit
  }

  const paletteFor = (key: string) => (settings.palette === 'civil' ? fleet.paintPalettes.civil : settings.palette === 'military' ? fleet.paintPalettes.military : fleet.paletteOf(key))
  const paintOf = (entry: Placed): void => {
    if (!settings.paint) return
    entry.lod?.dispose()
    delete entry.lod
    const color = fleet.colorFromSeed(settings.seed + entry.index, paletteFor(entry.key))
    if (!entry.paint) {
      const vehicle = entry.item.vehicle as unknown as { vehicle: THREE_NS.Object3D }
      const primary = primaryPaint(entry.item.vehicle)
      if (!primary) return
      entry.paint = primary.clone()
      vehicle.vehicle.traverse((obj) => {
        const mesh = obj as THREE_NS.Mesh
        if (!mesh.isMesh) return
        if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((m) => (m === primary ? entry.paint! : m))
        else if (mesh.material === primary) mesh.material = entry.paint!
      })
    }
    entry.paint.color.set(color)
  }

  const item = ({ key, id: itemKey, scenario }: Entry): TestableItem => ({
    id: itemKey,
    name: text.items[itemKey] ?? key,
    movable: false,
    // the first build of a vehicle takes most of a second
    slow: true,
    seats: itemSeats(itemKey),
    build: (THREE: unknown) => {
      const kit = kitFor(THREE as Three)
      const built = buildVehicleItem(kit, key, { lod: settings.quality === 'lite', ...(scenario ? { scenario } : {}) })
      built.root.userData.kit = kit
      const seats = itemSeats(itemKey)
      const station = seats.length ? null : driverStation(THREE as Three, { context: built.vehicle, group: built.root } as unknown as BuiltVehicle)
      if (station) seats.push(station.seat)
      const entry: Placed = { root: built.root, key, ...(scenario ? { scenario } : {}), item: built, index: counter++, helpers: [] }
      placed.set(built.root.uuid, entry)
      // measured now, before the destructible adds its own plates and mirrors: this is the size the fleet records
      measure(entry)
      paintOf(entry)
      return built.root
    },
    impl: (root: unknown, id: string) => {
      const r = root as { userData: Record<string, unknown> }
      const kit = r.userData.kit as VehicleKit
      // the host's fluid world lays what leaks, as much as came out: the car draws no puddle of its own
      // the doors' skins cut ahead of time by the host's workers (CLAUDE.md §14), so a blast or the first swing of a door takes them without cutting in its frame
      const d = createVehicleDestructible(kit, r.userData.vehicle as VehicleContext, { id, frame: root, name: text.items[itemKey] ?? key, creaseQueue, puddles: false, workers: () => host?.workers })
      tapEffects(d, () => {
        const entry = placed.get((root as THREE_NS.Object3D).uuid)
        return (entry?.paint ?? primaryPaint(r.userData.vehicle as VehicleContext))?.color.getHex()
      })
      // an engine collides with what the vehicle draws, piece by piece, not with its damage-zone boxes
      // (a vehicle that just spawned fills in over several updates)
      const services = physicsServicesOf(host)
      if (services) {
        // on the engine's loop the car is a body of its own (hulls, parts that come off): the fixed world keeps no copy of the drawing
        const colliders = physicalCarColliders(kit.THREE as Three, d, root as THREE_NS.Object3D, { budget: COLLIDER_BUDGET, fleetKey: key, hullCeilingOf: fleet.hullCeilingOf, hullLevelOf: fleet.hullLevelOf, planCache, workers: host?.workers })
        const car = createPhysicalCar({ THREE: kit.THREE as Three, services, vehicle: d, root: root as THREE_NS.Object3D, colliders, runOver: (runOverLink ??= createRunOverLink(services)) })
        const disposeVehicle = d.dispose?.bind(d)
        d.dispose = () => {
          physicalCars.delete(car)
          car.dispose()
          disposeVehicle?.()
        }
        physicalCars.add(car)
        r.userData.physicalCar = car
        d.colliders = car.colliders
        d.collidersPending = () => false
      } else {
        const colliders = createVehicleColliders(kit.THREE as Three, d, root as THREE_NS.Object3D, { budget: COLLIDER_BUDGET })
        d.colliders = colliders.pieces
        d.collidersPending = colliders.isPending
      }
      // a leaf the room swings (door, hood, lid) is posed through here: away from its rest the vehicle draws in full, or the fused one shows it shut
      const setPartPose = d.setPartPose?.bind(d)
      {
        const rests = new Map((d.describe().parts as Array<{ id: string; rotation?: Vec3 }>).map((part) => [part.id, part.rotation ?? [0, 0, 0]]))
        d.setPartPose = (partId: string, position: Vec3, rotation?: Vec3) => {
          const entry = [...placed.values()].find((candidate) => candidate.root === root)
          const rest = rests.get(partId) ?? [0, 0, 0]
          const isOpen = (rotation ?? [0, 0, 0]).some((angle, axis) => Math.abs(angle - (rest[axis] ?? 0)) > LEAF_REST_RADIANS)
          if (entry) {
            entry.posedParts ??= new Set()
            if (isOpen) entry.posedParts.add(partId)
            else entry.posedParts.delete(partId)
          }
          return setPartPose?.(partId, position, rotation)
        }
      }
      const hitBody = d.hit.bind(d)
      d.hit = (h: never) => {
        const entry = [...placed.values()].find((candidate) => candidate.root === root)
        if (entry) entry.touched = true
        return hitBody(h)
      }
      cabins.track(id, d, root as { parent: unknown | null })
      rainCovers.track(id, d, root as { parent: unknown | null })
      r.userData.destructible = d
      return d
    },
    ...(clipsOf(key) ? { animations: clipsOf(key) as AnimationClipSpec[] } : {}),
  })

  // the clips are numbers (rotations of the door, hood and lid parts), so any three.js namespace computes them: the one in the options, else the global one
  const clipCache = new Map<string, AnimationClipSpec[]>()
  const clipsOf = (key: string): AnimationClipSpec[] | undefined => {
    const THREE = options.three ?? (globalThis as { THREE?: unknown }).THREE
    if (!THREE) return undefined
    if (!clipCache.has(key)) {
      const kit = kitFor(THREE as Three)
      const built = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, built.vehicle, { id: `${itemId(key)}_clips`, frame: built.root, headless: true })
      clipCache.set(key, d.animations())
      kit.dispose(built.vehicle)
    }
    return clipCache.get(key)
  }

  // events of the vehicle become effect requests: the module owns no particle code
  const tapEffects = (d: { hit(h: never): unknown[]; update?(dt: number): unknown[]; describe(): { parts: unknown[] } }, paint: () => number | undefined): void => {
    // what each part is comes from the vehicle's model, not from its name
    const described = d.describe().parts as DescribedPart[]
    const panes = paneIdsOf(described)
    const cabin = cabinIdsOf(described)
    const request = (events: unknown[], ballistic = false): void => {
      const fx = effects()
      if (!fx) return
      for (const glass of glassEffectsOf(events as VehicleEffectEvent[], effectIds, panes)) fx.play(glass)
      for (const e of events as VehicleEffectEvent[]) {
        const position = e.point ?? e.worldPoint
        if (!position) continue
        // a pierced tank only leaks; when the leak catches fire the whole sequence plays (the fire runs to the tank, then the blast)
        if (e.type === 'ignite') fx.play({ effect: /fuel_tank|tank/.test(e.part ?? '') ? effectIds.leakIgnited : effectIds.ignite, point: position })
        else if (e.type === 'explode') fx.play({ effect: effectIds.explode, point: position })
        else if (e.type === 'leak') fx.play({ effect: effectIds.leak, point: position })
        // glass asks by its kind, once a pane (below): a hole in a windshield is not a window letting go
        else if (isGlassEvent(e, panes)) continue
        // a seat or the dashboard: cloth, foam and plastic throw no sparks and do not ring like sheet
        else if (cabin.has(e.part ?? '')) continue
        // the round into the skin: sparks off the panel, paint flakes and slivers, sized by the hole; the hole itself is the vehicle's, on the panel
        else if (e.type === 'hole') {
          fx.play({ effect: effectIds.sparks, point: position, ...(e.worldNormal ? { normal: e.worldNormal } : {}), values: bodyworkValues(e, paint()) })
          audio()?.play({ ...skinHitSound(e.hole?.diameter, soundIds), position, urgent: true })
        } else if (e.type === 'dent' && ballistic) audio()?.play({ ...skinHitSound(undefined, soundIds), position, urgent: true })
      }
    }
    const hit = d.hit.bind(d)
    d.hit = (h) => {
      const events = hit(h)
      // a round that stopped in the sheet still rings it (a pellet's dent)
      request(events, (h as { readonly type?: string }).type === 'ballistic')
      return events
    }
    if (d.update) {
      const update = d.update.bind(d)
      d.update = (dt) => {
        const events = update(dt)
        request(events)
        return events
      }
    }
  }

  // ---- measuring and the layers ----------------------------------------------------------------------------------------------------------
  const rootMatrix = (entry: Placed): THREE_NS.Matrix4 => {
    const m = new three!.Matrix4().copy(entry.root.matrixWorld).invert()
    return m.multiply((entry.item.vehicle as unknown as { vehicle: THREE_NS.Object3D }).vehicle.matrixWorld)
  }
  const measure = (entry: Placed): { length: number; width: number; height: number } => {
    if (entry.size) return entry.size
    entry.root.updateMatrixWorld(true)
    const inverse = new three!.Matrix4().copy(entry.root.matrixWorld).invert()
    const bounds = new three!.Box3()
    const low = new three!.Box3()
    const piece = new three!.Box3()
    const matrix = new three!.Matrix4()
    entry.root.traverse((obj) => {
        const mesh = obj as THREE_NS.Mesh
      if (!mesh.isMesh || !mesh.geometry || mesh.userData.ghost) return
      for (let p: THREE_NS.Object3D | null = mesh; p; p = p.parent) if (p.visible === false) return
      if (mesh.userData.helper) return
      mesh.geometry.computeBoundingBox()
      piece.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix.multiplyMatrices(inverse, mesh.matrixWorld))
      bounds.union(piece)
      if (piece.min.y < BODY_HEIGHT) low.union(piece)
    })
    const size = bounds.getSize(new three!.Vector3())
    entry.size = { length: size.z, width: size.x, height: size.y }
    if (!low.isEmpty()) entry.footprint = { minX: low.min.x, maxX: low.max.x, minZ: low.min.z, maxZ: low.max.z }
    return entry.size
  }
  const clearHelpers = (): void => {
    for (const entry of placed.values()) {
      discardObject3D(entry.helpers)
      entry.helpers = []
    }
    discardObject3D(axes)
    axes = []
    helpersShown = ''
  }
  const boxKey = (): string => `${host?.bench?.layer('damageables')}|${host?.bench?.layer('zones')}|${host?.bench?.layer('axes')}|${placed.size}`
  const refreshLayers = (): void => {
    if (!host?.bench || !three) return
    clearHelpers()
    const kit = [...placed.values()][0] && ((([...placed.values()][0] as Placed).root.userData.kit as VehicleKit | undefined) ?? undefined)
    const mark = (entry: Placed, box: THREE_NS.Box3, color: number): void => {
      const helper = new three!.Box3Helper(box, color)
      helper.userData.helper = true
      entry.root.add(helper)
      entry.helpers.push(helper)
    }
    if (kit) {
      for (const entry of placed.values()) {
        if (!entry.root.parent) continue
        entry.root.updateMatrixWorld(true)
        const matrix = rootMatrix(entry)
        if (host.bench.layer('damageables')) for (const d of kit.damageables(entry.item.vehicle, matrix) as { material: string; box: THREE_NS.Box3 }[]) mark(entry, d.box, MATERIAL_COLOURS[d.material] ?? 0xffffff)
        if (host.bench.layer('zones')) {
          for (const zone of (entry.item.vehicle as unknown as { zones: { type: string; box?: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number } }[] }).zones ?? []) {
            if (!zone.box || zone.type === 'internal') continue
            const box = new three.Box3(new three.Vector3(zone.box.x0, zone.box.y0, zone.box.z0), new three.Vector3(zone.box.x1, zone.box.y1, zone.box.z1)).applyMatrix4(matrix)
            mark(entry, box, ZONE_COLOURS[zone.type] ?? 0xffffff)
          }
        }
      }
    }
    if (host.bench.layer('axes')) {
      const front = new three.ArrowHelper(new three.Vector3(0, 0, 1), new three.Vector3(0, 0.05, 0), 3, 0x3366ff)
      const right = new three.ArrowHelper(new three.Vector3(-1, 0, 0), new three.Vector3(0, 0.05, 0), 3, 0xff3333)
      const up = new three.ArrowHelper(new three.Vector3(0, 1, 0), new three.Vector3(0, 0.05, 0), 3, 0x33cc33)
      for (const arrow of [front, right, up]) {
        ;(host.scene as THREE_NS.Object3D).add(arrow)
        axes.push(arrow)
      }
    }
    helpersShown = boxKey()
  }

  // ---- the walking player ------------------------------------------------------------------------------------------------------------------
  // every vehicle on the floor (and the car on the lane) is solid: the point is taken into the vehicle's own space, so a turned vehicle blocks by its turned footprint
  const laneFootprint = (): Footprint | null => (lane ? { minX: -lane.car.width / 2, maxX: lane.car.width / 2, minZ: -lane.car.length / 2, maxZ: lane.car.length / 2 } : null)
  const laneBlocked = footprintBlocker(() => lane?.group, laneFootprint)
  const blocked = (x: number, z: number, radius: number): boolean => {
    for (const entry of placed.values()) if (entry.footprint && footprintBlocker(entry.root, entry.footprint)(x, z, radius)) return true
    return laneBlocked(x, z, radius)
  }

  // ---- the lane ---------------------------------------------------------------------------------------------------------------------------
  const clearLane = (): void => {
    stopEngine()
    if (!lane) return
    lane.group.parent?.remove(lane.group)
    if (lane.wall) {
      lane.wall.parent?.remove(lane.wall)
      discardObject3D(lane.wall)
    }
    lane = null
  }
  const startLane = (): void => {
    if (!host || !three) return
    clearLane()
    const kit = kitFor(three)
    const vehicles = createVehiclesThree(three, { kit, fleet })
    // damage needs the parts drawn: the car is built in full only then
    const built = vehicles.build('compact_hatch', { quality: settings.damage === 'none' ? 'lite' : 'high', seed: settings.seed })
    const wall = options.wall ? (options.wall(three, CRASH_WALL) as THREE_NS.Object3D) : null
    const scene = host.scene as THREE_NS.Object3D
    scene.add(built.group)
    if (wall) {
      wall.rotation.y = Math.PI / 2
      wall.position.set(LANE.wall + CRASH_WALL.thickness / 2, 0, LANE.z)
      scene.add(wall)
    }
    // damage acts through the semi driver's condition
    const mode = settings.driving === 'semi' || settings.damage !== 'none' ? 'semi' : 'arcade'
    const damage = settings.damage === 'none' || !built.context ? null : createLaneDamage({ kit, context: built.context as VehicleContext, frame: built.group, damage: settings.damage })
    const surfaces = createSurfaces()
    const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false }
    const state = { time: 0, exhaust: 0, sparks: 0, ended: false, wasBlocked: false }
    const arcade = createArcadeDriver({ length: built.length, width: built.width })
    const semi = createSemiSimDriver({}, { surfaces })
    const driver = mode === 'semi' ? semi : arcade
    driver.place(LANE.from, LANE.z, 0)
    const gap = (): number => LANE.wall - (driver.state.x + built.length / 2)
    // brakes when the stopping distance (at the rule's deceleration, the surface's grip in the semi mode) plus a margin reaches the wall
    const decel = (): number => (mode === 'semi' ? 9 * surfaces.get(settings.surface).grip : arcade.spec.brakeAgainstMotion)
    const brakeAt = (): number => (lane ? (lane.speed() * lane.speed()) / (2 * decel()) + 3 : 3)
    const pose = (): void => {
      built.group.position.set(driver.state.x, 0, driver.state.z)
      built.group.rotation.y = driver.state.yaw + Math.PI / 2
    }
    pose()
    carSound = createVehicleSound(audio(), { sounds: soundIds })
    // the key is turned before the car moves: the starter, then the engine catches
    carSound.start([driver.state.x, 0.5, driver.state.z])
    // the lane car's engine runs from the turn of the key to the end of the run: its exhaust smokes for as long
    const laneContext = built.context as VehicleContext | null
    if (laneContext) laneContext.engineRunning = true
    const log = (key: 'crash' | 'end', value: number): void => host?.log(fill(text, locale, text.lane[key], value.toFixed(1)))
    lane = {
      car: built,
      group: built.group,
      wall,
      mode,
      done: false,
      stopped: 0,
      speed: () => ('u' in driver.state ? (driver.state as { u: number }).u : (driver.state as { v: number }).v),
      distance: () => driver.state.x - LANE.from,
      step(dt) {
        // the run is over, the damage is not: torn panels, crumples and leaks finish over the next frames
        if (state.ended) {
          damage?.settle(dt)
          // stopped at the wall or against it: ignition off, the loops run down to silence
          const at: Vec3 = [driver.state.x, 0.5, driver.state.z]
          if (carSound?.reading.running) carSound.stop(at)
          if (laneContext) laneContext.engineRunning = false
          carSound?.update({ dt, position: at, speed: 0, throttle: 0 })
          return
        }
        state.time += dt
        // the crash run does not brake: it shows what the wall does to the car
        const braking = settings.damage !== 'into_wall' && gap() < brakeAt() && state.time > 0.5
        const moving = state.time > LANE_START_S
        // a run on a damaged tyre holds the wheel straight: the pull to the side of the tyre is the car's, not the driver's weave
        const straight = settings.damage === 'into_wall' || TYRE_DAMAGE.has(settings.damage) || !moving
        const input = { ...idle, throttle: braking || !moving ? 0 : 1, brake: braking ? 1 : 0, steer: straight ? 0 : Math.sin(state.time * 1.4) * 0.15 }
        if (mode === 'arcade') {
          const { events } = arcade.step(input, dt, { blocked: (x, z, yaw) => vehicleCorners(arcade.spec, x, z, yaw).some(([px]) => px >= LANE.wall) })
          for (const e of events) {
            if (e.type !== 'crash') continue
            log('crash', e.speed)
            carSound?.crash(e.speed, [driver.state.x + built.length / 2, 0.5, driver.state.z])
          }
        } else {
          semi.step(input, dt, { ground: () => ({ surface: settings.surface }) })
          const grinding = damage?.step({ dt, speed: Math.abs(lane?.speed() ?? 0), throttle: input.throttle, driver: semi }) ?? []
          state.sparks -= dt
          const fx = effects()
          if (fx && state.sparks <= 0 && Math.abs(lane?.speed() ?? 0) > 0.5) {
            state.sparks = grinding.length ? SPARK_EVERY_S : 0
            for (const point of grinding) fx.play({ effect: effectIds.sparks, point })
          }
          if (gap() <= 0) {
            state.ended = true
            const crashed = damage?.crash({ speed: Math.abs((semi.state as { u: number }).u), direction: [Math.cos(driver.state.yaw), 0, -Math.sin(driver.state.yaw)] })
            if (crashed) {
              const parts = (type: string): string => [...new Set(crashed.flatMap((e) => (e.type === type && 'part' in e ? [e.part] : [])))].join(', ') || '-'
              host?.log(fill(text, locale, text.lane.damage, parts('dent'), parts('fracture')))
            }
            log('crash', Math.abs((semi.state as { u: number }).u))
            carSound?.crash((semi.state as { u: number }).u, [driver.state.x + built.length / 2, 0.5, driver.state.z])
          }
        }
        pose()
        {
          const speed = Math.abs(lane?.speed() ?? 0)
          // the engine by RPM and load (the semi driver has its own RPM; the arcade one is guessed from the speed), the tyres by slip and speed
          const semiState = mode === 'semi' ? (semi.state as { rpm: number; slip: number[] }) : null
          carSound?.update({
            dt,
            position: [driver.state.x, 0.5, driver.state.z],
            speed,
            throttle: input.throttle,
            ...(semiState ? { rpm: semiState.rpm, slip: Math.max(0, ...semiState.slip.map(slideOfGrip)) } : { slip: braking && speed > 3 ? 0.6 : 0 }),
            surface: /dirt|gravel|sand|grass|mud/.test(settings.surface) ? 'dirt' : 'asphalt',
            brake: input.brake,
          })
        }
        state.exhaust -= dt
        const fx = effects()
        if (fx && state.exhaust <= 0 && Math.abs(lane?.speed() ?? 0) > 0.5) {
          state.exhaust = 0.4
          fx.play({ effect: effectIds.exhaust, point: [driver.state.x - Math.cos(driver.state.yaw) * (built.length / 2), 0.3, driver.state.z + Math.sin(driver.state.yaw) * (built.length / 2)], scale: Math.min(1, Math.abs(lane?.speed() ?? 0) / 17) })
        }
        if (!state.ended && state.time > LANE_START_S + 1 && Math.abs(lane?.speed() ?? 0) < 0.05) {
          state.ended = true
          log('end', Math.max(0, gap()))
        }
      },
    }
  }

  // ---- the bench ----------------------------------------------------------------------------------------------------------------------------
  const onChange = (change: BenchChange): void => {
    if (change.kind === 'layer') return refreshLayers()
    if (change.kind === 'action') {
      if (change.id === 'repaint') for (const entry of placed.values()) paintOf(entry)
      else if (change.id === 'drive_lane') startLane()
      else if (change.id === 'clear_lane') clearLane()
      else if (change.id === 'honk') audio()?.play({ sound: soundIds.horn, position: lane ? [lane.group.position.x, 1, lane.group.position.z] : undefined })
      return
    }
    switch (change.id) {
      case 'quality': settings.quality = String(change.value); break
      case 'paint_by_seed': settings.paint = Boolean(change.value); for (const entry of placed.values()) paintOf(entry); break
      case 'color_seed': settings.seed = Number(change.value); for (const entry of placed.values()) paintOf(entry); break
      case 'palette': settings.palette = String(change.value); for (const entry of placed.values()) paintOf(entry); break
      case 'driving': settings.driving = String(change.value); break
      case 'surface': settings.surface = String(change.value); break
      case 'lane_damage': settings.damage = String(change.value) as LaneDamage; break
      default: break
    }
  }

  // one crease queue for every vehicle of the area; a host with a frame budget runs it, any other leaves each vehicle smoothing in its own update
  const creaseQueue = createCreaseQueue()
  // and one for the batches of their level of detail
  const lodQueue = createVehicleLodQueue()

  const updateLod = (entry: Placed): void => {
    if (!host || settings.quality === 'lite') return
    entry.lod ??= createVehicleLod(entry.root.userData.kit, entry.item.vehicle, entry.root, entry.root.children[0], { queue: lodQueue })
    const at = host.player().position
    const distance = Math.hypot(at[0] - entry.root.position.x, at[2] - entry.root.position.z)
    // rolling over and blowing up move the body without a part pose: the fused copy would stay upright where the car was
    const c = entry.item.vehicle as { rollState?: unknown; flipped?: boolean; blast?: unknown; exploded?: boolean } | undefined
    if (c && (c.rollState || c.flipped || c.blast || c.exploded)) entry.touched = true
    // a wreck is built damaged: it never draws fused, only in batches (as a posed one)
    entry.lod.update(distance, entry.touched === true, entry.scenario !== undefined || (entry.posedParts?.size ?? 0) > 0)
  }

  const frame = (dt: number): void => {
    for (const [id, entry] of placed) {
      if (!entry.root.parent) {
        // its batches sit in the area's one LOD queue: left there, the queue would keep the whole vehicle after it left the scene
        entry.lod?.dispose()
        placed.delete(id)
        continue
      }
      measure(entry)
      updateLod(entry)
    }
    if (host?.bench && boxKey() !== helpersShown && (host.bench.layer('damageables') || host.bench.layer('zones') || helpersShown !== '')) refreshLayers()
    lane?.step(dt)
    cabins.sync(effects())
    rainCovers.sync(host?.rainCover, dt)
  }

  const count = (): { drawCalls: number; triangles: number } => {
    let drawCalls = 0
    let triangles = 0
    for (const entry of placed.values()) {
      entry.root.traverse((obj) => {
        const mesh = obj as THREE_NS.Mesh
        if (!mesh.isMesh || mesh.userData.helper) return
        for (let p: THREE_NS.Object3D | null = mesh; p; p = p.parent) if (p.visible === false) return
        drawCalls += 1
        const g = mesh.geometry
        triangles += (g.index ? g.index.count : g.attributes.position.count) / 3
      })
    }
    return { drawCalls, triangles: Math.round(triangles) }
  }
  const boxesOf = (material: string): number => {
    let total = 0
    for (const entry of placed.values()) {
      const kit = entry.root.userData.kit as VehicleKit | undefined
      if (kit) total += (kit.damageables(entry.item.vehicle) as { material: string }[]).filter((d) => d.material === material).length
    }
    return total
  }
  const sizeError = (): number => {
    let worst = 0
    for (const entry of placed.values()) {
      const want = fleet.fleetDims(entry.key)
      const got = entry.size
      if (!want || !got || entry.scenario) continue
      worst = Math.max(worst, Math.abs(got.length - want.length), Math.abs(got.width - want.width), Math.abs(got.height - want.height))
    }
    return Math.round(worst * 1000)
  }

  return {
    id: VEHICLES_AREA_ID,
    name: text.name,
    ground: { surface: 'road' },
    group: text.group,
    get placed() {
      return placed
    },
    items: () => entries.map(item),
    area: (): ModuleArea => {
      // the front row, each vehicle given room by its width, the front to +z; what is wider than a street (a helicopter with its rotor) stands alone in a row behind
      const gap = 1.6
      const WIDE = 6
      const rowOf = (list: readonly Entry[], z: number) => {
        let cursor = 0
        const spots = list.map((entry) => {
          const width = fleet.fleetDims(entry.key)?.width ?? 2
          const x = cursor + width / 2
          cursor += width + gap
          return { id: entry.id, x }
        })
        return { spots, z, width: Math.max(0, cursor - gap) }
      }
      const front = rowOf(entries.filter((e) => (fleet.fleetDims(e.key)?.width ?? 2) <= WIDE), 0)
      const back = rowOf(entries.filter((e) => (fleet.fleetDims(e.key)?.width ?? 2) > WIDE), -16)
      const placements = [front, back].flatMap((row) => row.spots.map(({ id, x }) => ({ item: id, position: [x - row.width / 2, 0, row.z] as Vec3, rotationY: 0 })))
      return { placements, view: { eye: [0, 5, Math.max(14, front.width * 0.6)], target: [0, 1, -2] } }
    },
    controls: (): ModuleControl[] => {
      const surfaceIds = createSurfaces().surfaces.map((s) => s.id)
      return [
        { kind: 'choice', id: 'quality', name: text.controls.quality, hint: text.hints.quality, options: (['high', 'lite'] as const).map((id) => ({ id, name: text.options.quality[id] as string })), default: 'high' },
        { kind: 'boolean', id: 'paint_by_seed', name: text.controls.paint_by_seed, hint: text.hints.paint_by_seed, default: false },
        { kind: 'number', id: 'color_seed', name: text.controls.color_seed, min: 0, max: 999, step: 1, default: 1 },
        { kind: 'choice', id: 'palette', name: text.controls.palette, hint: text.hints.palette, options: (['auto', 'civil', 'military'] as const).map((id) => ({ id, name: text.options.palette[id] as string })), default: 'auto' },
        { kind: 'choice', id: 'driving', name: text.controls.driving, hint: text.hints.driving, options: (['arcade', 'semi'] as const).map((id) => ({ id, name: text.options.driving[id] as string })), default: 'arcade' },
        { kind: 'choice', id: 'surface', name: text.controls.surface, hint: text.hints.surface, options: surfaceIds.map((id) => ({ id, name: text.options.surface[id] ?? id })), default: 'dry_asphalt' },
        { kind: 'choice', id: 'lane_damage', name: text.controls.lane_damage, hint: text.hints.lane_damage, options: LANE_DAMAGE.map((id) => ({ id, name: text.options.lane_damage[id] ?? id })), default: 'none' },
        { kind: 'action', id: 'repaint', name: text.actions.repaint },
        { kind: 'action', id: 'drive_lane', name: text.actions.drive_lane },
        { kind: 'action', id: 'clear_lane', name: text.actions.clear_lane },
        { kind: 'action', id: 'honk', name: text.actions.honk },
      ]
    },
    layers: (): ModuleLayer[] => (['damageables', 'zones', 'axes'] as const).map((id) => ({ id, name: text.layers[id], default: false })),
    metrics: (): ModuleMetric[] => [
      { id: 'vehicles', name: text.metrics.vehicles, read: () => placed.size },
      { id: 'triangles', name: text.metrics.triangles, read: () => count().triangles },
      { id: 'draw_calls', name: text.metrics.draw_calls, read: () => count().drawCalls },
      { id: 'size_error_mm', name: text.metrics.size_error_mm, unit: 'mm', read: sizeError },
      { id: 'metal', name: text.metrics.metal, read: () => boxesOf('metal') },
      { id: 'glass', name: text.metrics.glass, read: () => boxesOf('glass') },
      { id: 'rubber', name: text.metrics.rubber, read: () => boxesOf('rubber') },
      { id: 'fuel', name: text.metrics.fuel, read: () => boxesOf('fuel') },
      { id: 'speed', name: text.metrics.speed, unit: 'km/h', digits: 0, read: () => Math.round(Math.abs(lane?.speed() ?? 0) * 3.6) },
      { id: 'lane', name: text.metrics.lane, unit: 'm', digits: 1, read: () => lane?.distance() ?? 0 },
    ],
    scenarios: (): ModuleScenario<VehiclesContext>[] => createScenarios({ text, locale }),
    attach(lent) {
      host = lent
      three = lent.THREE as Three
      const stopChange = lent.bench?.onChange(onChange)
      const stopFrame = lent.onFrame(frame)
      // the vehicles on the floor have their drawn colliders in the engine's world already: only the car on the lane, which no object holds, needs a body of its own
      const stopBlocker = lent.addBlocker?.(blocked, () => (lane ? footprintSolid(lane.group, laneFootprint, lane.car.height) : []))
      const stopCrease = lent.defer?.(creaseQueue.deferredQueue(), DEFERRED_PRIORITY[DEFERRED_QUEUE_ID.VEHICLE_CREASE])
      const stopLodBatch = lent.defer?.(lodQueue.deferredQueue(), DEFERRED_PRIORITY[DEFERRED_QUEUE_ID.VEHICLE_LOD_BATCH])
      if (isRenderPools(lent.pools)) lent.pools.materials.register('vehicles.cracked-glass', () => crackedGlassMaterial(three!, new three!.DataTexture(new Uint8Array(4), 1, 1)))
      // the trunk's carpet is the one lit material drawn from inside (`BackSide`): its program links here, not in the frame a blast tears the first lid off
      if (isRenderPools(lent.pools)) lent.pools.materials.register('vehicles.trunk-carpet', () => trunkCarpetMaterial(three!))
      // the engine loop and the horn live in the library bank of game-audio, which the room's engine does not carry on its own
      lent.audio?.register?.(LIBRARY_BANK)
      lent.audio?.register?.(VEHICLE_SOUND_BANK)
      // the recordings of the car (when the game has them) decode now, so the first door opened or engine started is already the file
      lent.audio?.preload?.(VEHICLE_PRELOAD_SOUNDS)
      return () => {
        stopChange?.()
        stopFrame()
        stopBlocker?.()
        stopCrease?.()
        stopLodBatch?.()
        for (const car of physicalCars) car.dispose()
        physicalCars.clear()
        runOverLink?.dispose()
        runOverLink = undefined
        cabins.clear(effects())
        rainCovers.clear()
        clearHelpers()
        clearLane()
        host = null
      }
    },
  }
}

/** What `loadVehiclesTestModule` needs of a room: `TestRoom.loadModule` has it. */
export type ModuleRoomLike = { loadModule(module: never): unknown }

/**
 * Loads the vehicles module into a room. The door, hood and trunk clips of the items are computed when the room reads the items, before the module is lent the room's three.js
 * (`attach`), so this first lends an empty module to learn the namespace and then loads the real one with it. Pass `three` to skip that.
 */
export function loadVehiclesTestModule<Room extends ModuleRoomLike>(room: Room, options: VehiclesTestOptions = {}): ReturnType<Room['loadModule']> {
  return room.loadModule(createVehiclesTestModule({ ...options, three: learnThree(room, options) }) as never) as ReturnType<Room['loadModule']>
}

/** The three.js namespace the items are built with: the one given, or the room's, learned by lending it an empty module. */
function learnThree(room: ModuleRoomLike, options: VehiclesTestOptions): unknown {
  let three = options.three
  if (!three) {
    room.loadModule({ id: 'vehicles_probe', name: 'Vehicles probe', group: 'Vehicles', items: () => [], attach: (lent: ModuleHost) => { three = lent.THREE; return () => undefined } } as never)
  }
  return three
}

/** What `loadVehiclesTestModuleAsync` needs of a room: `TestRoom.loadModuleAsync` has it. */
export type AsyncModuleRoomLike<TReport> = ModuleRoomLike & { loadModuleAsync(module: never, between: (itemId: string) => Promise<void>): Promise<TReport> }

/**
 * `loadVehiclesTestModule` a vehicle at a time: building and checking a vehicle takes a while (the fleet's eight and two wrecks, seconds in all), so `between(itemId)` is
 * awaited before each one and the page paints and moves its bar instead of freezing.
 */
export function loadVehiclesTestModuleAsync<TReport>(room: AsyncModuleRoomLike<TReport>, between: (itemId: string) => Promise<void>, options: VehiclesTestOptions = {}): Promise<TReport> {
  return room.loadModuleAsync(createVehiclesTestModule({ ...options, three: learnThree(room, options) }) as never, between)
}

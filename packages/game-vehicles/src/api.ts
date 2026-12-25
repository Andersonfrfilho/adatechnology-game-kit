/**
 * Public types of `@adatechnology/game-vehicles`.
 * three.js objects are typed `any` on purpose: the host passes its own `THREE` namespace at runtime, so the package does not bind to one version.
 */
import type { LidSeamPoint } from './destructible/lid-opening'
import type { Group, Matrix4, Mesh, Object3D, Vector3 } from './three-types'

import type { DoorOpening, SeatSpace } from '@adatechnology/game-contracts'

import type { LodSettings } from './lod'
import type { ZoneBox } from './zone-core'
import type { BuildContext } from './types'
import type { ParticleEffects } from './routed-particles'
import type { DamageableKind, DamageableMaterial, DamageableSide } from './damageables'
import type { LocaleStrings, PartialLocaleStrings, Translate } from './locale'
import type { StrayLamp } from './stray-lamps'

/** A three.js `Vector3`, `Object3D`, `Mesh`, ... of the host's `THREE`. */
export type ThreeObject = any
/** A three.js `Vector3` of the host's `THREE`. */
export type ThreeVector = any

export type BuildState = 'intact' | 'damaged' | 'modified'

/** Index of a damage band: 0 intact, 1 scratched, 2 dented, 3 destroyed, 4 torn off. */
export type BandIndex = 0 | 1 | 2 | 3 | 4

export type BandId = 'intact' | 'scratched' | 'dented' | 'destroyed' | 'torn_off'

export interface Band {
  id: BandId
  /** Display name (from the locale). */
  name: string
  /** Lowest health that still belongs to the band. */
  min: number
  /** Health a button/scenario uses to put a zone in this band. */
  health: number
  /** CSS colour used by the UI widgets. */
  color: string
}

/** Where a vehicle is built: the context returned by {@link VehicleKit.build}, with the builders of {@link BuildContext}. */
export type VehicleContext = BuildContext & VehicleContextFields

/** The fields of a built vehicle's context. */
export interface VehicleContextFields {
  /** Add this to the scene. */
  root: ThreeObject
  /** The vehicle itself (a child of `root`); zones, parts and meshes live here. */
  vehicle: ThreeObject
  key: string
  state: BuildState
  spec: VehicleSpec
  meta: VehicleMeta
  zones: DamageZone[]
  zoneState: ZoneState
  /** The scenario the vehicle was built in (`kit.build(key, state, { scenario })`), so a rebuild keeps it. */
  scenario?: string
  /** Deterministic random generator seeded from the vehicle key and state. */
  rand: () => number
  /**
   * Set by a host whose physics engine owns the vehicle's body: the tank blast hands it the upward impulse (N·s) and the point it acts at, both in the vehicle's space, and the kit
   * does not fly the drawing itself (the body carries it). Unset, the kit flies the vehicle ballistically with the same speed and turn.
   */
  onBlastImpulse?: (impulse: [number, number, number], point: [number, number, number]) => void
  parts: VehiclePart[]
  /** Measured seat spaces in vehicle local coordinates (Spec 012 R5). */
  seats: SeatSpace[]
  /** Measured door and hatch openings in vehicle local coordinates (Spec 012 R5). */
  doors: DoorOpening[]
  log: unknown[]
  zoneErrors?: string[]
  [key: string]: any
}

export interface VehicleMeta {
  kind?: 'car' | 'bike' | 'truck' | 'bus' | 'tank' | 'boat' | 'plane' | 'heli' | string
  /** x of the front / rear of the bounding body (+x is forward). */
  front?: number
  rear?: number
  length?: number
  width?: number
  /** Ground clearance and height of the body above it. */
  clearance?: number
  /** The seam the model draws around its trunk lid or tailgate (`K.lid`): points on the rear face (`y`, `z`) and on the top of the trunk (`x`, `z`, `top`). The leaf that opens is cut by it. */
  lidSeam?: readonly LidSeamPoint[]
  /** The open cargo bed of a pickup: inner front and rear walls and the floor. */
  bed?: { x0: number; x1: number; y: number }
  bodyHeight?: number
  belt?: number
  top?: number
  /** Optional text for the body zone label; `bodyKind: 'box'` makes the single body zone a box. */
  bodyLabel?: string
  bodyKind?: 'box' | 'body'
  exhaust?: ThreeVector | false
  exhaustDir?: ThreeVector
  /**
   * Replaces the default armour (state `modified`). A few fleet vehicles write their protection level here as text (`'III'`) while they
   * build and set the builder afterwards.
   */
  armor?: ((c: VehicleContext, kit: VehicleKit) => void) | string
  [key: string]: any
}

export interface VehicleSpec {
  /** Unique id of the vehicle. */
  key: string
  /** Seeds the random streams (look and damage) instead of `key`. Lets a vehicle be renamed without changing how it looks. */
  seedKey?: string
  /** Display name. */
  name?: string
  /** Fleet group (see `configure({ groups })`). */
  group?: string
  /** Fuel id (a key of `configure({ fuels })`) or `'electric'` / `'none'`. */
  fuel?: string
  build?: BuildFunction
  /** What the headlights' lenses are made of (default `polycarbonate`, the lens of cars since the 1990s; `glass` on older ones): glass shatters, polycarbonate cracks. */
  headlightLens?: HeadlightLens
  [key: string]: any
}

export type HeadlightLens = 'glass' | 'polycarbonate'

/** Builds the geometry of a vehicle into the context. */
export type BuildFunction = (c: VehicleContext, kit: VehicleKit) => void

export interface VehiclePart {
  kind: string
  label: string
  key?: string
  pos: ThreeVector
  [key: string]: any
}

/** A part label: a plain string, or a locale key (`parts.<key>`) with an optional text override. */
export type PartLabel = string | { key: string; label?: string }

/** A mesh the rollover rests on, with its matrix into the vehicle frame (`rollMeshes`). */
export interface RollMesh {
  o: Mesh
  M: Matrix4
}

/** A rollover in progress (`kit.roll`): time and duration, side, the support hull S ([y, z]), the contact point and the fall target. */
export interface RollState {
  t: number
  dur: number
  s: number
  S: number[][]
  last: number
  cz: number
  target: number
  x: number
  L: number
  bounce: number
  cen: number[]
  hitAt: readonly number[] | null
  hits: number
  thin: RollMesh[]
  y0: number
  /** State a plugin keeps on the rollover (the fleet's military group marks its own handling). */
  [extra: string]: unknown
}

/** A part thrown by an explosion (`fling`): its holder, linear and angular velocity, radius, whether it landed and how long it keeps burning. */
export interface FlyingPiece {
  o: Group
  v: Vector3
  w: Vector3
  r: number
  landed: boolean
  trail: number
}

/** A part turning on its own every frame (a wheel, a rotor, a propeller): `v` radians per second about `axis`, slowing by `decay` per second. */
export interface VehicleSpin {
  o: Object3D
  axis: 'x' | 'y' | 'z'
  v: number
  decay?: number
  /** a road wheel, turned by the vehicle's speed */
  track?: boolean
  /** a per-frame hook disguised as a spin (its `o.rotation` getter runs code), not a real part */
  hook?: boolean
}

/** A continuous source of smoke or fire (`kit.addEmitter`): where (`c.vehicle`, or the vehicle world with `world`), how many puffs a second. */
export interface VehicleEmitter {
  p: Vector3
  kind: string
  world: boolean
  rate: number
  acc: number
  s: number
  dir: Vector3 | null
  gap: number
  /** How wrecked the source is (0 intact, 1 wrecked): smoke thickens with it (`smokeRate` of `engine-smoke.ts`). */
  damage?: () => number
  /** Seconds of fuel left: the source dies down and ends when it is spent (`burnShare`). Absent: it gives off for as long as who made it leaves it. */
  left?: number
}

/** A lamp the kit drew (`c.lights`): its group, the lens and the inner meshes (bulb, reflector), its tint and what happened to it. */
export interface VehicleLamp {
  group: ThreeObject | null
  lens: ThreeObject[]
  inner: ThreeObject[]
  kind: string
  tint: string
  /** broken; `'gone'` once the whole unit came off */
  broken: boolean | 'gone'
  cracked?: boolean
  dark?: boolean
  /** The additive halo sprites of the lamp, hidden when it breaks. */
  halo?: ThreeObject[]
  [extra: string]: unknown
}

/** A damage zone of a built vehicle. */
export interface DamageZone {
  id: string
  /** Display name. */
  name: string
  /** Relative weight in the overall health. */
  weight: number
  /** Health (0..100) when the zone is untouched. */
  health: number
  band: number
  internal?: boolean
  /** The objects of the vehicle the zone holds (resolved when the zones are derived). */
  owned: ThreeObject[]
  /** The lamps, panes and wheels the zone holds. */
  lights: VehicleLamp[]
  /** The lamps drawn outside the kit's lamp units (fog bulbs, lit strips in a bumper), each breakable on its own (`stray-lamps.ts`). */
  strayLamps?: StrayLamp[]
  glass: ThreeObject[]
  wheels: ThreeObject[]
  tags: string[]
  /** `[xMin, xMax, zMin, zMax]` rectangle on the top-down damage map. */
  map: [number, number, number, number]
  /** The zone's box in `c.vehicle` coordinates. */
  box: ZoneBox
  /** Overrides the id used to seed the random damage (keeps the output of an earlier pack identical). */
  seedId?: string
  /** What the zone is (`panel`, `door`, `glass`, `light`, `wheel`, `internal`...). */
  type: string
  /** The internal system an internal zone stands for (`engine`, `fuel_tank`, `underbody`...). */
  sub?: string
  /** The effects key (sounds, labels) when it differs from the id. */
  fxKey?: string
  [key: string]: any
}

/** Health per zone id (0..100) and scenario flags. */
export interface ZoneState {
  health: Record<string, number>
  flags: Record<string, boolean>
}

/** The zone-state argument of `kit.build`: a `ZoneState` plus an optional scenario to compute on the vehicle being built. */
export interface BuildZoneState extends Partial<ZoneState> {
  /** Id or name of a registered scenario (e.g. the fleet's `burnt`); explicit `health` / `flags` override its result. */
  scenario?: string
}

export interface ScenarioResult {
  health: Record<string, number>
  flags: Record<string, boolean>
  scenario: string
}

/** The object a scenario's `zone` / `init` callbacks receive. */
export interface ScenarioContext {
  c: VehicleContext
  meta: VehicleMeta
  front: number
  rear: number
  length: number
  width: number
  clearance: number
  top: number
  /** Deterministic random in [0, 1). */
  rand: () => number
  /** Stores the health (0..100, rounded) of a zone. */
  set(zone: DamageZone, health: number): void
  flags: Record<string, boolean>
  health: Record<string, number>
  /** Body types that count as bodywork (`panel`, `door`, `roof`, `lid`, `hood`, `bumper`). */
  bodyTypes: Record<string, number>
  clamp(v: number, lo: number, hi: number): number
  /** Centre of the zone being visited. */
  center: ThreeVector | null
  /** True when the zone being visited is a windshield. */
  isWindshield: boolean
  /** Scratch space: `init` can store values here for `zone` to read. */
  [key: string]: any
}

export interface ScenarioDefinition {
  id: string
  /** Seeds the random stream of the scenario instead of `id`. Lets a scenario be renamed without changing its result. */
  seedId?: string
  /** Display name. */
  name: string
  init?(x: ScenarioContext): void
  zone(zone: DamageZone, x: ScenarioContext): void
}

/** Visual effect of a scenario flag (`flipped`, `burnt`, `abandoned` or a plugin's own). */
export interface FlagEffect {
  /** Lower runs first (default 50). */
  order?: number
  /** Run the settle step after applying (default true). */
  settle?: boolean
  apply(c: VehicleContext, flags: Record<string, boolean>, kit: VehicleKit): void
}

export interface FluidDefinition {
  fresh?: string
  dry?: string
  /** Seconds until dry. */
  dryTime?: number
  roughFresh?: number
  roughDry?: number
  metalFresh?: number
  metalDry?: number
  /** Wipers and rain remove it while fresh. */
  wipeable?: boolean
  /** Fully custom fluid: return `true` to remove it. */
  update?(c: VehicleContext, fluid: any, dt: number, index: number): boolean | void
  [key: string]: any
}

export interface ZoneEffect {
  [key: string]: any
}

export interface BandOverride {
  name?: string
  color?: string
  min?: number
  health?: number
}

/** Text overrides. Anything left out comes from the locale. */
export interface KitTexts {
  /** Placeholder for the party that caused a damage (`{who}` in zone texts). */
  who?: string
  /** Text when a zone has no visible effect. */
  noEffect?: string
  plate?: string
  /** Overrides of the `ui.*` locale strings. */
  ui?: Record<string, string>
}

/** Everything a content pack can set; also accepted by `createVehicleKit`. */
export interface KitConfiguration {
  bands?: BandOverride[]
  zoneEffects?: Record<string, ZoneEffect | ((z: DamageZone, health: number) => unknown)>
  partEffects?: Record<string, string>
  scenarios?: ScenarioDefinition[]
  flagEffects?: Record<string, FlagEffect>
  fluids?: Record<string, FluidDefinition>
  /** Fuel id to its definition (flammability, colour, label, ...). */
  fuels?: Record<string, any>
  groups?: string[]
  waterGroups?: Record<string, any>
  palette?: { rust?: string | number }
  plate?: string
  texts?: KitTexts
  /** Fluid type of the stain an impact leaves (null: none). */
  impactStain?: string | null
  defaultSplat?: string
  defaultGroup?: string
  /** Scenario applied to a `'damaged'` build when no zone state is given. */
  damagedScenario?: string | null
}

/** The live configuration of a kit (what `configure` has set so far). */
export interface ResolvedConfiguration {
  defaultGroup: string
  plate: string
  defaultSplat: string
  impactStain: string | null
  damagedScenario: string | null
  texts: KitTexts & { who: string; noEffect: string }
}

export interface Plugin {
  name?: string
  configure?: KitConfiguration
  install?(kit: VehicleKit): void
}

export interface BuildOptions {
  /** Build this vehicle in light mode (fewer triangles; interiors tagged `skipLite`). */
  lod?: boolean
}

export interface Damageable {
  material: DamageableMaterial
  /** Id of the zone. */
  zone: string
  /** `door`, `hood`, `lid`, `bumper`, `window`, `windshield`, `headlight`, `taillight`, `wheel`, `fuel_tank`. */
  part: string
  side: DamageableSide
  /** A `THREE.Box3`. */
  box: ThreeObject
}

export interface VehicleKitOptions extends KitConfiguration {
  /** The three.js namespace (`import * as THREE from 'three'` or `window.THREE`). */
  THREE: any
  /** Light mode settings (every number of `defaultLodSettings` can be overridden). */
  lod?: Partial<LodSettings>
  /** A registered locale code (`'en'`, `'pt-BR'`), or a partial string table overriding English. Default `'en'`. */
  locale?: string | PartialLocaleStrings
  /** Document used for canvas textures and the UI. Defaults to the global `document`. */
  document?: Document
  /**
   * Where the material of every smoke, fire and dust puff comes from and goes back to: puffs change their own material every frame (opacity, rotation, dissolve), so each keeps one, but
   * handing them to the host's pool keeps the shader program linked when the last puff dies. Without it each puff makes and disposes its own (deprecated, removed in the next major).
   */
  particleMaterials?: ParticleMaterials
  /**
   * The host's effects world, read at each puff (the host attaches after the first build). With one, smoke, fire and dust go through it and its one budget; without one the kit draws its own
   * sprites with their own cap (deprecated, removed in the next major).
   */
  effects?: () => ParticleEffects | undefined
  plugins?: Plugin[]
}

/** What the host's material pool (`MaterialPool` of `@adatechnology/game-render-three`) lends the particles: a structural type, because this package does not depend on the render layer. */
export interface ParticleMaterials {
  /** Makes (with `build`) a material the caller owns and changes per frame. */
  own<TMaterial>(build: () => TMaterial): TMaterial
  /** Gives it back: the first of its program family is kept alive, the others are disposed. */
  release(material: unknown): void
}

export interface ImpactOptions {
  /** Do not leave a stain. */
  noStain?: boolean
  /** No sparks, scrap or splashes. */
  noFx?: boolean
  /** Deepest dent in metres (the default comes from the width and the force). */
  maxDepth?: number
  [key: string]: any
}

export interface SplatOptions {
  fluid?: string
  glass?: boolean
  obj?: ThreeObject
}

export interface ExplodeOptions {
  /** Explode immediately. */
  now?: boolean
  /** Seconds of fire before the blast (default 3..8 at random). */
  delay?: number
  /** Skip playing the 3D blast effect in `detonate` (used when the destructible layer already emitted `explode` to the host). */
  skipBlastEffect?: boolean
  /** Joules of the tank blast that throws the body up; without it the vehicle's own model says (0 for a diesel, electric or tankless one: no lift). */
  energy?: number
  /** Kilograms of the body thrown; without it the sum of the model's parts. */
  mass?: number
  /** Middle of the tank in the vehicle's space, where the wave starts. */
  tank?: [number, number, number]
}

export interface OverallHealth {
  health: number
  band: number
  name: string
}

export interface ZoneDamageEntry {
  id: string
  name: string
  damage: number
}

/** What `zoneDamageAt` returns: the id of the zone hit and the damage it spread to every zone near the point. */
export interface ZoneDamageResult {
  main: string | null
  list: ZoneDamageEntry[]
}

export interface DamageMapOptions {
  /** Id of the selected zone. */
  selected?: string
  onSelect?(zoneId: string): void
}

export interface UiHelpers {
  damageMap(host: HTMLElement, c: VehicleContext, o?: DamageMapOptions): SVGElement | null
  bandButtons(host: HTMLElement, onPick?: (health: number, band: number) => void): HTMLButtonElement[]
  legend(host: HTMLElement): void
  healthBar(els: { text?: HTMLElement; bar?: HTMLElement }, c: VehicleContext): OverallHealth
  scenarioButtons(host: HTMLElement, onRun: (id: string) => void): HTMLButtonElement[]
  zoneLabel(z: DamageZone): string
  bandRange(i: number): string
  css(): string
  injectStyles(): void
}

/** Helpers for plugins that implement their own flag effects. */
export interface KitInternals {
  rng(seed: number): () => number
  strHash(text: string): number
  zonesOf(c: VehicleContext): DamageZone[]
  [key: string]: any
}

/** Low-level builders of the engine; see the JSDoc of each. They take and return three.js objects. */
type Builder = (...args: any[]) => any

export interface VehicleKit {
  readonly THREE: any
  /** The light mode settings (live: change a number and the next build uses it). */
  readonly lod: LodSettings
  /** Zone type to material and part of `damageables`; add or replace entries. */
  readonly damageableKinds: Record<string, DamageableKind>
  /** Translated strings in use. */
  readonly strings: LocaleStrings
  /** Looks up a locale key (`'zones.hood'`) and fills variables. */
  readonly t: Translate
  readonly bands: Band[]
  readonly fleet: VehicleSpec[]
  readonly scenarios: ScenarioDefinition[]
  readonly plugins: string[]
  readonly fluidTypes: Record<string, FluidDefinition>
  readonly flagEffects: Record<string, FlagEffect>
  readonly fuels: Record<string, any>
  readonly groups: string[]
  readonly config: ResolvedConfiguration
  readonly internals: KitInternals
  readonly ui: UiHelpers

  /* registry */
  register(spec: VehicleSpec, build: BuildFunction): VehicleSpec
  find(key: string): VehicleSpec | null
  configure(options: KitConfiguration): VehicleKit
  /**
   * Registers a locale table (any top-level key, so a content pack can add its own) and refreshes the strings of this kit,
   * which keeps the locale it was created with. English is the fallback for every locale.
   */
  registerLocale(code: string, strings: Record<string, any>): VehicleKit
  /**
   * Registers the original (pre-rename) text of zone ids and glass labels, which keeps the random damage of a renamed zone or
   * pane unchanged. `zones`: new zone id to original id; `glassLabels`: glass part key to original label. Shared by every kit.
   */
  registerLegacySeeds(tables: { zones?: Record<string, string>; glassLabels?: Record<string, string> }): void
  plugin(plugin: Plugin): VehicleKit
  scenario(def: ScenarioDefinition): ScenarioDefinition
  defineFluid(key: string, def: FluidDefinition): FluidDefinition
  on(event: string, fn: (...args: any[]) => void): VehicleKit
  hook(event: string, ...args: any[]): void

  /* build and lifecycle */
  build(key: string, state?: BuildState, zoneState?: BuildZoneState, options?: BuildOptions): VehicleContext
  /** The damageable parts of a built vehicle as boxes (optionally in the frame of `matrix`). */
  damageables(c: VehicleContext, matrix?: ThreeObject): Damageable[]
  dispose(c: VehicleContext): void
  /** Advances particles, fluids, hood, blast and rollover animations by `dt` seconds. */
  tick(c: VehicleContext, dt: number): void
  /** The parts `tick` turns on their own (rotors, propellers, radar), not the road wheels nor the per-frame hooks: the caller may set their `v`. */
  spinners(c: VehicleContext): VehicleSpin[]
  /** Runs `sec` seconds of `tick` in one go. */
  settle(c: VehicleContext, sec: number): void
  defaultDamage(c: VehicleContext): void

  /* zones and damage */
  bandOf(health: number): BandIndex
  zonesOf(c: VehicleContext): DamageZone[]
  applyZones(c: VehicleContext, state: Partial<ZoneState>): void
  zoneScenario(c: VehicleContext, idOrName: string): ScenarioResult
  zoneOverall(c: VehicleContext): OverallHealth
  zoneAt(c: VehicleContext, point: ThreeVector, object?: ThreeObject): DamageZone | null
  zoneDamageAt(c: VehicleContext, point: ThreeVector, dir: ThreeVector, force: number, object?: ThreeObject): ZoneDamageResult
  /** Point and direction of an impact on one side (`front`, `rear`, `left` or `right`), in vehicle coordinates. */
  zonePoint(c: VehicleContext, side: 'front' | 'rear' | 'left' | 'right' | string): { p: Vector3; dir: Vector3 }
  zoneImpact(c: VehicleContext, side: 'front' | 'rear' | 'left' | 'right' | string, force: number): unknown
  impact(c: VehicleContext, point: ThreeVector, dir: ThreeVector, force: number, options?: ImpactOptions): unknown[]
  splat(
    c: VehicleContext,
    point: ThreeVector,
    normal: ThreeVector,
    radius: number,
    options?: SplatOptions,
  ): { grp: ThreeObject; [key: string]: any }
  explode(c: VehicleContext, options?: ExplodeOptions): number | false
  blastDamage(c: VehicleContext, amount: number): 'fire' | 'explosion' | null
  roll(c: VehicleContext, side?: number): boolean
  applyArmor(c: VehicleContext): void

  /* particles */
  spawn: Builder
  burst: Builder
  addEmitter: Builder

  /* everything else the content packs may need to compose vehicles (shells, glass, lights, wheels, ...) */
  readonly geo: Record<string, Builder>
  readonly materials: Record<string, any>
  [builder: string]: any
}

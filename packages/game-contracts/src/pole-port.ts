import type { DestructibleSpec, JointKind, MaterialId, PartSolid, Reinforcement, Vec3 } from './destruction'

/** Placement of a pole or tower in world space before or during promotion to active destruction. */
export interface PoleTransform {
  readonly position: Vec3
  readonly rotationY?: number
}

/** Structural role of a pole/tower sub-part before mapping into `DestructibleSpec` (`truss` maps to structural truss handling). */
export type PoleStructuralKind = 'foundation' | 'column' | 'beam' | 'truss' | 'equipment' | 'insulator' | 'lens' | 'fabric'

/** Metadata attached to each part of a unified pole assembly (`buildPoleAssembly`), shared by instancing and destruction. */
export interface PoleAssemblyPartMeta {
  readonly id: string
  readonly material: MaterialId
  readonly structuralKind: PoleStructuralKind
  readonly jointKind: JointKind
  readonly parentId?: string
  readonly tears?: boolean
  readonly reinforcement?: Reinforcement
  readonly thickness?: number
  readonly grain?: 'x' | 'y' | 'z'
  readonly solids?: readonly PartSolid[]
}

/** Canonical assembly specification produced once per pole/tower so Tier 0 and Tier 1 share geometry, solids and materials. */
export interface PoleAssemblySpec {
  readonly poleId: string
  readonly specId: string
  readonly parts: readonly PoleAssemblyPartMeta[]
  readonly destructible: DestructibleSpec
}

/** Handle returned when a Tier 0 pole/tower is promoted to an active destruction/physics body. */
export interface BoundPoleHandle {
  readonly id: string
  readonly partIds: readonly string[]
}

export type PoleBrokenEventKind = 'broken' | 'yield' | 'severed' | 'torn'

/** Structural/failure event emitted by a promoted pole/tower back to the network & cable manager. */
export interface PoleBrokenEvent {
  readonly poleId: string
  readonly partId: string
  readonly kind: PoleBrokenEventKind
  readonly point?: Vec3
}

/** Parameters to promote an instanced pole/tower into an active destructible body. */
export interface SpawnPoleParams {
  readonly poleId: string
  readonly spec: DestructibleSpec
  readonly transform: PoleTransform
  readonly visualRoot?: unknown
  /** The pole enters the world with its drawing left as it is: called at the world's first event of it (or `show`), before the host draws `visualRoot` in its place. */
  readonly onFirstTouch?: () => void
}

/** A blast that reached the pole's place: where it went off, its energy (after the confinement the world gave it) and the radius the world spread it over. */
export interface PoleBlast {
  readonly point: Vec3
  readonly energy: number
  readonly radius: number
}

/**
 * Port implemented by the composition layer (`game-kit-scene`) over `game-destruction` + `game-destruction-three` + `game-physics`,
 * allowing `game-urban-three` to promote poles on demand without importing another domain adapter.
 */
export interface PoleDestructionPort {
  spawnPole(params: SpawnPoleParams): BoundPoleHandle | null
  applyImpulse(handle: BoundPoleHandle, partId: string, impulse: Vec3, worldPoint: Vec3): void
  readPartWorldPoint(handle: BoundPoleHandle, partId: string, localPoint: Vec3, out: [number, number, number]): boolean
  isSleeping(handle: BoundPoleHandle): boolean
  onEvent(handle: BoundPoleHandle, listener: (event: PoleBrokenEvent) => void): () => void
  dispose(handle: BoundPoleHandle): void
  /** The pole stood where a blast went off before it was a body of the world: it gets the same explosive hit the rest of the map got, at the blast's own point and energy. */
  applyBlast?(handle: BoundPoleHandle, blast: PoleBlast): void
  /** A pole spawned waiting (`SpawnPoleParams.onFirstTouch`) is drawn by its own object now: what the world's first event does, asked by the host. */
  show?(handle: BoundPoleHandle): void
}

/** Sink receiving live power outage transitions from aerial, underground and transformer/substation failures. */
export interface PowerGridControl {
  setLotGrid(lotId: string, powered: boolean): void
  setLampPowered?(lampId: string, powered: boolean): void
  setSignalPowered?(signalId: string, powered: boolean): void
  setCctvPowered?(cctvId: string, powered: boolean): void
}

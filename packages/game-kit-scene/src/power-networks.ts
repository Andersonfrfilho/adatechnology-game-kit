import type * as THREE_NS from 'three'

import type { BoundPoleHandle, DestructionEvent, PoleBlast, PoleBrokenEvent, PoleBrokenEventKind, PoleDestructionPort, PowerGridControl, UtilityConnection, Vec3 } from '@adatechnology/game-contracts'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { ModularSupportSpec } from '@adatechnology/game-urban'
import { createPowerNetworkRuntime } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks, PowerNetworkRuntime, PowerOutageDiff } from '@adatechnology/game-urban/networks'
import { createEquipmentController, createPolePromotionManager } from '@adatechnology/game-urban-three'
import type { DrawnNetworks, EquipmentController, EquipmentControllerOptions, PolePromotionManager, PolePromotionOptions, StreetLeaksParams, StreetPowerGrid } from '@adatechnology/game-urban-three'

type Three = typeof THREE_NS

/** A drawn part of a promoted pole: its mesh, and the way back from where the mesh is now to the pole's own frame as it stood (the inverse of the mesh in the pole's frame at rest). */
type PartPose = { readonly mesh: THREE_NS.Object3D; readonly toRest: THREE_NS.Matrix4 }

type SpawnedPole = {
  readonly poleId: string
  readonly handle: BoundPoleHandle
  readonly root: THREE_NS.Object3D | null
  readonly parts: ReadonlyMap<string, PartPose>
  /** The same parts as an array, walked each step without an iterator. */
  readonly partList: readonly PartPose[]
  /** The joints that tear (`JointSpec.tears`): the wire clipped to a pole lets go of it, the rest breaks. */
  readonly tears: ReadonlySet<string>
  /** The world objects the pole is now: its own id, then the pieces split off it that the world has told of (`adopt`). */
  readonly objectIds: string[]
  /** The drawing still waits for the first touch (`SpawnPoleParams.onFirstTouch`). */
  waiting: (() => void) | undefined
  readonly listeners: Set<(event: PoleBrokenEvent) => void>
}

/** What the port needs of a world: the destruction world and the renderer that draws and moves it (a `KitWorld`, or any host that has the two). */
export type PoleWorldHost = {
  readonly destruction: {
    readonly world: KitWorld['destruction']['world']
    readonly renderer: Pick<KitWorld['destruction']['renderer'], 'bind' | 'release' | 'piece' | 'impulse'>
  }
}

export type KitPoleDestructionPort = PoleDestructionPort & {
  /**
   * Whether the renderer draws the pole as an object of its own now (its first touch came, `SpawnPoleParams.onFirstTouch`): from then on it collides by the solids of its
   * drawn parts, a piece cut off it by its own, and no box of the host may stand in for it. False for a pole still drawn by the instances, and for an id it did not spawn.
   */
  isDrawn(objectId: string): boolean
  /** Stops hearing the world and takes every pole it spawned out of it. */
  close(): void
}

/**
 * `PoleDestructionPort` over the kit's world (`KitWorld.destruction`: the destruction world, its renderer and the Jolt bodies the renderer gives the pieces), so game-urban-three
 * promotes a pole without importing game-destruction-three. A promoted pole is an object of the world like a house: anchored by its foundation, broken by the world's own rules
 * and, once a group of it comes loose, a piece of the renderer that the physics moves. Nothing here integrates motion or makes a body of its own.
 */
export function createKitPoleDestructionPort(THREE: Three, world: PoleWorldHost): KitPoleDestructionPort {
  const destructionWorld = world.destruction.world
  const renderer = world.destruction.renderer
  const byObject = new Map<string, SpawnedPole>()
  const byPoleObject = new Map<string, SpawnedPole>()
  const byMesh = new Map<THREE_NS.Object3D, SpawnedPole>()
  const point = new THREE.Vector3()

  const emit = (pole: SpawnedPole, partId: string, kind: PoleBrokenEventKind, at?: Vec3): void => {
    const event: PoleBrokenEvent = { poleId: pole.poleId, partId, kind, ...(at ? { point: at } : {}) }
    for (const listener of pole.listeners) listener(event)
  }

  /** The loose pieces the renderer drew that are none of a pole's: asked once, not at every event of theirs. */
  const strangers = new WeakSet<THREE_NS.Object3D>()
  /**
   * A group that comes off a pole becomes an object of its own (`splitGroups`), drawn by the meshes it took along: the pole it came from is the one whose meshes are in it.
   * Asked at the first event of an object the port does not know.
   */
  const adopt = (objectId: string): SpawnedPole | undefined => {
    const piece = renderer.piece(objectId)
    if (piece === null || strangers.has(piece.root)) return undefined
    for (const child of piece.root.children) {
      const pole = byMesh.get(child)
      if (pole === undefined) continue
      pole.objectIds.push(objectId)
      byObject.set(objectId, pole)
      return pole
    }
    strangers.add(piece.root)
    return undefined
  }

  const draw = (pole: SpawnedPole): void => {
    const shown = pole.waiting
    if (shown === undefined || pole.root === null) return
    pole.waiting = undefined
    shown()
    renderer.bind(pole.handle.id, pole.root)
  }

  const offWorld = destructionWorld.on('*', (event: DestructionEvent) => {
    const pole = byObject.get(event.object) ?? adopt(event.object)
    if (pole === undefined) return
    draw(pole)
    if (event.type === 'fracture') emit(pole, event.part, 'broken', event.point)
    else if (event.type === 'yield') emit(pole, event.part, 'yield', event.point)
    else if (event.type === 'detach') {
      // what came off is the side out of the group that still stands (the first): an insulator that drops is not the crossarm it hung on
      const kind: PoleBrokenEventKind = pole.tears.has(event.joint) ? 'torn' : 'severed'
      const standing = event.groups[0]
      for (const partId of event.parts) if (standing === undefined || !standing.includes(partId)) emit(pole, partId, kind)
    } else if (event.type === 'collapse') for (const partId of event.parts) emit(pole, partId, 'severed')
    else if (event.type === 'destroyed') emit(pole, pole.handle.partIds[0] ?? pole.poleId, 'broken')
  })

  /** The world object that holds the part now: the renderer tags each mesh with it (`userData.destructionObject`) when the part goes to a piece. */
  const objectOf = (pole: SpawnedPole, partId: string): string => {
    const tagged: unknown = pole.parts.get(partId)?.mesh.userData.destructionObject
    return typeof tagged === 'string' ? tagged : pole.handle.id
  }

  const forget = (pole: SpawnedPole): void => {
    for (const id of pole.objectIds) byObject.delete(id)
    for (const part of pole.parts.values()) byMesh.delete(part.mesh)
    byPoleObject.delete(pole.handle.id)
    pole.listeners.clear()
    // the pieces split off it go back into its drawing and out of the world, then the pole itself
    renderer.release(pole.handle.id)
    if (destructionWorld.has(pole.handle.id)) destructionWorld.remove(pole.handle.id)
  }

  return {
    spawnPole({ poleId, spec, transform, visualRoot, onFirstTouch }) {
      const objectId = `net:${poleId}`
      const old = byPoleObject.get(objectId)
      if (old) forget(old)
      const ry = transform.rotationY ?? 0
      destructionWorld.add(spec, { id: objectId, position: [transform.position[0], transform.position[1], transform.position[2]], rotation: [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)] })
      const root = isObject3D(visualRoot) ? visualRoot : null
      const partIds = spec.parts.map((part) => part.id)
      const parts = new Map<string, PartPose>()
      if (root) {
        // each part's mesh in the pole's frame as it stands, before the renderer takes the meshes: where a part is later is where its mesh went
        root.updateMatrixWorld(true)
        const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
        const known = new Set(partIds)
        root.traverse((child) => {
          const id: unknown = child.userData.destructionPart
          if (!(child as THREE_NS.Mesh).isMesh || typeof id !== 'string' || !known.has(id) || parts.has(id)) return
          parts.set(id, { mesh: child, toRest: new THREE.Matrix4().multiplyMatrices(rootInverse, child.matrixWorld).invert() })
        })
        if (onFirstTouch === undefined) renderer.bind(objectId, root)
      }
      const pole: SpawnedPole = {
        poleId,
        handle: { id: objectId, partIds },
        root,
        parts,
        partList: [...parts.values()],
        tears: new Set((spec.joints ?? []).filter((joint) => joint.tears === true).map((joint) => joint.id ?? `${joint.a}~${joint.b}`)),
        objectIds: [objectId],
        waiting: onFirstTouch,
        listeners: new Set(),
      }
      byObject.set(objectId, pole)
      byPoleObject.set(objectId, pole)
      for (const part of parts.values()) byMesh.set(part.mesh, pole)
      return pole.handle
    },

    show(handle) {
      const pole = byPoleObject.get(handle.id)
      if (pole) draw(pole)
    },

    isDrawn(objectId) {
      const pole = byPoleObject.get(objectId)
      return pole !== undefined && pole.root !== null && pole.waiting === undefined
    },

    applyImpulse(handle, partId, impulse, worldPoint) {
      const pole = byPoleObject.get(handle.id)
      if (pole === undefined) return
      const objectId = objectOf(pole, partId)
      // a loose piece takes the impulse in its body
      if (renderer.piece(objectId)) {
        renderer.impulse(objectId, impulse, worldPoint)
        return
      }
      // what still stands takes it as a blow on the part: the energy the impulse would give the part were it free, J² / 2m
      const magnitude = Math.hypot(impulse[0], impulse[1], impulse[2])
      const mass = destructionWorld.part(objectId, partId)?.mass ?? 0
      if (magnitude <= 0 || mass <= 0) return
      destructionWorld.hitPart(objectId, partId, {
        type: 'blunt',
        point: [worldPoint[0], worldPoint[1], worldPoint[2]],
        direction: [impulse[0] / magnitude, impulse[1] / magnitude, impulse[2] / magnitude],
        energy: (magnitude * magnitude) / (2 * mass),
      })
    },

    applyBlast(handle, blast) {
      const pole = byPoleObject.get(handle.id)
      if (pole === undefined) return
      // the explosive hit the rest of the map got: the world spreads it over the parts by their distance from the point
      destructionWorld.hit(pole.handle.id, { type: 'explosive', point: [blast.point[0], blast.point[1], blast.point[2]], energy: blast.energy, radius: blast.radius })
    },

    readPartWorldPoint(handle, partId, localPoint, out) {
      const pole = byPoleObject.get(handle.id)
      if (pole === undefined) return false
      const part = pole.parts.get(partId)
      if (part) {
        part.mesh.updateWorldMatrix(true, false)
        point.set(localPoint[0], localPoint[1], localPoint[2]).applyMatrix4(part.toRest).applyMatrix4(part.mesh.matrixWorld)
      } else if (pole.root) {
        pole.root.updateWorldMatrix(true, false)
        point.set(localPoint[0], localPoint[1], localPoint[2]).applyMatrix4(pole.root.matrixWorld)
      } else return false
      out[0] = point.x
      out[1] = point.y
      out[2] = point.z
      return true
    },

    isSleeping(handle) {
      const pole = byPoleObject.get(handle.id)
      if (pole === undefined) return true
      // asleep when nothing of it moves: what still stands is no body, a piece the renderer drew a part in sleeps as Jolt has it
      for (let index = 0; index < pole.partList.length; index++) {
        const tagged: unknown = pole.partList[index]!.mesh.userData.destructionObject
        const piece = typeof tagged === 'string' ? renderer.piece(tagged) : null
        if (piece && !piece.sleeping) return false
      }
      return true
    },

    onEvent(handle, listener) {
      const pole = byPoleObject.get(handle.id)
      if (pole === undefined) return () => undefined
      pole.listeners.add(listener)
      return () => void pole.listeners.delete(listener)
    },

    dispose(handle) {
      const pole = byPoleObject.get(handle.id)
      if (pole) forget(pole)
    },

    close() {
      offWorld()
      for (const pole of [...byPoleObject.values()]) forget(pole)
    },
  }
}

function isObject3D(value: unknown): value is THREE_NS.Object3D {
  return typeof value === 'object' && value !== null && (value as { isObject3D?: unknown }).isObject3D === true
}

/** What the map's power needs of a world (a `KitWorld` has it): the scene, the destruction world with its renderer, the ground's height and the fixed step. */
export type PowerNetworksHost = PoleWorldHost & {
  readonly view: { readonly scene: THREE_NS.Object3D }
  readonly destruction: PoleWorldHost['destruction'] & { readonly world: Pick<KitWorld['destruction']['world'], 'on'> }
  readonly ground: { at(x: number, z: number): number }
  readonly frame: Pick<KitWorld['frame'], 'add'>
}

export type AttachPowerNetworksParams = {
  readonly THREE: Three
  readonly generated: GeneratedNetworks
  /** The networks as the page drew them (`createUrbanThree(...).drawNetworks`): a promoted pole hides its instances there, and the lamps, signals and cameras show the grid. */
  readonly drawn: DrawnNetworks
  /** The houses: a lot the grid leaves dark loses its supply, and gets it back when every cut that fed it is mended. */
  readonly houses: Pick<StreetLeaksParams['houses'], 'setLotGrid'>
  /** The page's own street lights beyond the drawn networks, when it has them. */
  readonly lamps?: StreetLeaksParams['lamps']
  /** The modular supports by id (`createUrban().modularPoles`), for the poles whose spec is one. */
  readonly modularPoles?: ReadonlyMap<string, ModularSupportSpec>
  /** The service entrances of the houses (`connectionsInWorld`): a drop pulled by a falling pole pulls the house's mast. Default the networks' own. */
  readonly connections?: readonly UtilityConnection[]
  readonly resolveConnectionEndpoint?: PolePromotionOptions['resolveConnectionEndpoint']
  readonly neighborWakePullN?: number
  /** The timing and the phase groups of the traffic signals. */
  readonly signals?: Pick<EquipmentControllerOptions, 'greenSeconds' | 'amberSeconds' | 'allRedSeconds' | 'signalGroups'>
  /**
   * Stands every pole in the world at once, its drawing kept instanced until something touches it: what a page with a handful of poles asks, so a shot stops on them.
   * Default only a blast reaches a pole.
   */
  readonly standPoles?: boolean
  /** Hears every change of who has power, aerial or buried. */
  readonly onPowerDiff?: (diff: PowerOutageDiff) => void
  readonly scene?: THREE_NS.Object3D
}

export type PowerNetworksPack = {
  /** The one state of the grid: aerial spans, insulators, poles, transformers, substations and buried ducts cut in it together. */
  readonly runtime: PowerNetworkRuntime
  readonly promotion: PolePromotionManager
  readonly equipment: EquipmentController
  readonly port: KitPoleDestructionPort
  /** For `attachStreet({ power })` or `createStreetUnderground({ power })`: the ducts a blow cuts are cut in the same grid. */
  readonly grid: StreetPowerGrid
  /** A blast of the host that the world did not tell of (a plain `explode`): the poles it reaches come into the world at the next step and take its hit. */
  blast(blast: PoleBlast): void
  dispose(): void
}

/**
 * The power of a map in one call: the networks' runtime (`PowerNetworkRuntime`) as the one state of the grid, the poles promoted on demand into the kit's world
 * (`createPolePromotionManager` over `createKitPoleDestructionPort`), the traffic signals, cameras and lamps following the grid (`createEquipmentController`), the houses
 * losing and getting back their supply (`houses.setLotGrid`), and the buried ducts of the street cut in the same grid (`grid`, for `attachStreet`). It steps in the world's fixed step.
 */
export function attachPowerNetworks(world: PowerNetworksHost, params: AttachPowerNetworksParams): PowerNetworksPack {
  const { THREE, generated, drawn, houses, lamps, onPowerDiff, scene = world.view.scene } = params
  const runtime = createPowerNetworkRuntime(generated.networks)
  const equipment = createEquipmentController({ networks: generated.networks, drawn, powerRuntime: runtime, ...params.signals })
  const powerGrid: PowerGridControl = {
    setLotGrid: (lot, powered) => void houses.setLotGrid(lot, powered),
    ...(lamps ? { setLampPowered: (lamp: string, powered: boolean) => lamps.setLampsPowered([lamp], powered) } : {}),
  }
  const port = createKitPoleDestructionPort(THREE, world)
  const connections = params.connections ?? generated.connections
  const promotion = createPolePromotionManager(THREE, {
    networks: generated.networks,
    drawn,
    scene,
    destruction: port,
    powerGrid,
    powerRuntime: runtime,
    groundAt: world.ground.at,
    ...(params.modularPoles ? { modularPoles: params.modularPoles } : {}),
    ...(connections ? { connections } : {}),
    ...(params.resolveConnectionEndpoint ? { resolveConnectionEndpoint: params.resolveConnectionEndpoint } : {}),
    ...(params.neighborWakePullN !== undefined ? { neighborWakePullN: params.neighborWakePullN } : {}),
    ...(onPowerDiff ? { onPowerDiff } : {}),
  })
  if (params.standPoles) promotion.standPoles()
  // a cut the street's underground reports: the houses and the page's lamps hear the change here, the drawn lamps, signals and cameras in the next step (`equipment`)
  const apply = (diff: PowerOutageDiff): void => {
    if (!diff.changed) return
    for (const lot of diff.newlyDarkLots) powerGrid.setLotGrid(lot, false)
    for (const lot of diff.newlyRestoredLots) powerGrid.setLotGrid(lot, true)
    if (lamps && diff.newlyDarkLights.length > 0) lamps.setLampsPowered(diff.newlyDarkLights, false)
    if (lamps && diff.newlyRestoredLights.length > 0) lamps.setLampsPowered(diff.newlyRestoredLights, true)
    onPowerDiff?.(diff)
  }
  const grid: StreetPowerGrid = {
    severEdge: (edgeId) => apply(runtime.severEdge(edgeId)),
    mendEdge: (edgeId) => apply(runtime.mendEdge(edgeId)),
  }
  // a blast reaches the poles still drawn as instances: they come into the world at the next step and take the same explosive hit. The world tells of a blast that went
  // off with its shelter or its confinement on (`blast`) and of an explosive part going off (`explode`); a host whose blast tells nothing calls `blast` itself
  const blasts: PoleBlast[] = []
  let isApplying = false
  const queueBlast = (blast: PoleBlast): void => {
    if (!isApplying) blasts.push(blast)
  }
  const offBlast = world.destruction.world.on('blast', (event) => event.type === 'blast' && queueBlast({ point: event.point, energy: event.energy, radius: event.radius }))
  const offExplode = world.destruction.world.on('explode', (event) => event.type === 'explode' && queueBlast({ point: event.point, energy: event.energy, radius: event.radius }))
  const stop = world.frame.add(
    (context) => {
      if (blasts.length > 0) {
        // the hit of a pole is itself a blast of the world: it is not asked again
        isApplying = true
        try {
          for (const blast of blasts.splice(0)) promotion.hitByBlast({ x: blast.point[0], y: blast.point[1], z: blast.point[2], radius: blast.radius, energy: blast.energy })
        } finally {
          isApplying = false
        }
      }
      promotion.step(context.dt)
      equipment.step(context.dt)
    },
    { phase: 'fixedSimulate', order: 610, id: 'kit.powerNetworks' },
  )
  return {
    runtime,
    promotion,
    equipment,
    port,
    grid,
    blast: queueBlast,
    dispose() {
      stop()
      offBlast()
      offExplode()
      promotion.dispose()
      port.close()
    },
  }
}

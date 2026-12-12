// One house lot connected to a short street segment: the plan of a house on a street with a utility network (`street: 'network'`), the networks laid for it by game-urban and
// drawn by game-urban-three, and the house drawn by game-floorplan-three with its padrão post, meter box and conduit as objects of the kit. Planning is pure; drawing needs three.js.
import type * as THREE_NS from 'three'

import type { PoleBrokenEvent, PoleDestructionPort, PowerGridControl, UtilityConnection, Vec3 } from '@adatechnology/game-contracts'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { FloorplanResult } from '@adatechnology/game-floorplan'
import { create as createHouseRenderer } from '@adatechnology/game-floorplan-three'
import type { House, HouseRendererOptions } from '@adatechnology/game-floorplan-three'
import { connectionsInWorld } from '@adatechnology/game-floorplan-structure'
import { serviceDropAnchorOf } from '@adatechnology/game-interactables-household'
import type { CityPlanInput } from '@adatechnology/game-urban'
import { createPolePromotionManager, createUrbanThree } from '@adatechnology/game-urban-three'
import type { DrawnBuried, DrawnNetworks, DrawnSurface, ExternalConnectionEndpoint, PolePromotionManager } from '@adatechnology/game-urban-three'
import { generateNetworks, validateNetworks } from '@adatechnology/game-urban/networks'
import type { GeneratedNetworks, NetworkNode, NetworkViolation } from '@adatechnology/game-urban/networks'

/** The street runs along x at z = 0, 10 m wide with 2.5 m sidewalks; the lot is north of it (smaller z) and its house faces +z, toward the player. */
export const STREET = { axis: 0, width: 10, sidewalk: 2.5, halfLength: 40 } as const
const LOT_RECT = [-6, -32.5, 6, -7.5] as const
const LOT_ID = 'connections_lot'
const TEMPLATE = 'budget_slab_house'
const SEED = 3
const FRONT_TURN = Math.PI

/** The part of the floorplan engine the plan needs (`engine` of game-floorplan with its packs registered). */
export interface PlanEngine {
  generate(template: string, options?: { seed?: number; street?: 'network' | 'own' }): FloorplanResult
}

export interface ConnectedLotPlan {
  readonly plan: FloorplanResult
  readonly placement: { readonly x: number; readonly z: number; readonly ry: number }
  readonly lotRect: readonly [number, number, number, number]
  readonly connections: readonly UtilityConnection[]
  readonly generated: GeneratedNetworks
  readonly violations: readonly NetworkViolation[]
}

/** The plan of the house, where it stands, what it declares and the networks laid for it. */
export function planConnectedLot(engine: PlanEngine): ConnectedLotPlan {
  const plan = engine.generate(TEMPLATE, { seed: SEED, street: 'network' })
  const yard = Math.max(0, -(plan.lot?.rect[1] ?? 0))
  const width = Number(plan.w) || 10
  const [x0, , x1, z1] = LOT_RECT
  const placement = { x: (x0 + x1) / 2 + width / 2, z: z1 - yard, ry: FRONT_TURN }
  const connections = connectionsInWorld({ plan, lot: LOT_ID, placement, kerb: STREET.sidewalk })
  const city: CityPlanInput = {
    id: 'house_connections',
    scale: 'town',
    size: [200, 200],
    districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-100, -100, 100, 100] }],
    lines: [{ id: 'main_street', kind: 'street', width: STREET.width, points: [[-STREET.halfLength, STREET.axis], [STREET.halfLength, STREET.axis]] }],
  }
  const power = connections.find((connection) => connection.network === 'power')
  const avoid = power ? ([[power.at[0] - 1.5, -STREET.width / 2 - STREET.sidewalk, power.at[0] + 1.5, -STREET.width / 2]] as const) : []
  const generated = generateNetworks({ plan: city, lots: [{ id: LOT_ID, rect: LOT_RECT }], seed: SEED, connections, avoid })
  const violations = validateNetworks(generated.networks, { connections: generated.connections, surfaceAt: generated.surfaceAt, frontages: generated.frontages })
  return { plan, placement, lotRect: LOT_RECT, connections, generated, violations }
}

export interface DrawnLot {
  readonly house: House
  readonly networks: DrawnNetworks
  readonly surface: DrawnSurface
  readonly buried: DrawnBuried
  readonly promotion?: PolePromotionManager
  update(dt: number, time: number): void
  dispose(): void
}

export interface DrawLotParams {
  readonly THREE: typeof THREE_NS
  readonly scene: THREE_NS.Object3D
  readonly planned: ConnectedLotPlan
  readonly house: Partial<HouseRendererOptions>
  readonly document?: unknown
  readonly isActive: boolean
}

export interface LotPowerCouplingOptions {
  readonly THREE: typeof THREE_NS
  readonly house: House
  readonly planned: ConnectedLotPlan
  readonly networks: DrawnNetworks
  readonly scene: THREE_NS.Object3D
  readonly destruction: DestructionWorld
  readonly destructionRenderer: NonNullable<HouseRendererOptions['destructionRenderer']>
}

interface LotRendererLike {
  bind(objectId: string, root: THREE_NS.Object3D, options?: { parts?: Record<string, never> }): void
  unbind(objectId: string): void
  release?(objectId: string): string[]
  piece?(objectId: string): { readonly objectId: string; readonly root: THREE_NS.Object3D; readonly sleeping: boolean } | null
  pieces?(): readonly { readonly objectId?: string; readonly root: THREE_NS.Object3D; held: boolean }[]
  impulse?(objectId: string, impulse: Vec3, point?: Vec3): void
}

const PULL_WEAR_IMPULSE = 10

function createLotPoleDestructionPort(THREE: typeof THREE_NS, world: DestructionWorld, renderer: LotRendererLike): PoleDestructionPort {
  const poles = new Map<string, { objectId: string; visualRoot: THREE_NS.Object3D | null; listeners: Set<(event: PoleBrokenEvent) => void>; off: () => void }>()
  const vec = new THREE.Vector3()
  const quat = new THREE.Quaternion()

  return {
    spawnPole({ poleId, spec, transform, visualRoot }) {
      const ry = transform.rotationY ?? 0
      const rotation: [number, number, number, number] = [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)]
      const objectId = world.add(spec, {
        id: `lot_pole:${poleId}`,
        position: [transform.position[0], transform.position[1], transform.position[2]],
        rotation,
      })
      const root = (visualRoot as THREE_NS.Object3D | undefined) ?? null
      if (root) renderer.bind(objectId, root)
      const listeners = new Set<(event: PoleBrokenEvent) => void>()
      const off = world.on('*', (event) => {
        if (event.object !== objectId) return
        if (event.type === 'fracture') {
          for (const fn of listeners) fn({ poleId, partId: event.part, kind: 'broken', ...(event.point ? { point: event.point } : {}) })
        } else if (event.type === 'detach') {
          for (const partId of event.parts) {
            for (const fn of listeners) fn({ poleId, partId, kind: 'torn' })
          }
        } else if (event.type === 'collapse') {
          for (const partId of event.parts) {
            for (const fn of listeners) fn({ poleId, partId, kind: 'severed' })
          }
        }
      })
      poles.set(objectId, { objectId, visualRoot: root, listeners, off })
      return { id: objectId, partIds: spec.parts.map((p) => p.id) }
    },
    applyImpulse(handle, partId, impulse, worldPoint) {
      if (renderer.piece?.(handle.id) && renderer.impulse) {
        renderer.impulse(handle.id, impulse, worldPoint)
        return
      }
      const mag = Math.hypot(impulse[0], impulse[1], impulse[2])
      if (mag >= PULL_WEAR_IMPULSE) {
        world.hitPart(handle.id, partId, {
          type: 'blunt',
          point: worldPoint,
          direction: [impulse[0] / mag, impulse[1] / mag, impulse[2] / mag],
          energy: mag * 4,
          radius: 0.25,
        })
      }
    },
    readPartWorldPoint(handle, _partId, local, out) {
      const entry = poles.get(handle.id)
      if (!entry) return false
      const root = renderer.piece?.(handle.id)?.root ?? entry.visualRoot
      if (root) {
        root.updateMatrixWorld(true)
        vec.set(local[0], local[1], local[2]).applyMatrix4(root.matrixWorld)
        out[0] = vec.x
        out[1] = vec.y
        out[2] = vec.z
        return true
      }
      const st = world.state(handle.id)
      if (!st) return false
      vec.set(local[0], local[1], local[2]).applyQuaternion(quat.set(st.rotation[0], st.rotation[1], st.rotation[2], st.rotation[3]))
      out[0] = st.position[0] + vec.x
      out[1] = st.position[1] + vec.y
      out[2] = st.position[2] + vec.z
      return true
    },
    isSleeping(handle) {
      const piece = renderer.piece?.(handle.id)
      return piece ? piece.sleeping : !world.has(handle.id)
    },
    onEvent(handle, listener) {
      const entry = poles.get(handle.id)
      entry?.listeners.add(listener)
      return () => {
        entry?.listeners.delete(listener)
      }
    },
    dispose(handle) {
      const entry = poles.get(handle.id)
      if (!entry) return
      entry.off()
      entry.listeners.clear()
      poles.delete(handle.id)
      if (renderer.release) renderer.release(handle.id)
      else renderer.unbind(handle.id)
      if (world.has(handle.id)) world.remove(handle.id)
    },
  }
}

type PlanEntranceLike = {
  readonly pole?: { readonly u: number; readonly v: number; readonly h: number } | null
  readonly mast?: { readonly u: number; readonly v: number; readonly y1: number }
  readonly street?: string
  readonly tap?: boolean
}

function resolveHouseAnchor(
  THREE: typeof THREE_NS,
  house: House,
  planned: ConnectedLotPlan,
  partId: string | undefined,
  connection: UtilityConnection | undefined,
  fallbackAt: readonly [number, number, number],
): { readonly local: Vec3; readonly material: 'aluminium' | 'copper'; readonly section: number } {
  const entry = house.interactives?.entries.get('service_entrance') ?? house.interactives?.entries.get('service_mast')
  if (entry && (entry.type === 'service_entrance' || entry.type === 'service_mast')) {
    const item = entry.entry.item as { readonly variant?: string; readonly h?: number; readonly points?: readonly Vec3[] }
    const drop = serviceDropAnchorOf(entry.type, {
      ...(item.variant !== undefined ? { variant: item.variant } : {}),
      ...(item.h !== undefined ? { h: item.h } : {}),
      ...(item.points !== undefined ? { points: item.points } : {}),
    })
    const cos = Math.cos(entry.ry)
    const sin = Math.sin(entry.ry)
    return {
      local: [
        entry.pos[0] + drop.anchor[0] * cos + drop.anchor[2] * sin,
        entry.pos[1] + drop.anchor[1],
        entry.pos[2] - drop.anchor[0] * sin + drop.anchor[2] * cos,
      ],
      material: drop.material,
      section: drop.section,
    }
  }
  const en = (planned.plan.utilities as { readonly electrical?: { readonly serviceEntrance?: PlanEntranceLike } } | undefined)?.electrical?.serviceEntrance
  if (partId?.startsWith('mast:')) {
    const drop = serviceDropAnchorOf('service_mast', en?.mast ? { h: en.mast.y1 } : undefined)
    const u = en?.mast?.u ?? 0
    const v = en?.mast?.v ?? 0
    return {
      local: [u + drop.anchor[0], drop.anchor[1], v + drop.anchor[2]],
      material: drop.material,
      section: drop.section,
    }
  }
  if (en?.pole) {
    const variant = en.tap ? 'gato' : en.street === 'network' ? 'network' : undefined
    const drop = serviceDropAnchorOf('service_entrance', {
      ...(variant !== undefined ? { variant } : {}),
      h: en.pole.h,
    })
    return {
      local: [en.pole.u + drop.anchor[0], drop.anchor[1], en.pole.v + drop.anchor[2]],
      material: drop.material,
      section: drop.section,
    }
  }
  const drop = serviceDropAnchorOf('service_entrance', { variant: 'network' })
  const worldAt = connection?.at ?? fallbackAt
  house.group.updateMatrixWorld(true)
  const localVec = house.group.worldToLocal(new THREE.Vector3(worldAt[0], worldAt[1], worldAt[2]))
  return { local: [localVec.x, localVec.y, localVec.z], material: drop.material, section: drop.section }
}

function createHousePowerEndpoint(
  THREE: typeof THREE_NS,
  house: House,
  planned: ConnectedLotPlan,
  world: DestructionWorld,
  renderer: LotRendererLike,
  node: NetworkNode,
  connection?: UtilityConnection,
): ExternalConnectionEndpoint {
  const partId = [...house.structure.byId.keys()].find((id) => id.startsWith('mast:') || id.startsWith('pole:'))
  const entry = house.interactives?.entries.get('service_entrance') ?? house.interactives?.entries.get('service_mast')
  const resolved = resolveHouseAnchor(THREE, house, planned, partId, connection, node.at)
  const part = partId ? house.structure.byId.get(partId) : undefined
  const partCenterOffset: Vec3 | null = part
    ? [
        resolved.local[0] - (part.aabb[0] + part.aabb[2]) / 2,
        resolved.local[1] - (part.y0 + part.y1) / 2,
        resolved.local[2] - (part.aabb[1] + part.aabb[3]) / 2,
      ]
    : null
  const vec = new THREE.Vector3()

  const findLoosePiece = () => {
    if (!partId || !renderer.pieces) return undefined
    return renderer.pieces().find((p) => p.objectId !== undefined && world.part(p.objectId, partId) !== null)
  }

  return {
    spanMaterial: resolved.material,
    section: resolved.section,
    readWorldPoint(out) {
      if (partId && house.destruction.active) {
        const loose = findLoosePiece()
        if (loose && partCenterOffset) {
          loose.root.updateMatrixWorld(true)
          vec.set(partCenterOffset[0], partCenterOffset[1], partCenterOffset[2]).applyMatrix4(loose.root.matrixWorld)
          out[0] = vec.x
          out[1] = vec.y
          out[2] = vec.z
          return true
        }
        const rangeItems = house.destruction.ranges()[partId]
        const obj = rangeItems?.find((item): item is THREE_NS.Object3D => !('mesh' in item))
        if (obj) obj.updateMatrixWorld(true)
      }
      house.group.updateMatrixWorld(true)
      vec.set(resolved.local[0], resolved.local[1], resolved.local[2]).applyMatrix4(house.group.matrixWorld)
      out[0] = vec.x
      out[1] = vec.y
      out[2] = vec.z
      return true
    },
    applyPullImpulse(impulse, worldPoint) {
      const mag = Math.hypot(impulse[0], impulse[1], impulse[2])
      if (mag <= 0) return
      if (partId && house.destruction.active) {
        const loose = findLoosePiece()
        if (loose?.objectId && renderer.impulse) {
          renderer.impulse(loose.objectId, impulse, worldPoint)
          return
        }
        if (mag >= PULL_WEAR_IMPULSE) {
          house.destruction.strike(partId, { x: worldPoint[0], y: worldPoint[1], z: worldPoint[2] }, 'blunt', mag * 0.5)
        }
        return
      }
      if (entry && house.interactives && mag >= PULL_WEAR_IMPULSE) {
        house.interactives.world.damage(entry.id, 'self', mag * 0.5, 'blunt')
      }
    },
    isBroken() {
      if (partId && house.destruction.active) {
        if (house.destruction.piece(partId)?.status === 'broken') return true
        const loose = findLoosePiece()
        if (loose?.objectId && world.part(loose.objectId, partId)?.status === 'broken') return true
      }
      if (entry && house.interactives) {
        const hp = house.interactives.world.hp(entry.id, 'self')
        if (hp !== null && hp <= 0) return true
      }
      return false
    },
  }
}

/** Couples the lot's street poles & `service_drop` to the house's entrance mast/pole and `world.power.setGrid`. */
export function createLotPowerCoupling({
  THREE,
  house,
  planned,
  networks,
  scene,
  destruction,
  destructionRenderer,
}: LotPowerCouplingOptions): PolePromotionManager {
  const renderer: LotRendererLike = destructionRenderer
  const polePort = createLotPoleDestructionPort(THREE, destruction, renderer)
  const powerGrid: PowerGridControl = {
    setLotGrid(lotId, powered) {
      if (lotId === LOT_ID) house.interactives?.world.power.setGrid(powered)
    },
  }
  return createPolePromotionManager(THREE, {
    networks: planned.generated.networks,
    drawn: networks,
    scene,
    destruction: polePort,
    powerGrid,
    connections: planned.connections,
    resolveConnectionEndpoint: (node, connection) => {
      if (node.lot !== LOT_ID || !node.carries.includes('power_lv')) return null
      return createHousePowerEndpoint(THREE, house, planned, destruction, renderer, node, connection)
    },
  })
}

/** Draws the planned lot in the scene: the house (registered in the room's destruction when the options carry it) and the networks of its street. */
export function drawConnectedLot({ THREE, scene, planned, house: houseOptions, document, isActive }: DrawLotParams): DrawnLot {
  const renderer = createHouseRenderer(THREE, { locale: 'pt-BR', quality: 'game', ...houseOptions } as HouseRendererOptions)
  const house = renderer.build(planned.plan, { quality: 'game', terrain: false })
  house.group.rotation.y = planned.placement.ry
  house.group.position.set(planned.placement.x, 0, planned.placement.z)
  house.group.updateMatrixWorld(true)
  scene.add(house.group)
  if (isActive) house.destruction.activate()
  const urban = createUrbanThree(THREE, document ? { document: document as never } : {})
  const networks = urban.drawNetworks(planned.generated.networks, { surfaceAt: planned.generated.surfaceAt, isNight: false })
  scene.add(networks.root)
  const surface = urban.drawNetworkSurface(planned.generated.networks, { surfaceAt: planned.generated.surfaceAt })
  const buried = urban.drawBuriedNetworks(planned.generated.networks, { surfaceAt: planned.generated.surfaceAt })
  scene.add(surface.root, buried.root)
  const promotion =
    isActive && houseOptions.destruction && houseOptions.destructionRenderer
      ? createLotPowerCoupling({
          THREE,
          house,
          planned,
          networks,
          scene,
          destruction: houseOptions.destruction,
          destructionRenderer: houseOptions.destructionRenderer,
        })
      : undefined
  return {
    house,
    networks,
    surface,
    buried,
    ...(promotion ? { promotion } : {}),
    update: (dt, time) => {
      house.update(dt, time)
      promotion?.step(dt)
    },
    dispose() {
      promotion?.dispose()
      surface.dispose()
      buried.dispose()
      networks.dispose()
      house.dispose()
      renderer.dispose?.()
    },
  }
}

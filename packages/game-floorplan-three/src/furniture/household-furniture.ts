// A plan furniture type the house turns into an object of the interactables kit (TYPE_MAP of game-floorplan-interactables) is drawn and broken in every room by that
// object's one assembly (CLAUDE.md §17), never by the plan's builder: `furnitureSpec` hands those types here.
import { markKitOrigin } from '@adatechnology/game-contracts'
import type { AnimationClipSpec, DestructibleSpec } from '@adatechnology/game-contracts'
import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { ObjectSpec } from '@adatechnology/game-interactables'

import type { InteractablesGfx } from '../adapter-shapes.js'
import type { Three } from '../kernel-types.js'
import type * as THREE_NS from 'three'

/**
 * The plan types `furnitureSpec` draws through the household assembly of the interactables kit. The house turns each into the same object (`TYPE_MAP`), so a room
 * that drew it with the plan's builder would show a second object. `tools/kit-audit/assembly.mjs` reads this list: a `TYPE_MAP` type that is neither here nor in
 * `sameObject.pending` of `assembly.json` fails.
 */
export const INTERACTIVE_FURNITURE_TYPES = ['bbq_grill', 'bbq_simple', 'fountain', 'gourmet_counter', 'gourmet_counter_small', 'wall_ac'] as const

/** What `furnitureSpec` reads of a household assembly (`HouseholdAssembly` of game-interactables-household). */
export interface FurnitureAssembly {
  readonly spec: ObjectSpec
  readonly pieces: readonly { readonly id: string; readonly key?: string; readonly material: string; readonly box: readonly number[]; readonly liquidDrainParts?: readonly string[] }[]
  readonly movers: readonly { readonly id: string; readonly material: string; readonly source: { readonly id: string }; readonly tag: { readonly piece?: string; readonly joint?: string } }[]
  readonly partIds: ReadonlyMap<string, string>
  readonly destructible: DestructibleSpec
  readonly animations: readonly AnimationClipSpec[]
}

/** The interactables kit a room hands `furnitureSpec` (the modules of `HouseInteractivesOptions`): the household assemblies and the three adapter. */
export interface FurnitureInteractives {
  GameInteractablesHousehold?: unknown
  GameInteractablesThree?: unknown
  locale?: string
  document?: unknown
}

interface HouseholdAssemblies {
  household(locale: 'en' | 'pt-BR'): { readonly types: readonly { readonly id: string; readonly fixed?: boolean }[] }
  assemble(locale: 'en' | 'pt-BR', type: string): FurnitureAssembly
  draw(locale: 'en' | 'pt-BR', type: string, api: ReturnType<InteractablesGfx['createMeshApi']>['api']): ObjectSpec
}
interface HouseholdModule {
  createHouseholdAssemblies(options?: Record<string, unknown>): HouseholdAssemblies
}
interface ThreeModule {
  createThreeAdapter(THREE: Three, options?: Record<string, unknown>): InteractablesGfx
  wireMeshes?(THREE: Three, wires: ObjectSpec['wires']): THREE_NS.Mesh[]
}

/** The household type a plan type is drawn as through the assembly, or undefined when the plan's builder draws it. */
export function interactiveTypeOf(type: string): string | undefined {
  if (!(INTERACTIVE_FURNITURE_TYPES as readonly string[]).includes(type)) return undefined
  return TYPE_MAP[type]?.type
}

const assembliesOf = new WeakMap<object, HouseholdAssemblies>()

function modulesOf(type: string, kit: FurnitureInteractives | undefined): { HH: HouseholdModule; GT: ThreeModule } {
  const HH = kit?.GameInteractablesHousehold as HouseholdModule | undefined
  const GT = kit?.GameInteractablesThree as ThreeModule | undefined
  if (!HH?.createHouseholdAssemblies || !GT?.createThreeAdapter) {
    throw new Error(`game-floorplan-three: the furniture type "${type}" is an object of the interactables kit; pass \`interactives\` (GameInteractablesHousehold, GameInteractablesThree) to draw it`)
  }
  return { HH, GT }
}

type Box = { part: string; y: number; area: number }

/** The size, the surface things rest on and the fixed flag of the assembled parts: the plan's results, measured on the assembly instead of recorded from a builder. */
function measureParts(spec: DestructibleSpec): { size: { w: number; d: number; h: number }; top: { part: string; y: number } | null } {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  const boxes: Box[] = []
  for (const part of spec.parts) {
    if (part.shape.kind !== 'box') continue
    for (let axis = 0; axis < 3; axis++) {
      const half = (part.shape.size[axis] ?? 0) / 2
      low[axis] = Math.min(low[axis] ?? Infinity, (part.position[axis] ?? 0) - half)
      high[axis] = Math.max(high[axis] ?? -Infinity, (part.position[axis] ?? 0) + half)
    }
    boxes.push({ part: part.id, y: part.position[1] + part.shape.size[1] / 2, area: part.shape.size[0] * part.shape.size[2] })
  }
  const size = { w: (high[0] ?? 0) - (low[0] ?? 0), h: (high[1] ?? 0) - (low[1] ?? 0), d: (high[2] ?? 0) - (low[2] ?? 0) }
  const footprint = size.w * size.d
  const flat = boxes.filter((box) => box.area >= 0.25 * footprint).sort((a, b) => b.y - a.y)[0]
  return { size, top: flat ? { part: flat.part, y: flat.y } : null }
}

/** The piece a wire is fixed on: the one holding (else nearest to) the wire's highest point, so the wire goes with it when it breaks. */
function holderOf(pieces: FurnitureAssembly['pieces'], points: ReadonlyArray<readonly number[]>): FurnitureAssembly['pieces'][number] | undefined {
  const top = points.reduce<readonly number[] | undefined>((high, point) => (!high || (point[1] ?? 0) > (high[1] ?? 0) ? point : high), undefined)
  if (!top) return undefined
  const distance = (box: readonly number[]): number => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, (box[k] ?? 0) - (top[k] ?? 0), (top[k] ?? 0) - (box[k + 3] ?? 0))))
  return [...pieces].sort((a, b) => distance(a.box) - distance(b.box))[0]
}

/** Draws the assembled object in `THREE`: one group per piece or moving part, named and tagged by its destruction part, as every room's items are. */
function drawAssembly(params: { THREE: Three; HH: HouseholdModule; GT: ThreeModule; kit: FurnitureInteractives; type: string; locale: 'en' | 'pt-BR'; assembly: FurnitureAssembly; assemblies: HouseholdAssemblies }): THREE_NS.Group {
  const { THREE, GT, kit, type, locale, assembly, assemblies } = params
  const gfx = GT.createThreeAdapter(THREE, { document: kit.document ?? (globalThis as { document?: unknown }).document })
  const mesh = gfx.createMeshApi({ quality: 'high', shadows: true })
  const drawn = assemblies.draw(locale, type, mesh.api)
  const result = mesh.finish(drawn)
  for (const light of result.lights) discardObject3D(light)
  const tag = (id: string | undefined, material: string, liquidDrainParts?: readonly string[]): void => {
    const group = id === undefined ? undefined : result.parts[id]
    if (!id || !group) return
    group.name = id
    group.userData.destructionMaterial = material
    group.userData.destructionPart = id
    group.traverse((object) => {
      if (!(object as Partial<THREE_NS.Mesh>).isMesh) return
      object.name = id
      object.userData.destructionMaterial = material
      object.userData.destructionPart = id
      if (object.userData.material === 'water' && liquidDrainParts) object.userData.destructionDrainParts = liquidDrainParts
      object.castShadow = object.userData.material !== 'glass' && object.userData.material !== 'emissive'
    })
  }
  for (const piece of assembly.pieces) tag(piece.id, piece.material, piece.liquidDrainParts)
  for (const mover of assembly.movers) tag(assembly.partIds.get(mover.source.id), mover.material)
  for (const wire of GT.wireMeshes?.(THREE, drawn.wires) ?? []) {
    const points = (drawn.wires ?? []).find((spec) => spec.id === wire.name)?.points ?? []
    const holder = holderOf(assembly.pieces, points)
    if (holder) Object.assign(wire.userData, { destructionPart: holder.id, destructionMaterial: holder.material })
    result.group.add(wire)
  }
  return markKitOrigin(result.group, { owner: 'game-floorplan-three', kind: 'furniture', id: type })
}

/** What `furnitureSpec` returns for an interactive type: the household assembly's pieces and joints as the spec, its drawing as `build`, its clips as `animations`. */
export function householdFurniture(params: { type: string; householdType: string; kit: FurnitureInteractives | undefined }): {
  spec: DestructibleSpec
  build(THREE: Three): THREE_NS.Group
  top: { part: string; y: number } | null
  size: { w: number; d: number; h: number }
  spouts: Array<[number, number, number]>
  fixed: boolean
  animations: AnimationClipSpec[]
} {
  const { type, householdType, kit } = params
  const { HH, GT } = modulesOf(type, kit)
  const locale = kit?.locale?.startsWith('en') ? 'en' : 'pt-BR'
  let assemblies = assembliesOf.get(HH)
  if (!assemblies) assembliesOf.set(HH, (assemblies = HH.createHouseholdAssemblies()))
  const assembly = assemblies.assemble(locale, householdType)
  const fixed = assembly.destructible.fixed === true || assemblies.household(locale).types.find((def) => def.id === householdType)?.fixed === true
  const spec: DestructibleSpec = { ...assembly.destructible, name: type, ...(fixed ? { fixed } : {}) }
  const { size, top } = measureParts(spec)
  const spouts = (assembly.spec.fixtures ?? []).map((fixture): [number, number, number] => [fixture.outlet[0], fixture.outlet[1], fixture.outlet[2]])
  const build = (THREE: Three): THREE_NS.Group => {
    const group = drawAssembly({ THREE, HH, GT, kit: kit as FurnitureInteractives, type: householdType, locale, assembly, assemblies: assemblies as HouseholdAssemblies })
    group.name = type
    return group
  }
  return { spec, build, top, size, spouts, fixed, animations: [...assembly.animations] }
}

/** What a house needs of a household type to make the object it draws outside a piece of the house: its material, its real mass and where it is held (CLAUDE.md §17: read off the type's one assembly). */
export interface LotObjectPiece {
  readonly material: string
  readonly mass: number
  /** `wall` for what the type fixes above the floor (a meter box), `floor` for what stands on the ground or is set in it. */
  readonly hold: 'floor' | 'wall'
}

/** The piece a household object drawn on the lot is, from the assembly of its type: the material of most of its volume and the mass its parts add up to. */
export function lotObjectPieceOf(params: { type: string; kit: FurnitureInteractives | undefined }): LotObjectPiece | null {
  const { type, kit } = params
  const HH = kit?.GameInteractablesHousehold as HouseholdModule | undefined
  if (!HH?.createHouseholdAssemblies) return null
  const locale = kit?.locale?.startsWith('en') ? 'en' : 'pt-BR'
  let assemblies = assembliesOf.get(HH)
  if (!assemblies) assembliesOf.set(HH, (assemblies = HH.createHouseholdAssemblies()))
  const assembly = assemblies.assemble(locale, type)
  const volumes = new Map<string, number>()
  let low = Infinity
  for (const piece of assembly.pieces) {
    const [x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0] = piece.box
    volumes.set(piece.material, (volumes.get(piece.material) ?? 0) + (x1 - x0) * (y1 - y0) * (z1 - z0))
    low = Math.min(low, y0)
  }
  const material = [...volumes].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (!material) return null
  const mass = assembly.destructible.parts.reduce((sum, part) => sum + (part.mass ?? 0), 0)
  const fixed = assembly.destructible.fixed === true || assemblies.household(locale).types.find((def) => def.id === type)?.fixed === true
  return { material, mass: Math.max(0.5, mass), hold: fixed && low > 0.3 ? 'wall' : 'floor' }
}

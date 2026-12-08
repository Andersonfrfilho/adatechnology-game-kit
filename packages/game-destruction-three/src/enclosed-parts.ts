// Parts drawn hidden because the parts round them enclose them (a brick inside a solid pier, `userData.revealedBy` on its meshes): shown once one of those leaves.
import type { DestructionEvent } from '@adatechnology/game-destruction'
import type * as THREE_NS from 'three'

import type { PartVis } from './internal'

/** A part drawn hidden and the parts whose leaving or breaking shows it. */
export interface EnclosedPart {
  readonly part: PartVis
  readonly revealedBy: readonly string[]
}

/** Events that change how the part they name is drawn (a hole, a piece off it, its loss): what it closed is open from then on. */
const OPENING_EVENTS: ReadonlySet<DestructionEvent['type']> = new Set(['hole', 'crack', 'fracture', 'chip', 'spall', 'dent', 'bend', 'melt', 'burnout', 'destroyed'])

const revealedByOf = (part: PartVis): readonly string[] | undefined => {
  for (const mv of part.meshes) {
    const ids = mv.mesh.userData.revealedBy as unknown
    if (!mv.mesh.visible && Array.isArray(ids) && ids.every((id) => typeof id === 'string')) return ids as string[]
  }
  return undefined
}

/** A mesh drawn hidden only because others enclose it: it holds its place as any drawn one (its solids stay in the engine, where nothing reaches it). */
export const isEnclosedMesh = (mesh: THREE_NS.Mesh): boolean => !mesh.visible && Array.isArray(mesh.userData.revealedBy)

/** The parts of a bound object drawn hidden, enclosed by others. */
export function enclosedPartsOf(parts: Iterable<PartVis>): EnclosedPart[] {
  const out: EnclosedPart[] = []
  for (const part of parts) {
    const revealedBy = revealedByOf(part)
    if (revealedBy) out.push({ part, revealedBy })
  }
  return out
}

/** The part an event opens, when it is one that changes how that part is drawn. */
export function openedPartOf(event: DestructionEvent): string | undefined {
  if (!OPENING_EVENTS.has(event.type) || !('part' in event)) return undefined
  return typeof event.part === 'string' ? event.part : undefined
}

interface OpenedParams {
  readonly enclosed: readonly EnclosedPart[]
  /** The object's parts as the renderer holds them now. */
  readonly parts: ReadonlyMap<string, PartVis>
  /** The world's groups of the object (`ObjectState.groups`): what is joined together now. */
  readonly groups: readonly (readonly string[])[]
  /** A part an event just opened (`openedPartOf`). */
  readonly opened: string | undefined
}

/** The enclosed parts one of whose neighbours left them: gone from the object, broken, in another group, or opened by the event. */
export function openedEnclosures({ enclosed, parts, groups, opened }: OpenedParams): EnclosedPart[] {
  const groupOf = new Map<string, number>()
  groups.forEach((group, index) => {
    for (const id of group) groupOf.set(id, index)
  })
  return enclosed.filter(({ part, revealedBy }) =>
    part.gone === 'none' &&
    revealedBy.some((id) => {
      const neighbour = parts.get(id)
      return id === opened || !neighbour || neighbour.gone !== 'none' || groupOf.get(id) !== groupOf.get(part.id)
    }),
  )
}

/** Shows the meshes of an enclosed part. */
export function showEnclosed({ part }: EnclosedPart): void {
  for (const mv of part.meshes) mv.mesh.visible = true
}

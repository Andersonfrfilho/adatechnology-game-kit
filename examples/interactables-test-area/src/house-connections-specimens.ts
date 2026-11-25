// The pieces of the street networks a house connection ends in, set in the row: each is taken from the lot's own networks (the surface pieces of `surfacePiecesOf`, the buried
// edges of the laterals) and moved to its slot, standing as it stands in the ground (a cover flush with the paving) or, for a pipe, laid on the ground as a stub with its pit.
import type * as THREE_NS from 'three'

import type { NetworkEdge, NetworkNode } from '@adatechnology/game-urban/networks'
import { surfacePiecesOf } from '@adatechnology/game-urban/networks'
import { createUrbanThree } from '@adatechnology/game-urban-three'

import { CONNECTION_SPECIMENS } from './house-connections-data.js'
import type { ConnectedLotPlan } from './house-connections-lot.js'

export interface DrawnSpecimens {
  readonly roots: readonly THREE_NS.Object3D[]
  /** The specimens that came out empty (the lot's networks have no such piece): ids. */
  readonly empty: readonly string[]
  dispose(): void
}

type At = readonly [number, number, number]

const shifted = (at: At, dx: number, dy: number, dz: number): At => [at[0] + dx, at[1] + dy, at[2] + dz]

/** The lot's own buried edges of these kinds with the nodes they join, moved so the first node stands at (x, z) and the lowest pipe bottom rests on the ground. */
function stubOf(planned: ConnectedLotPlan, kinds: readonly string[], [x, z]: readonly [number, number]): { nodes: NetworkNode[]; edges: NetworkEdge[] } {
  const lot = planned.generated.networks
  const edges = lot.edges.filter((edge) => kinds.includes(edge.kind) && (edge.id.includes('connections_lot') || edge.from.includes('connections_lot') || edge.to.includes('connections_lot')))
  const ids = new Set(edges.flatMap((edge) => [edge.from, edge.to]))
  const nodes = lot.nodes.filter((node) => ids.has(node.id))
  const first = nodes[0]
  if (!first) return { nodes: [], edges: [] }
  const bottom = Math.min(...nodes.map((node) => node.invert ?? 0), ...edges.flatMap((edge) => edge.inverts ?? []))
  const [dx, dy, dz] = [x - first.at[0], -bottom + 0.02, z - first.at[2]]
  return {
    edges: edges.map((edge) => ({ ...edge, ...(edge.inverts ? { inverts: [edge.inverts[0] + dy, edge.inverts[1] + dy] as const } : {}) })),
    nodes: nodes.map((node) => ({ ...node, at: shifted(node.at, dx, dy, dz), ...(node.invert === undefined ? {} : { invert: node.invert + dy }) })),
  }
}

/** The lot's node a surface piece of this kind stands at, moved to (x, z) on the ground. */
function nodeOf(planned: ConnectedLotPlan, kind: string, [x, z]: readonly [number, number]): NetworkNode | undefined {
  const piece = surfacePiecesOf(planned.generated.networks, { surfaceAt: planned.generated.surfaceAt }).find((candidate) => candidate.kind === kind && candidate.id.includes('connections_lot'))
  const node = planned.generated.networks.nodes.find((candidate) => candidate.id === piece?.id)
  return node ? { ...node, at: [x, 0, z] } : undefined
}

export function drawSpecimens({ THREE, scene, planned, places, document }: { readonly THREE: typeof THREE_NS; readonly scene: THREE_NS.Object3D; readonly planned: ConnectedLotPlan; readonly places: ReadonlyMap<string, readonly [number, number]>; readonly document?: unknown }): DrawnSpecimens {
  const urban = createUrbanThree(THREE, document ? { document: document as never } : {})
  const roots: THREE_NS.Object3D[] = []
  const disposers: Array<() => void> = []
  const empty: string[] = []
  for (const specimen of CONNECTION_SPECIMENS) {
    const place = places.get(specimen.id)
    if (!place) continue
    if ('surface' in specimen.from) {
      const node = nodeOf(planned, specimen.from.surface, place)
      if (!node) {
        empty.push(specimen.id)
        continue
      }
      const drawn = urban.drawNetworkSurface({ nodes: [node], edges: [] }, { surfaceAt: () => 'sidewalk' })
      scene.add(drawn.root)
      roots.push(drawn.root)
      disposers.push(() => drawn.dispose())
      continue
    }
    const stub = stubOf(planned, specimen.from.pipes, place)
    if (stub.edges.length === 0) {
      empty.push(specimen.id)
      continue
    }
    const buried = urban.drawBuriedNetworks(stub, { surfaceAt: () => 'sidewalk' })
    scene.add(buried.root)
    roots.push(buried.root)
    disposers.push(() => buried.dispose())
  }
  return { roots, empty, dispose: () => disposers.forEach((dispose) => dispose()) }
}

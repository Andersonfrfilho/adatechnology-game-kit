/**
 * Foam on the body while washing: a cluster of bubbles on each surface the washing put it on (the hair, the mouth, both hands, the other forearm, the chest and
 * belly), in the body's own bones so it moves with them. The host says how much foam each surface has (0..1, the foam state the water rinses); the cluster
 * shows that share of its bubbles, so foam built by scrubbing grows and foam under the shower thins out and goes. One instanced mesh per surface, hidden at 0.
 */
import type * as THREE_NS from 'three'

/** Where the washing leaves foam on the body (`HandUseSurface` of game-items, less the item itself). */
export type BodyFoamSurface = 'hair' | 'mouth' | 'hands' | 'arms' | 'torso'

/** How much foam each surface has, 0..1; a surface left out has none. */
export type BodyFoamAmounts = Partial<Readonly<Record<BodyFoamSurface, number>>>

export interface BodyFoamAnchors {
  readonly head: THREE_NS.Object3D
  readonly upper: THREE_NS.Object3D
  /** The forearm the soap goes over (the arm that does not hold it). */
  readonly forearm: THREE_NS.Object3D
  readonly handR: THREE_NS.Object3D
  readonly handL: THREE_NS.Object3D
  /** The body's root: the places below are in its frame at rest. */
  readonly root: THREE_NS.Object3D
}

export interface BodyFoam {
  update(amounts: BodyFoamAmounts | undefined): void
  /** The bubbles drawn now, per surface (for the room's measures and the tests). */
  shown(): Readonly<Record<BodyFoamSurface, number>>
}

/** Bubbles in a full cluster, and their radius (m). */
const BUBBLES = 12
const BUBBLE_RADIUS = 0.018

interface Cluster {
  readonly surface: BodyFoamSurface
  readonly mesh: THREE_NS.InstancedMesh
}

/** A cluster's spread around its centre (m), in the anchor's frame: a cap of hair, a thin beard of foam at the lips, a ball between the palms. */
const SPREAD: Readonly<Record<BodyFoamSurface, readonly [number, number, number]>> = {
  hair: [0.09, 0.04, 0.1],
  mouth: [0.035, 0.012, 0.01],
  hands: [0.035, 0.03, 0.035],
  arms: [0.03, 0.09, 0.03],
  torso: [0.1, 0.14, 0.015],
}

/** A fixed scatter (the same bubbles every time, so a print is stable): golden-angle points on a sphere, pushed by `spread`. */
const scatter = (index: number, spread: readonly [number, number, number]): [number, number, number] => {
  const y = 1 - (2 * (index + 0.5)) / BUBBLES
  const ring = Math.sqrt(1 - y * y)
  const angle = index * 2.399963
  return [Math.cos(angle) * ring * spread[0], y * spread[1], Math.sin(angle) * ring * spread[2]]
}

/** The centre of a surface's foam in its anchor's frame, from a point on the body at rest in the root's frame. */
const localOf = (T: typeof THREE_NS, anchors: BodyFoamAnchors, anchor: THREE_NS.Object3D, inRoot: readonly [number, number, number]): THREE_NS.Vector3 => {
  anchors.root.updateMatrixWorld(true)
  const world = anchors.root.localToWorld(new T.Vector3(inRoot[0], inRoot[1], inRoot[2]))
  return anchor.worldToLocal(world)
}

export function createBodyFoam(T: typeof THREE_NS, anchors: BodyFoamAnchors): BodyFoam {
  const geometry = new T.IcosahedronGeometry(BUBBLE_RADIUS, 0)
  const material = new T.MeshStandardMaterial({ color: 0xfbfcfd, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.92 })
  anchors.root.updateMatrixWorld(true)
  const headBox = new T.Box3().setFromObject(anchors.head)
  const toRoot = (point: THREE_NS.Vector3): [number, number, number] => anchors.root.worldToLocal(point.clone()).toArray() as [number, number, number]
  const top = toRoot(new T.Vector3((headBox.min.x + headBox.max.x) / 2, headBox.max.y - 0.03, (headBox.min.z + headBox.max.z) / 2))
  const mouth = toRoot(new T.Vector3((headBox.min.x + headBox.max.x) / 2, headBox.min.y + (headBox.max.y - headBox.min.y) * 0.3, headBox.max.z - 0.01))
  const neck = toRoot(anchors.head.getWorldPosition(new T.Vector3()))
  const chest: [number, number, number] = [0, neck[1] - 0.28, neck[2] + 0.13]
  const clusters: Cluster[] = []
  const add = (surface: BodyFoamSurface, anchor: THREE_NS.Object3D, centre: THREE_NS.Vector3): void => {
    const mesh = new T.InstancedMesh(geometry, material, BUBBLES)
    mesh.name = `foam_${surface}`
    const matrix = new T.Matrix4()
    for (let index = 0; index < BUBBLES; index++) {
      const [x, y, z] = scatter(index, SPREAD[surface])
      const size = 0.7 + ((index * 7) % 5) * 0.15
      matrix.makeScale(size, size, size).setPosition(centre.x + x, centre.y + y, centre.z + z)
      mesh.setMatrixAt(index, matrix)
    }
    mesh.count = 0
    mesh.visible = false
    mesh.castShadow = false
    mesh.frustumCulled = false
    anchor.add(mesh)
    clusters.push({ surface, mesh })
  }
  add('hair', anchors.head, localOf(T, anchors, anchors.head, top))
  add('mouth', anchors.head, localOf(T, anchors, anchors.head, mouth))
  add('torso', anchors.upper, localOf(T, anchors, anchors.upper, chest))
  add('arms', anchors.forearm, new T.Vector3(0, -0.12, 0))
  add('hands', anchors.handR, new T.Vector3(0, 0, 0))
  add('hands', anchors.handL, new T.Vector3(0, 0, 0))
  return {
    update(amounts) {
      for (const { surface, mesh } of clusters) {
        const amount = Math.min(1, Math.max(0, amounts?.[surface] ?? 0))
        const count = Math.ceil(amount * BUBBLES - 1e-6)
        mesh.count = count
        mesh.visible = count > 0
      }
    },
    shown() {
      const out: Record<BodyFoamSurface, number> = { hair: 0, mouth: 0, hands: 0, arms: 0, torso: 0 }
      for (const { surface, mesh } of clusters) out[surface] = Math.max(out[surface], mesh.visible ? mesh.count : 0)
      return out
    },
  }
}

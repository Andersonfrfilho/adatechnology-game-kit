/**
 * Foam on the body while washing: a cluster of bubbles on each surface the washing put it on (the hair, the mouth, both hands, the other forearm, the chest and
 * belly), in the body's own bones so it moves with them. The host says how much foam each surface has (0..1, the foam state the water rinses); the cluster
 * shows that share of its bubbles, so foam built by scrubbing grows and foam under the shower thins out and goes. One instanced mesh per surface, hidden at 0.
 * The surfaces are the washing vocabulary of game-contracts (`bodyFoamOf` turns the foam on what a use washes into them); the first-person arms draw the same
 * clusters on their own hands (`createFoamClusters`).
 */
import type * as THREE_NS from 'three'

import { BODY_FOAM_SURFACES } from '@adatechnology/game-contracts'
import type { BodyFoamSurface } from '@adatechnology/game-contracts'

export type { BodyFoamSurface }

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
  /** Takes the clusters off the body and frees their meshes, geometry and material. */
  dispose(): void
}

/** Where one cluster of foam goes: on `anchor`, around `centre` in its frame, spread as `spread` says (the surface's own spread when left out). */
export interface FoamPlace {
  readonly surface: BodyFoamSurface
  readonly anchor: THREE_NS.Object3D
  readonly centre: THREE_NS.Vector3
  readonly spread?: readonly [number, number, number]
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

const noFoam = (): Record<BodyFoamSurface, number> => Object.fromEntries(BODY_FOAM_SURFACES.map((surface) => [surface, 0])) as Record<BodyFoamSurface, number>

/** Clusters of foam at the given places, each showing the share of its bubbles its surface's foam says. */
export function createFoamClusters(T: typeof THREE_NS, places: readonly FoamPlace[]): BodyFoam {
  const geometry = new T.IcosahedronGeometry(BUBBLE_RADIUS, 0)
  const material = new T.MeshStandardMaterial({ color: 0xfbfcfd, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.92 })
  const clusters: Cluster[] = []
  const matrix = new T.Matrix4()
  for (const { surface, anchor, centre, spread } of places) {
    const mesh = new T.InstancedMesh(geometry, material, BUBBLES)
    mesh.name = `foam_${surface}`
    for (let index = 0; index < BUBBLES; index++) {
      const [x, y, z] = scatter(index, spread ?? SPREAD[surface])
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
      const out = noFoam()
      for (const { surface, mesh } of clusters) out[surface] = Math.max(out[surface], mesh.visible ? mesh.count : 0)
      return out
    },
    dispose() {
      for (const { mesh } of clusters) {
        mesh.removeFromParent()
        mesh.dispose()
      }
      clusters.length = 0
      geometry.dispose()
      material.dispose()
    },
  }
}

/** The foam of the player's body: the hair and the mouth on the head, the chest and belly on the upper body, the other forearm, and both hands. */
export function createBodyFoam(T: typeof THREE_NS, anchors: BodyFoamAnchors): BodyFoam {
  anchors.root.updateMatrixWorld(true)
  const headBox = new T.Box3().setFromObject(anchors.head)
  const toRoot = (point: THREE_NS.Vector3): [number, number, number] => anchors.root.worldToLocal(point.clone()).toArray() as [number, number, number]
  const top = toRoot(new T.Vector3((headBox.min.x + headBox.max.x) / 2, headBox.max.y - 0.03, (headBox.min.z + headBox.max.z) / 2))
  const mouth = toRoot(new T.Vector3((headBox.min.x + headBox.max.x) / 2, headBox.min.y + (headBox.max.y - headBox.min.y) * 0.3, headBox.max.z - 0.01))
  const neck = toRoot(anchors.head.getWorldPosition(new T.Vector3()))
  const chest: [number, number, number] = [0, neck[1] - 0.28, neck[2] + 0.13]
  return createFoamClusters(T, [
    { surface: 'hair', anchor: anchors.head, centre: localOf(T, anchors, anchors.head, top) },
    { surface: 'mouth', anchor: anchors.head, centre: localOf(T, anchors, anchors.head, mouth) },
    { surface: 'torso', anchor: anchors.upper, centre: localOf(T, anchors, anchors.upper, chest) },
    { surface: 'arms', anchor: anchors.forearm, centre: new T.Vector3(0, -0.12, 0) },
    { surface: 'hands', anchor: anchors.handR, centre: new T.Vector3(0, 0, 0) },
    { surface: 'hands', anchor: anchors.handL, centre: new T.Vector3(0, 0, 0) },
  ])
}

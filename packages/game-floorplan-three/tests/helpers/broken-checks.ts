import * as THREE from 'three'
import type { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionRenderer, Piece } from '@adatechnology/game-destruction-three'

/** What the catalogue guards (`broken-catalogue*.test.ts`, `property-break.test.ts`) check on a piece of furniture broken in a world of its own. */

type World = ReturnType<typeof createDestruction>
export type Box = readonly [number, number, number, number, number, number]

/** How far (m) over what holds it a thing may be and still count as resting there; the ground is at 0. */
export const REST_GAP = 0.05

/** Whether a box rests on the ground or on another box under it (its top at the box's bottom, or reaching past it: a piece that came to rest leaning into another). */
export const rests = (box: Box, others: readonly Box[]): boolean => {
  if (box[1] < REST_GAP) return true
  return others.some((o) => o !== box && o[1] <= box[1] + REST_GAP && o[4] >= box[1] - REST_GAP && o[0] < box[3] && o[3] > box[0] && o[2] < box[5] && o[5] > box[2])
}

const gapOf = (a: Box, b: Box): number => Math.max(0, a[0] - b[3], b[0] - a[3], a[1] - b[4], b[1] - a[4], a[2] - b[5], b[2] - a[5])

/** Whether every box of an object fixed where it was laid is held: its anchored parts' own boxes, what rests, and what touches a held box, link by link (a tap's spout on its body on the wall plate). */
const heldByAnchor = (boxes: readonly Box[], anchors: readonly Box[], others: readonly Box[]): boolean => {
  if (anchors.length === 0) return false
  const held: Box[] = [...anchors]
  let left = boxes.filter((b) => !anchors.some((a) => a.every((v, k) => Math.abs(v - b[k]!) < 1e-6)))
  for (let grew = true; grew && left.length > 0; ) {
    const now = left.filter((b) => rests(b, others) || held.some((h) => gapOf(b, h) <= REST_GAP))
    grew = now.length > 0
    held.push(...now)
    left = left.filter((b) => !now.includes(b))
  }
  return left.length === 0
}

/** The boxes of the debris lying in the scene (each fragment a mesh of its own, named 'fragment'): what a piece may come to rest on as well as on another piece. */
const debrisBoxes = (scene: THREE.Object3D): Box[] => {
  const out: Box[] = []
  const box = new THREE.Box3()
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (node.name !== 'fragment' || (node as THREE.InstancedMesh).isInstancedMesh) return
    box.setFromObject(node)
    if (!box.isEmpty()) out.push([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z])
  })
  return out
}

/**
 * The objects of the world that are still and held by nothing: what is left of a broken piece, and every piece that came off, lies on the floor, on something or on the
 * debris of what broke under it once it is still (a piece still rolling is not floating; a ladder's rail lying on the chunks of the coping that broke under it rests, as it
 * would in the world); what is fixed where it was laid hangs by its anchored parts, link by link.
 */
export const floatingObjects = (world: World, renderer: DestructionRenderer, scene: THREE.Object3D): string[] => {
  const drawn = new Map(world.ids().map((o) => [o, renderer.shownBoxes(o)] as const).filter(([, boxes]) => boxes.length > 0))
  const debris = debrisBoxes(scene)
  return [...drawn]
    .filter(([o, boxes]) => {
      const piece = renderer.piece(o)
      if (piece && !piece.sleeping) return false
      const others = [...[...drawn].filter(([other]) => other !== o).flatMap(([, b]) => b), ...debris]
      // what is left of it held by the wall it was laid against (the tap over a laundry tub, the hood over a counter) hangs there, every box of it the anchor's, resting, or hanging from one that is, link by link: a tub hung from its tap is floating
      if (!piece && world.fixedInPlace(o)) return !heldByAnchor(boxes, world.anchoredParts(o).flatMap((part) => renderer.shownBoxes(o, part)), others)
      // any of its parts may be what it rests by: a tap lies on the rim of the tub by its spout, its lowest knob over the basin
      return !boxes.some((b) => rests(b, others))
    })
    .map(([o]) => o)
}

/** Speed (m/s) of the fastest corner of the piece's box about its middle. */
export const cornerSpeed = (piece: Piece): number => {
  const turn = new THREE.Vector3(piece.angularVelocity[0], piece.angularVelocity[1], piece.angularVelocity[2]).applyQuaternion((piece.root as THREE.Object3D).quaternion.clone().invert())
  const [hx, hy, hz] = piece.halfExtents
  let fastest = 0
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) fastest = Math.max(fastest, turn.clone().cross(new THREE.Vector3(sx * hx, sy * hy, hz)).length())
  return fastest
}

/**
 * The pieces of the catalogue that still leave something moving seconds after they were broken to the end, and what: debt found when `broken-catalogue-settles` was
 * written, which only goes down (14 then; 9 once the big debris became rigid bodies, spec 020; 2 since a chip across others stands on the hull of where it touches them, a
 * pile fades from the top down and debris is laid by its size: the two showers). A piece fixed leaves the list; a new piece never enters it. The two showers: the valve knob (a cylinder of 2.4 cm, 50 g) now rolls to a
 * stop by its rolling resistance, 0.105 m/s² on the engine's default floor (C_rr g / (1 + k)), but one leaves at 1.2 m/s and stops at about 11 s: right physics, past this
 * window (the default floor has no rolling damping of its own, `terrain-rolling`).
 */
export const UNSETTLED_DEBT: Readonly<Record<string, 'debris' | 'piece'>> = {
  // gourmet_counter_small, shower_large and shower left on 2026-11-29 (measured), when a board with no grain started to crack into plates that stay inside it and a part
  // into its own solids (`planFragments`)
}

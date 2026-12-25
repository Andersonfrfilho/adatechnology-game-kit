import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import type { ModelKit, Parent } from './kit'
import { placeSight, sightFoot } from './sight'

/**
 * A pistol's iron sights: a post at the front and, at the rear, a block with a notch the eye sees the post through, their tops level. `dots`: a white dot on the post and one on each
 * side of the notch; `fiber`: a red lit end on the post and green ones at the rear; `ramp`: a revolver's, a red insert on the post alone; `plain`: bare steel.
 */
export type IronSightLook = 'dots' | 'fiber' | 'ramp' | 'plain'
export interface IronSightSeat {
  readonly parent: Parent
  /** What the sight stands on. */
  readonly support: THREE_NS.Object3D
  /** The middle of the sight along the barrel, in `parent`. */
  readonly x: number
}

/** Metres. The notch is a little wider than the post, so light shows either side of it from an arm's length. */
export const IRON_SIGHTS = {
  height: 0.0065,
  front: { length: 0.0045, width: 0.0034 },
  rear: { length: 0.0075, width: 0.018 },
  notch: { width: 0.0042, depth: 0.0034 },
  dot: { radius: 0.0011, proud: 0.0004, sunk: 0.0006, under: 0.0021 },
} as const
const DOT_SEGMENTS = 14

/** The rear block seen from behind, a rectangle with a square notch let into its top, drawn out along the barrel about its own middle. */
const notchedBlock = (kit: ModelKit, height: number): THREE_NS.BufferGeometry => {
  const { rear, notch } = IRON_SIGHTS
  return sharedGeometry(kit, `iron-sight-rear:${height.toFixed(5)}`, () => {
    const half = rear.width / 2, top = height / 2, gap = notch.width / 2, floor = top - notch.depth, slant = half - 0.0016
    const shape = new kit.THREE.Shape()
    shape.moveTo(-half, -top)
    for (const [across, up] of [[half, -top], [half, 0], [slant, top], [gap, top], [gap, floor], [-gap, floor], [-gap, top], [-slant, top], [-half, 0]] as const) shape.lineTo(across, up)
    const geometry = new kit.THREE.ExtrudeGeometry(shape, { depth: rear.length, bevelEnabled: false })
    return geometry.translate(0, 0, -rear.length / 2).rotateY(Math.PI / 2)
  })
}

/** Where the two sights of each gun stand, measured once a gun (`gun`, the name its own outlines are shared by). */
const feet = new WeakMap<ModelKit, Map<string, { readonly rear: number; readonly front: number }>>()

/** Builds both sights; returns them front first, as `ModelParts.sights` lists them. */
export const buildIronSights = (kit: ModelKit, options: { readonly front: IronSightSeat; readonly rear: IronSightSeat; readonly look: IronSightLook; readonly gun?: string }): THREE_NS.Mesh[] => {
  const { M, THREE } = kit
  const { front, rear } = options
  const look = kit.ironSights ?? options.look
  const { dot } = IRON_SIGHTS
  const rearSpec = { length: IRON_SIGHTS.rear.length, width: IRON_SIGHTS.rear.width, x: rear.x }
  const guns = feet.get(kit) ?? new Map<string, { readonly rear: number; readonly front: number }>()
  feet.set(kit, guns)
  const stands = (options.gun === undefined ? undefined : guns.get(options.gun)) ?? {
    rear: sightFoot(kit, rear.parent, rear.support, rearSpec),
    front: sightFoot(kit, front.parent, front.support, { ...IRON_SIGHTS.front, x: front.x }),
  }
  if (options.gun !== undefined) guns.set(options.gun, stands)
  const { rear: foot, front: frontFoot } = stands
  // the tops level, whatever each one stands on: the lower stands taller
  const inFront = (y: number): number => front.parent.worldToLocal(rear.parent.localToWorld(new THREE.Vector3(rear.x, y, 0))).y
  const level = Math.max(frontFoot, inFront(foot)) + IRON_SIGHTS.height
  const post = placeSight(kit, front.parent, front.support, { ...IRON_SIGHTS.front, height: level - frontFoot, material: M.dark, x: front.x }, frontFoot)
  const height = level - inFront(foot)
  const block = new THREE.Mesh(notchedBlock(kit, height), M.dark)
  block.castShadow = block.receiveShadow = true
  block.position.set(rear.x, foot + height / 2, 0)
  block.userData['sight'] = true
  rear.parent.add(block)
  if (look !== 'plain') {
    const paint = (seat: IronSightSeat, length: number, y: number, z: number, material: THREE_NS.Material): void => {
      kit.cylinderX(seat.parent, dot.radius, dot.proud + dot.sunk, material, seat.x - length / 2 + (dot.sunk - dot.proud) / 2, y, z, DOT_SEGMENTS).userData['sight'] = true
    }
    const ear = (IRON_SIGHTS.notch.width / 2 + IRON_SIGHTS.rear.width / 2) / 2
    paint(front, IRON_SIGHTS.front.length, level - dot.under, 0, look === 'dots' ? M.sightDot : M.fiberRed)
    if (look !== 'ramp') for (const side of [-1, 1]) paint(rear, IRON_SIGHTS.rear.length, foot + height - dot.under, side * ear, look === 'fiber' ? M.fiberGreen : M.sightDot)
  }
  return [post.mesh, block]
}

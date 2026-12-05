import type { Hex, Kit } from '../kernel-types.js'

/** Where a lid turns and how wide its hinge is, in the item's frame (x across, z back). */
export interface LidHingeOptions {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly width: number
  readonly color: Hex
}

const HINGE_THICKNESS = 0.03

/**
 * The hinge block of a round lid: a round lid meets its rim at one point of its edge, so without a block there the open lid floats off the rim. The block sits on the
 * hinge line, drawn with the body (not the lid), and the lid turns about its axis.
 */
export function drawLidHinge(kit: Kit, hinge: LidHingeOptions): void {
  kit.b('plain', hinge.x, hinge.y - HINGE_THICKNESS / 2, hinge.z, hinge.width, HINGE_THICKNESS, HINGE_THICKNESS, hinge.color)
}

import type { Hex, MountShortcuts } from '../kernel-types.js'

/** What a vessel is drawn with: the box and the cylinder of a builder's kit. */
export type VesselDrawer = {
  b: MountShortcuts['b']
  c: (mat: string, x: number, y: number, z: number, r: number, h: number, color: Hex) => void
}

/** A ring of boards standing round an axis: the wall of a round vessel. `outerRadius` is the radius of the corners of its outside. */
export type StaveRingOptions = {
  readonly material: string
  readonly color: Hex
  readonly outerRadius: number
  readonly thickness: number
  /** Where the ring starts along its axis (up from the floor for a vertical ring). */
  readonly start: number
  readonly length: number
  readonly staves?: number
  /** The axis of the ring: `y` stands on the floor (a bin), `z` lies along the depth of the piece (the drum of a washing machine, centred at `[x, y]`). */
  readonly axis?: 'y' | 'z'
  readonly centre?: readonly [number, number]
}

/** Boards in a ring when the options do not say. */
const DEFAULT_STAVES = 14

/** Distance from the axis to the middle of the outside of a flat board of the ring. */
const apothemOf = (outerRadius: number, staves: number): number => outerRadius * Math.cos(Math.PI / staves)

/**
 * The wall of a round vessel as boards, each turned to face the axis, thick at the real thickness of the object: a bin, a basket, a tub, the drum of a machine. Round
 * and hollow in one: the middle of the ring is empty, so a shot goes in and the inside is there to see. Neighbours meet at the middle of their thickness and never share a face.
 */
export function drawStaveRing(draw: Pick<VesselDrawer, 'b'>, options: StaveRingOptions): void {
  const { material, color, outerRadius, thickness, start, length, staves = DEFAULT_STAVES, axis = 'y', centre = [0, 0] } = options
  const middle = apothemOf(outerRadius, staves) - thickness / 2
  const width = 2 * middle * Math.tan(Math.PI / staves)
  for (let k = 0; k < staves; k++) {
    const angle = (2 * Math.PI * k) / staves
    const across = centre[0] + middle * Math.cos(angle)
    const along = centre[1] + middle * Math.sin(angle)
    if (axis === 'y') draw.b(material, across, start, along, thickness, length, width, color, -angle)
    else draw.b(material, across, along - width / 2, start + length / 2, thickness, width, length, color, 0, 0, angle)
  }
}

/** A round vessel open on top: a floor and the ring of its wall standing on it. `floorThickness` defaults to the wall's. */
export type StaveVesselOptions = Omit<StaveRingOptions, 'axis' | 'centre' | 'start' | 'length'> & {
  readonly height: number
  readonly floorThickness?: number
}

/** The floor of a vessel is as wide as the middle of its wall, so the corners of the boards stand a little over it, never under it. */
export function drawStaveVessel(draw: VesselDrawer, options: StaveVesselOptions): void {
  const { height, floorThickness = options.thickness, staves = DEFAULT_STAVES, ...ring } = options
  draw.c(ring.material, 0, 0, 0, apothemOf(ring.outerRadius, staves), floorThickness, ring.color)
  drawStaveRing(draw, { ...ring, staves, start: floorThickness, length: height - floorThickness })
}

/** A crate open on top, with the boards of its sides spaced as a slatted crate has them: a floor, and `slats` boards a side with a gap between. */
export type OpenCrateOptions = {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly width: number
  readonly height: number
  readonly depth: number
  readonly color: Hex
  /** Turn of the whole crate about its middle, radians. */
  readonly yaw: number
}

const CRATE_BOARD = 0.018
const CRATE_SLATS = 3

/** Draws the crate of `options` turned about its own middle: each board is placed where the turn takes it, so the boards stay a crate. */
export function drawOpenCrate(draw: Pick<VesselDrawer, 'b'>, options: OpenCrateOptions): void {
  const { x, y, z, width, height, depth, color, yaw } = options
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const board = (offsetX: number, offsetY: number, offsetZ: number, sizeX: number, sizeY: number, sizeZ: number): void =>
    draw.b('plain', x + offsetX * cos + offsetZ * sin, y + offsetY, z - offsetX * sin + offsetZ * cos, sizeX, sizeY, sizeZ, color, yaw)
  board(0, 0, 0, width, CRATE_BOARD, depth)
  const wallHeight = height - CRATE_BOARD
  const slatHeight = wallHeight / (CRATE_SLATS * 2 - 1)
  const sideX = (width - CRATE_BOARD) / 2
  const sideZ = (depth - CRATE_BOARD) / 2
  for (let slat = 0; slat < CRATE_SLATS; slat++) {
    const slatY = CRATE_BOARD + slat * 2 * slatHeight
    board(-sideX, slatY, 0, CRATE_BOARD, slatHeight, depth)
    board(sideX, slatY, 0, CRATE_BOARD, slatHeight, depth)
    board(0, slatY, sideZ, width - 2 * CRATE_BOARD, slatHeight, CRATE_BOARD)
    board(0, slatY, -sideZ, width - 2 * CRATE_BOARD, slatHeight, CRATE_BOARD)
  }
}

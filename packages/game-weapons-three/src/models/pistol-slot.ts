import type * as THREE_NS from 'three'

import type { ModelKit, Parent } from './kit'
import { alongBarrel, drawn } from './pistol-outline'

/** The way a hammer has into the rear of a slide: open behind and below, with the firing pin at its end. Metres, in the slide's frame (its rear at x 0, its middle at y 0). */
export interface HammerSlot {
  readonly depth: number
  readonly top: number
  readonly half: number
}

/** How much the rear block stays inside the slide's own faces, so that the two never lie in one plane. */
const INSET = 0.00015
const FLOOR = 0.003
const PIN = 0.0021

type SlideBlock = { readonly length: number; readonly height: number; readonly width: number; readonly metal: THREE_NS.Material; readonly slot: HammerSlot | null }

/** A slide's rounded block from its rear to `length`, with the hammer's slot cut in its rear when it has one; as round as `kit.roundness` says. */
export const slideBlock = (kit: ModelKit, slide: Parent, { length, height, width, metal, slot }: SlideBlock): void => {
  if (!slot) {
    kit.box(slide, length, height, width, metal, length / 2, 0, 0)
    return
  }
  const { depth, top, half } = slot
  const round = Math.min(length - depth, height, width) * (kit.roundness ?? 0.2)
  kit.box(slide, length - depth, height, width, metal, (length + depth) / 2, 0, 0)
  const side = width / 2 - INSET, up = height / 2 - INSET
  const under = Math.min(round, side - half - 0.0008)
  const key = `slot:${[length, height, width, round, depth, top, half].map((value) => value.toFixed(5)).join()}`
  const section = (shape: THREE_NS.Shape): void => {
    shape.moveTo(-half, -up)
    shape.lineTo(-half, top)
    shape.lineTo(half, top)
    shape.lineTo(half, -up)
    shape.lineTo(side - under, -up)
    shape.absarc(side - under, -up + under, under, -Math.PI / 2, 0, false)
    shape.absarc(side - round, up - round, round, 0, Math.PI / 2, false)
    shape.absarc(-side + round, up - round, round, Math.PI / 2, Math.PI, false)
    shape.absarc(-side + under, -up + under, under, Math.PI, Math.PI * 1.5, false)
  }
  drawn(kit, slide, alongBarrel(kit, key, section, 0, depth + Math.max(round, FLOOR)), metal)
  // a block as round as it is wide ends in a dome: the slot has its own flat end there
  const domed = side - round < half
  const { roundness } = kit
  kit.roundness = 0
  if (domed) kit.box(slide, FLOOR, top + up, half * 2 + 0.0008, metal, depth - 0.0003 + FLOOR / 2, (top - up) / 2 + 0.0003, 0)
  kit.roundness = roundness
  kit.cylinderX(slide, PIN, 0.0012, kit.M.steelL, depth - 0.0007, top - PIN - 0.0014, 0, 14)
}

/** A line cut across both flanks of a slide; over the slot, one strip on each side of it. */
export const slideCut = (kit: ModelKit, slide: Parent, cut: { readonly x: number; readonly y: number; readonly wide: number; readonly high: number; readonly across: number; readonly tilt?: number }, slot: HammerSlot | null): void => {
  const { x, y, wide, high, across, tilt = 0 } = cut
  const reach = wide / 2 + (high / 2) * Math.abs(Math.sin(tilt))
  if (!slot || x - reach > slot.depth) {
    kit.box(slide, wide, high, across, kit.M.dark, x, y, 0, tilt)
    return
  }
  const deep = Math.min(0.003, across / 2 - slot.half - 0.0006)
  for (const side of [1, -1]) kit.box(slide, wide, high, deep, kit.M.dark, x, y, side * (across / 2 - deep / 2), tilt)
}

// A wire strung between two points the host moves (a drop from a pole to a house): drawn as a tube along the shape its span takes between them (`solveSpan` of
// game-interactables), rewritten in place when an end moves. Past its material's strength it snaps at the end that pulls the harder, and from then on hangs from
// the end that held, down to the ground and along it (`hangTail`).
import type { Span, SpanShape } from '@adatechnology/game-interactables'
import { createSpanCord } from '@adatechnology/game-shapes-three'

import type { ThreeLib, ThreeNS, Vec3 } from './types'

export type SpanWireOptions = {
  readonly span: Span
  /** Radius the wire is drawn with, metres. */
  readonly radius: number
  readonly material: ThreeNS.Material
  /** Points along the wire (default 16). */
  readonly segments?: number
  /** Sides of the tube (default 5). */
  readonly radialSegments?: number
  /** Height of the ground under a point of the frame the ends are given in. */
  readonly ground?: (x: number, z: number) => number
  /** Called once, when the wire snaps. */
  readonly onSnap?: (end: 'from' | 'to', shape: SpanShape) => void
}

export type SpanWire = {
  /** The tube, in the frame the ends are given in (add it to that frame's object). */
  readonly mesh: ThreeNS.Mesh
  /** The end it snapped at, null while it holds. */
  readonly snapped: 'from' | 'to' | null
  /** Draws the wire between where its ends are now; returns the shape it took, or null when neither end moved. */
  update(from: Vec3, to: Vec3): SpanShape | null
  dispose(): void
}

/** A wire between two points that hangs as its span does and snaps past its material's strength. */
export function createSpanWire(THREE: ThreeLib, options: SpanWireOptions): SpanWire {
  return createSpanCord(THREE, { ...options, name: 'span-wire' })
}

import type { Hex } from '../kernel-types.js'

/** Thickness of the back a mirror's glass is glued to, metres: its front face stands 5 mm clear of the wall plane the house sinks the mirror's back into (CLAUDE.md §13). */
const BACK_BOARD = 0.01
/** Thickness of the mirror glass, metres. */
const GLASS = 0.004
/** Width of the frame's bars, metres. */
const FRAME_BAR = 0.02
/** Colour of the glass until the reflection loads. */
const GLASS_COLOR = 0x9aa4a8

type BoxDrawing = (material: string, x: number, y: number, z: number, w: number, h: number, d: number, color: Hex) => unknown

export interface MirrorPanelParams {
  /** Where the panel stands: `y` its lower edge, `z` the middle of its depth. */
  readonly y: number
  readonly z: number
  readonly width: number
  readonly height: number
  /** Depth of the whole panel, back board to the front of the frame. */
  readonly depth: number
  readonly frameColor: Hex
}

/**
 * A mirror as it is bought (CLAUDE.md §17: the wall mirror and the one of a vanity table are drawn here): a thin board back, the glass glued on it and a frame of
 * four bars around the glass. Drawn as one slab of metal as long as `depth` thick, it was a part no shot could break.
 */
export function drawMirrorPanel(draw: { readonly b: BoxDrawing }, { y, z, width, height, depth, frameColor }: MirrorPanelParams): void {
  const back = z - depth / 2
  const frameDepth = depth - BACK_BOARD
  const frameZ = back + BACK_BOARD + frameDepth / 2
  draw.b('wood', 0, y, back + BACK_BOARD / 2, width, height, BACK_BOARD, frameColor)
  draw.b('glass', 0, y + FRAME_BAR, back + BACK_BOARD + GLASS / 2, width - 2 * FRAME_BAR, height - 2 * FRAME_BAR, GLASS, GLASS_COLOR)
  for (const side of [-1, 1]) draw.b('metal', side * (width - FRAME_BAR) / 2, y, frameZ, FRAME_BAR, height, frameDepth, frameColor)
  draw.b('metal', 0, y, frameZ, width - 2 * FRAME_BAR, FRAME_BAR, frameDepth, frameColor)
  draw.b('metal', 0, y + height - FRAME_BAR, frameZ, width - 2 * FRAME_BAR, FRAME_BAR, frameDepth, frameColor)
}

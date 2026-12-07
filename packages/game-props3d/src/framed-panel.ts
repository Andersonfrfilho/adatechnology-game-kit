/** Thickness of the board a framed panel's face lies on (hardboard back of a picture, the back a mirror's glass is glued to), metres. */
const BACK_BOARD = 0.01
/** Thickness of the glass over the face, metres. */
const GLASS = 0.004
/** Width of the frame's bars when the panel does not say, metres. */
const FRAME_BAR = 0.02
/** Gap between the back board and the glass, where a print lies, metres: the print stands half of it off each, wider than the depth buffer tells apart (CLAUDE.md §13). */
const PRINT_GAP = 0.004

/** Draws one box: `y` its lower edge, `rx` its turn about x round its own middle (the kit's `box`). */
export type PanelBoxDrawing = (material: 'wood' | 'glass' | 'metal', x: number, y: number, z: number, w: number, h: number, d: number, color: number, ry: number, rx: number) => unknown

export interface FramedPanelParams {
  /** Where the panel stands: `y` its lower edge, `z` the middle of its depth, before it leans. */
  readonly y: number
  readonly z: number
  readonly width: number
  readonly height: number
  /** Depth of the whole panel, back board to the front of the frame. */
  readonly depth: number
  /** What the frame is made of: wood for a picture, metal for a bathroom mirror. */
  readonly frame: 'wood' | 'metal'
  readonly frameColor: number
  /** Colour of the back board (the mount of a print; a mirror's back is the frame's colour). */
  readonly backColor: number
  readonly glassColor: number
  /** Width of the frame's bars (default 2 cm). */
  readonly bar?: number
  /** A print lies between the back board and the glass (a picture): the glass stands `PRINT_GAP` off the board. A mirror's glass is glued on it. */
  readonly print?: boolean
  /** The panel leans back by this angle about its middle, radians (a floor mirror against the wall): negative tops away from the front. It takes the room a slab of its size turned so takes. */
  readonly lean?: number
}

/** Where a framed panel's print goes (behind the glass, on the back board), in the frame of the panel before it leans: `z` of its plane. */
export const framedPanelPrintZ = (z: number, depth: number): number => z - depth / 2 + BACK_BOARD + PRINT_GAP / 2

/**
 * A framed panel as it is bought: a thin back board, the glass over it and a frame of four bars round the glass (a picture, a wall mirror, a floor mirror, the
 * mirror of a vanity table). Every part is as thick as the real one, so a round breaks the glass and splinters the bars and the back; drawn as one slab of wood or
 * metal the whole depth of the panel, it was a part no shot could break and whose glass shards were the colour of the mount.
 */
export function drawFramedPanel(box: PanelBoxDrawing, params: FramedPanelParams): void {
  const { y, z, width, height, depth, frame, frameColor, backColor, glassColor, bar = FRAME_BAR, lean = 0, print = false } = params
  const board = BACK_BOARD
  const back = z - depth / 2
  const frameDepth = depth - board
  const frameZ = back + board + frameDepth / 2
  const cos = Math.cos(lean)
  const sin = Math.sin(lean)
  // each box keeps its place in the panel as the panel leans about its middle: the box's middle turns with it, and the box turns about that middle
  const middle = y + height / 2
  const put = (material: 'wood' | 'glass' | 'metal', x: number, by: number, bz: number, w: number, h: number, d: number, color: number): void => {
    const my = by + h / 2 - middle
    const mz = bz - z
    box(material, x, middle + my * cos - mz * sin - h / 2, z + my * sin + mz * cos, w, h, d, color, 0, lean)
  }
  put('wood', 0, y, back + board / 2, width, height, board, backColor)
  put('glass', 0, y + bar, back + board + (print ? PRINT_GAP : 0) + GLASS / 2, width - 2 * bar, height - 2 * bar, GLASS, glassColor)
  for (const side of [-1, 1]) put(frame, side * (width - bar) / 2, y, frameZ, bar, height, frameDepth, frameColor)
  put(frame, 0, y, frameZ, width - 2 * bar, bar, frameDepth, frameColor)
  put(frame, 0, y + height - bar, frameZ, width - 2 * bar, bar, frameDepth, frameColor)
}

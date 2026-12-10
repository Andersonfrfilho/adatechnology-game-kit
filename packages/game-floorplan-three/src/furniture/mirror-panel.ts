import { drawFramedPanel } from '@adatechnology/game-props3d'

import type { Hex } from '../kernel-types.js'

/** Colour of the glass until the reflection loads. */
const GLASS_COLOR = 0x9aa4a8

type BoxDrawing = (material: string, x: number, y: number, z: number, w: number, h: number, d: number, color: Hex, ry?: number, rx?: number) => unknown

export interface MirrorPanelParams {
  /** Where the panel stands: `y` its lower edge, `z` the middle of its depth. */
  readonly y: number
  readonly z: number
  readonly width: number
  readonly height: number
  /** Depth of the whole panel, back board to the front of the frame. */
  readonly depth: number
  readonly frameColor: Hex
  /** What the frame is made of (default metal: a bathroom mirror's). */
  readonly frame?: 'wood' | 'metal'
  /** Width of the frame's bars (default 2 cm). */
  readonly bar?: number
  /** Lean back about the middle of the lower edge, radians (a floor mirror against the wall). */
  readonly lean?: number
}

/**
 * A mirror as it is bought (CLAUDE.md §17: the wall mirror, the floor mirror and the one of a vanity table are drawn here): a thin board back, the glass glued on it
 * and a frame of four bars around the glass, the framed panel of the props (`drawFramedPanel`, which pictures are drawn with too). Drawn as one slab of metal or wood
 * as long as `depth` thick, it was a part no shot could break.
 */
export function drawMirrorPanel(draw: { readonly b: BoxDrawing }, { y, z, width, height, depth, frameColor, frame = 'metal', bar, lean }: MirrorPanelParams): void {
  drawFramedPanel((material, x, by, bz, w, h, d, color, ry, rx) => draw.b(material, x, by, bz, w, h, d, color, ry, rx), {
    y, z, width, height, depth, frame, frameColor, backColor: frameColor, glassColor: GLASS_COLOR, ...(bar !== undefined ? { bar } : {}), ...(lean !== undefined ? { lean } : {}),
  })
}

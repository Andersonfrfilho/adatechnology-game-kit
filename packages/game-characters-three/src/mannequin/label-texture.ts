import type { THREE_NS, Three } from '../three'

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`

/** A sewn label: `text` on its field, in a border. Null where there is no page to draw it on (the tests): the piece is then of the field's colour. */
export const labelTexture = (THREE: Three, look: { readonly text: string; readonly field: number; readonly border: number }, [width, height]: readonly [number, number], /** Its border in view round it. */ isFramed = true): THREE_NS.Texture | null => {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const edge = Math.round(height * 0.08)
  pen.fillStyle = css(isFramed ? look.border : look.field)
  pen.fillRect(0, 0, width, height)
  pen.fillStyle = css(look.field)
  pen.fillRect(edge, edge, width - 2 * edge, height - 2 * edge)
  pen.fillStyle = css(look.border)
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = `bold ${Math.round(height * 0.62)}px sans-serif`
  pen.fillText(look.text, width / 2, height * 0.54, width - 4 * edge)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

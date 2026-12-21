/**
 * The numbers of the physical-fall page on the screen (owner, 2026-12-21: "mostrador na tela"): the ragdoll physics of the frame (mean and 95th percentile over the last 2 s), the frame
 * (ms and fps) and the bodies in the ragdoll. Plain DOM over the page, as the fight's vitals (`createVitalsHud`); nothing takes the mouse; text only. The numbers come from the module.
 */

export type QuedaFisicaHud = {
  /** Writes the lines (the same text is not written again). */
  show(lines: readonly string[]): void
  dispose(): void
}

const STYLE = '.qfh{position:fixed;top:56px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:30;font:13px/1.35 ui-monospace,monospace;color:#f4f4f4;background:rgba(0,0,0,.6);padding:6px 12px;border-radius:6px;white-space:pre}'

export const createQuedaFisicaHud = (): QuedaFisicaHud => {
  const doc = (globalThis as { document?: Document }).document
  let root: HTMLDivElement | null = null
  let textNode: Text | null = null
  let last = ''
  return {
    show(lines) {
      const text = lines.join('\n')
      if (text === last || !doc?.body) return
      last = text
      if (!root) {
        root = doc.createElement('div')
        root.className = 'qfh'
        root.dataset['testid'] = 'queda-fisica-numbers'
        const style = doc.createElement('style')
        style.textContent = STYLE
        textNode = doc.createTextNode('')
        root.append(style, textNode)
        doc.body.appendChild(root)
      }
      if (textNode) textNode.data = text
    },
    dispose() {
      root?.remove()
      root = null
      textNode = null
      last = ''
    },
  }
}

import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleHost } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'

/**
 * The region of the body under the aim, read on the screen of the play mode (owner, 2026-12-22): a line under the crosshair with the region a punch pressed now is thrown at (`PunchAim.mark`) and a small dot on the point of
 * contact, green where the line itself meets the region, amber where it is only the nearest. Off unless the area asks for it (`MannequinTestOptions.aimReadout`; the page: `?mira=1`). It only
 * reads: no blow is moved by it.
 */

type Locale = 'en' | 'pt-BR'
/** What the readout draws: the choice a punch pressed now is thrown with (`PunchAim.mark`). */
export type ShownMark = { readonly region: pure.AimRegion; readonly direct: boolean; readonly point: readonly [number, number, number] }

export type AimReadout = {
  /** Draws the frame's mark; null with nobody in reach. */
  show(mark: ShownMark | null): void
  /** Takes the line and the dot away (the mode ended). */
  hide(): void
}

const DOT_RADIUS = 0.014
/** The dot is this much larger in third person, seen from about four metres. */
const THIRD_DOT = 3
const DOT_DIRECT = 0x4dff88
const DOT_NEAR = 0xffb84d

const NAMES: Readonly<Record<Locale, Readonly<Record<pure.AimRegion, string>>>> = {
  en: {
    head: 'head', neck: 'neck', chest: 'chest', ribsL: 'left ribs', ribsR: 'right ribs', stomach: 'stomach', pelvis: 'hips',
    upperArmL: 'left shoulder/upper arm', upperArmR: 'right shoulder/upper arm', forearmL: 'left forearm', forearmR: 'right forearm', handL: 'left hand', handR: 'right hand',
    thighL: 'left thigh', thighR: 'right thigh', shinL: 'left shin', shinR: 'right shin', footL: 'left foot', footR: 'right foot',
  },
  'pt-BR': {
    head: 'cabeça', neck: 'pescoço', chest: 'peito', ribsL: 'costelas esquerdas', ribsR: 'costelas direitas', stomach: 'barriga', pelvis: 'quadril',
    upperArmL: 'ombro/braço esquerdo', upperArmR: 'ombro/braço direito', forearmL: 'antebraço esquerdo', forearmR: 'antebraço direito', handL: 'mão esquerda', handR: 'mão direita',
    thighL: 'coxa esquerda', thighR: 'coxa direita', shinL: 'canela esquerda', shinR: 'canela direita', footL: 'pé esquerdo', footR: 'pé direito',
  },
}
const WORDS: Readonly<Record<Locale, { readonly aim: string; readonly near: string; readonly nobody: string }>> = {
  en: { aim: 'Aim', near: 'nearest', nobody: 'nobody in reach' },
  'pt-BR': { aim: 'Mira', near: 'mais próxima', nobody: 'ninguém ao alcance' },
}

const STYLE =
  'position:fixed;top:calc(50% + 26px);left:50%;transform:translateX(-50%);pointer-events:none;z-index:30;font:12px/1.25 system-ui,sans-serif;color:#f4f4f4;text-shadow:0 1px 2px #000;background:rgba(0,0,0,.45);padding:2px 8px;border-radius:4px;white-space:nowrap'

export const createAimReadout = (locale: Locale, host: () => ModuleHost | null): AimReadout => {
  let line: HTMLDivElement | null = null
  let dot: THREE_NS.Mesh<THREE_NS.SphereGeometry, THREE_NS.MeshBasicMaterial> | null = null
  let last = ''

  const write = (region: pure.AimRegion | null, direct: boolean): void => {
    const key = `${region}${direct}`
    const doc = (globalThis as { document?: Document }).document
    if (key === last || !doc?.body) return
    last = key
    if (!line) {
      line = doc.createElement('div')
      line.style.cssText = STYLE
      line.dataset['testid'] = 'mannequin-aim'
      doc.body.appendChild(line)
    }
    // what the checks read
    line.dataset['region'] = region ?? ''
    line.dataset['direct'] = String(direct)
    const words = WORDS[locale]
    line.textContent = `${words.aim}: ${region ? NAMES[locale][region] : words.nobody}${region && !direct ? ` (${words.near})` : ''}`
  }

  return {
    show(mark) {
      const at = host()
      if (!at) return
      write(mark?.region ?? null, mark?.direct ?? false)
      if (!dot) {
        const THREE = at.THREE as Three
        dot = new THREE.Mesh(new THREE.SphereGeometry(DOT_RADIUS, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
        dot.name = 'play-aim-contact'
        dot.renderOrder = 30
        ;(at.scene as THREE_NS.Object3D).add(dot)
      }
      dot.visible = mark !== null
      if (!mark) return
      dot.position.set(...mark.point)
      dot.scale.setScalar(at.player().cameraMode === 'third' ? THIRD_DOT : 1)
      dot.material.color.setHex(mark.direct ? DOT_DIRECT : DOT_NEAR)
    },
    hide() {
      line?.remove()
      line = null
      last = ''
      if (dot) discardObject3D(dot)
      dot = null
    },
  }
}

/**
 * What the eye sees through a fitted optic in first person, aimed: its reticle lit at the centre of the screen, which is where the shot goes (the shot leaves the camera along its look),
 * whatever the gun in the hands does. A dot or holographic sight is only the reticle; a telescopic one (by its reticle) is also its eyepiece: the view the camera zoomed, in a round window
 * with a dark surround, and the camera draws from past the muzzle on, so the gun and its front sight are not in the glass (no second render of the scene). A gun on the first-person layer
 * is drawn by a lens of its own, which the camera's near plane does not cut: the camera is left alone there, or it would only lose the wall and whoever is near.
 */
import type * as THREE_NS from 'three'
import type { Arsenal, AttachmentDef, WeaponId } from '@adatechnology/game-weapons'

export type Reticle = NonNullable<AttachmentDef['optic']>['reticle']

/** The share of the way to the sights from which the eye is on the glass. */
const ON_THE_GLASS = 0.85
/** How far past the weapon's own length the camera starts to draw through a telescopic sight, metres: a muzzle device or a suppressor put on it. */
const PAST_MUZZLE = 0.35
/** Radius of the eyepiece's window, vmin. */
const EYEPIECE = 42

const RED = '#ff2a1e'
const ink = (d: string, width: number): string => `<path d="${d}" stroke="#050505" stroke-width="${width}" fill="none"/>`
const lit = (r: number): string => `<circle r="${r}" fill="${RED}"/>`
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1)

/** Each reticle in a box of 100 units across with the point of aim at its centre (0, 0), and its breadth on the screen, vmin. */
export const RETICLES: Readonly<Record<Reticle, { readonly size: number; readonly body: string; readonly telescopic: boolean }>> = {
  dot: { size: 8, telescopic: false, body: `<circle r="10" fill="${RED}" opacity=".3"/>${lit(5.5)}` },
  holo: { size: 10, telescopic: false, body: `<circle r="30" stroke="${RED}" stroke-width="3" fill="none"/><path d="M0-38V-24M0 38V24M-38 0H-24M38 0H24" stroke="${RED}" stroke-width="3"/>${lit(3)}` },
  chevron: { size: EYEPIECE * 2, telescopic: true, body: `${ink('M-50 0H-14M50 0H14M0 50V14', 0.8)}${ink('M0 3V14M-6 8H6M-4 12H4', 0.3)}<path d="M-2.6 3.4L0 0L2.6 3.4" stroke="${RED}" stroke-width=".9" fill="none" stroke-linejoin="miter"/>` },
  duplex: { size: EYEPIECE * 2, telescopic: true, body: `${ink('M-50 0H-16M50 0H16M0 50V16M0-50V-16', 1.4)}${ink('M-16 0H16M0-16V16', 0.25)}${lit(0.7)}` },
  mildot: { size: EYEPIECE * 2, telescopic: true, body: `${ink('M-50 0H-30M50 0H30M0 50V30M0-50V-30', 1.4)}${ink('M-30 0H30M0-30V30', 0.25)}${range(4).map((i) => [`cx="${i * 6}"`, `cx="${-i * 6}"`, `cy="${i * 6}"`, `cy="${-i * 6}"`].map((at) => `<circle ${at} r=".9" fill="#050505"/>`).join('')).join('')}${lit(0.7)}` },
}

/** The reticle of the optic among `parts`, none with a switched dot that is off. */
export const reticleOf = (arsenal: Arsenal, parts: readonly { readonly id: string; readonly on?: boolean }[]): Reticle | null => {
  for (const part of parts) {
    const optic = arsenal.attachments.get(part.id)?.optic
    if (optic) return optic.switched && part.on === false ? null : optic.reticle
  }
  return null
}

export interface OpticViewState {
  readonly weapon: WeaponId
  readonly parts: readonly { readonly id: string; readonly on?: boolean }[]
  /** 0..1 of the way to the sights. */
  readonly aim: number
  /** The eye is on the gun's sights: first person, the gun at the shoulder and nothing moving it off. */
  readonly sighting: boolean
  /** The gun is drawn on the first-person layer, over the world, not by the world's camera. */
  readonly onLayer?: boolean
}

export interface OpticView {
  update(state: OpticViewState): void
  dispose(): void
}

export const createOpticView = (arsenal: Arsenal, camera: THREE_NS.PerspectiveCamera): OpticView => {
  let root: HTMLElement | null = null
  let shown: Reticle | null = null
  /** The camera's near plane before the glass, and what it was set to. */
  let near: { readonly was: number; readonly set: number } | null = null

  const setNear = (to: number | null): void => {
    if (to === (near?.set ?? null)) return
    // whoever changed it meanwhile (the view was switched) keeps theirs
    const was = near && camera.near === near.set ? near.was : camera.near
    near = to === null ? null : { was, set: to }
    camera.near = to ?? was
    camera.updateProjectionMatrix()
  }

  const draw = (reticle: Reticle | null): void => {
    if (reticle === shown) return
    shown = reticle
    root?.remove()
    root = null
    if (!reticle) return
    const { size, body, telescopic } = RETICLES[reticle]
    root = document.createElement('div')
    root.dataset['testid'] = 'optic-view'
    root.dataset['reticle'] = reticle
    root.style.cssText = 'position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden'
    const centred = (breadth: number): string => `position:absolute;left:50%;top:50%;width:${breadth}vmin;height:${breadth}vmin;transform:translate(-50%,-50%)`
    const eyepiece = telescopic ? `<div style="${centred(EYEPIECE * 2)};border-radius:50%;box-shadow:0 0 0 200vmax rgba(0,0,0,.97),inset 0 0 4vmin 1.5vmin rgba(0,0,0,.75),0 0 0 .6vmin #000"></div>` : ''
    root.innerHTML = `${eyepiece}<svg viewBox="-50 -50 100 100" style="${centred(size)}${telescopic ? ';border-radius:50%' : ''}">${body}</svg>`
    document.body.appendChild(root)
  }

  return {
    update({ weapon, parts, aim, sighting, onLayer }) {
      const reticle = sighting && aim >= ON_THE_GLASS ? reticleOf(arsenal, parts) : null
      draw(reticle)
      setNear(reticle && !onLayer && RETICLES[reticle].telescopic ? (arsenal.weapons.get(weapon)?.dimensions?.length ?? 1) + PAST_MUZZLE : null)
    },
    dispose() {
      draw(null)
      setNear(null)
    },
  }
}

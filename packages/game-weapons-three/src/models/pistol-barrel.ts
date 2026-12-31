import { CALIBERS } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import { BORE_NAME, boreLiner } from './bore'
import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'
import { heatify } from './kit'
import { alongBarrel, drawn } from './pistol-outline'
import type { OutlineSolid } from './pistol-outline'
import type { ModelParts } from './types'

const NINE_LUGER_LENGTH = 29.7
/** The length of the round named by `caliber` (the calibre's label, a decimal comma allowed), metres; a 9×19's where the SDK has no such round. */
export const cartridgeLengthOf = (caliber: string | undefined): number => (caliberOf(caliber)?.cartridge?.overallLength ?? NINE_LUGER_LENGTH) / 1000
const caliberOf = (caliber: string | undefined): (typeof CALIBERS)[number] | undefined => {
  const text = (caliber ?? '').replace(',', '.')
  return text ? CALIBERS.find(({ label }) => label.startsWith(text)) : undefined
}
const NINE_LUGER_BULLET = 9.02
/** The radius of the hole a bullet of `caliber` leaves by, metres. */
export const boreRadiusOf = (caliber: string | undefined): number => (caliberOf(caliber)?.diameter ?? NINE_LUGER_BULLET) / 2000

/** How far the hole of a muzzle goes in before its dark bottom, and how thin the metal round it gets, metres. */
export const BORE_DEPTH = 0.0135
const CROWN = 0.0008
const LEAST_WALL = 0.0014
type OpenMuzzle = { readonly from: number; readonly front: number; readonly y: number; readonly radius: number; readonly bore: number; readonly metal: THREE_NS.Material; readonly solids?: readonly OutlineSolid[]; readonly segments?: number }

/** A barrel from `from` to `front` on the axis `y`, hollow from the muzzle as far in as the eye goes: whatever else reaches the muzzle leaves this hole free (`aroundBore`). */
export const openMuzzle = (kit: ModelKit, parent: THREE_NS.Object3D, { from, front, y, radius, bore, metal, solids, segments = 24 }: OpenMuzzle): THREE_NS.Mesh => {
  const { THREE } = kit
  const flare = Math.min(0.0005, (radius - CROWN - bore) / 2)
  const profile = [[radius, from], [radius, front - CROWN], [radius - CROWN, front], [bore + flare, front], [bore, front - CROWN]] as const
  const tube = drawn(kit, parent, sharedGeometry(kit, `muzzle:${segments}:${profile.join(';')}`, () => new THREE.LatheGeometry(profile.map(([across, along]) => new THREE.Vector2(across, along)), segments).rotateZ(-Math.PI / 2)), metal, solids)
  tube.position.y = y
  const depth = BORE_DEPTH - CROWN
  const liner = new THREE.Mesh(sharedGeometry(kit, `muzzle-bore:${segments}:${bore}`, () => boreLiner(THREE, { radius: bore, depth, segments })), kit.M.bore)
  liner.name = BORE_NAME
  // inside the barrel: nothing for a finger to go round
  liner.userData.solids = []
  liner.position.set(front - CROWN, y, 0)
  parent.add(liner)
  return tube
}

/** Leaves the barrel's hole in a cross-section that closes the gun at the muzzle. */
export const aroundBore = (kit: ModelKit, shape: THREE_NS.Shape, y: number, radius: number): void => {
  shape.holes.push(new kit.THREE.Path().absarc(0, y, radius, 0, Math.PI * 2, true) as THREE_NS.Path)
}

/** The round nose of a slide, from `from` to `to`, open round its barrel. */
export const openNose = (kit: ModelKit, slide: THREE_NS.Object3D, nose: { readonly from: number; readonly to: number; readonly top: number; readonly foot: number; readonly half: number; readonly round: number; readonly y: number; readonly radius: number; readonly metal: THREE_NS.Material }): void => {
  const { from, to, top, foot, half, round, y, radius } = nose
  const section = (shape: THREE_NS.Shape): void => {
    shape.moveTo(-half + round, foot)
    shape.absarc(half - round, foot + round, round, -Math.PI / 2, 0, false)
    shape.absarc(half - round, top - round, round, 0, Math.PI / 2, false)
    shape.absarc(-half + round, top - round, round, Math.PI / 2, Math.PI, false)
    shape.absarc(-half + round, foot + round, round, Math.PI, Math.PI * 1.5, false)
    aroundBore(kit, shape, y, radius)
  }
  drawn(kit, slide, alongBarrel(kit, `nose:${[from, to, top, foot, half, round, y, radius].map((value) => value.toFixed(5)).join()}`, section, from, to), nose.metal, [{ center: [(from + to) / 2, (top + foot) / 2, 0], half: [(to - from) / 2, (top - foot) / 2, half], rotation: [0, 0, 0, 1] }])
}
/** How far past the round it throws out a slide goes back, metres. */
const STROKE_PAST_ROUND = 0.008
/** A slide's stroke: back past the whole round it throws out and the next one it picks up. */
export const slideStrokeOf = (length: number, caliber: string | undefined): number => Math.max(length * 0.15, cartridgeLengthOf(caliber) + STROKE_PAST_ROUND)

/** The barrel, which stays with the frame (`group`): the slide runs back over it and leaves it standing out ahead. From `from` along the gun to just past the slide's `length`, on the bore's `y`. */
export const buildFixedBarrel = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, bore: { readonly length: number; readonly from: number; readonly y: number; readonly caliber: string | undefined }): void => {
  const barrel = kit.pivot(group)
  parts.barrel = barrel
  heatify(parts.glow, openMuzzle(kit, barrel, { from: bore.from, front: bore.length + 0.0035, y: bore.y, radius: fixedBarrelRadius(bore.caliber), bore: boreRadiusOf(bore.caliber), metal: kit.M.steel, segments: 18 }))
}
export const fixedBarrelRadius = (caliber: string | undefined): number => Math.max(0.0062, boreRadiusOf(caliber) + CROWN + LEAST_WALL / 2)

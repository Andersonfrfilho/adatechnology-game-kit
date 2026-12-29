import { CALIBERS } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'
import type { ModelParts } from './types'

/** How far into a long gun's mouth the eye goes before the dark of the bore, metres: short enough to stand ahead of the forend of a short submachine gun. */
export const BORE_SEEN = 0.025
/** The thinnest wall left round a bore, and the room an outer piece leaves round the barrel's own hole (two inner faces on one surface would flicker), metres. */
const LEAST_WALL = 0.0012
export const BORE_CLEARANCE = 0.002
/** The strip where the shading turns from a wall into a rim, metres. */
const EDGE = 0.0003
const UNKNOWN = 0.009

/** The radius of the hole a barrel of `caliber` has, metres: the widest load of the calibre (a 12 gauge's slug, not its pellets). */
export const boreOf = (caliber: string | undefined): number => {
  const text = (caliber ?? '').replace(',', '.')
  const widths = text ? CALIBERS.filter(({ label }) => label.startsWith(text)).map(({ diameter }) => diameter / 1000) : []
  if (widths.length > 0) return Math.max(...widths) / 2
  const named = /^(\d+(?:\.\d+)?)×/.exec(text)?.[1]
  return (named ? Number(named) / 1000 : UNKNOWN) / 2
}

/** `boreOf` held inside a barrel of `radius`. */
export const boreIn = (caliber: string | undefined, radius: number): number => Math.min(boreOf(caliber), radius - LEAST_WALL)

export interface BoredPiece {
  readonly radius: number
  /** The radius at the +x end of a cone. */
  readonly radiusEnd?: number
  readonly bore: number
  readonly length: number
  readonly material: THREE_NS.Material
  readonly x: number
  readonly y?: number
  readonly z?: number
  readonly segments?: number
}

/** A round piece along x, as `cylinderX`, with the hole of the bore right through it: whatever stands at a muzzle is one of these, never a solid cylinder. */
export function boredX(kit: ModelKit, parent: THREE_NS.Object3D, { radius, radiusEnd = radius, bore, length, material, x, y = 0, z = 0, segments = 16 }: BoredPiece): THREE_NS.Mesh {
  const { THREE } = kit
  const half = length / 2
  const edge = Math.min(EDGE, length / 4)
  const lean = (radiusEnd - radius) * (edge / length)
  const section = [[bore, -half], [radius, -half], [radius + lean, edge - half], [radiusEnd - lean, half - edge], [radiusEnd, half], [bore, half], [bore, half - edge], [bore, edge - half], [bore, -half]] as const
  const geometry = sharedGeometry(kit, `bored:${segments}:${section.join(';')}`, () => new THREE.LatheGeometry(section.map(([across, along]) => new THREE.Vector2(across, along)), segments))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.rotation.z = -Math.PI / 2
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** The hole of a muzzle device: the barrel's, with room round it. */
export const deviceBore = (model: { readonly parts: ModelParts }, barrelRadius: number): number => (model.parts.bore ?? barrelRadius * 0.55) + BORE_CLEARANCE

/** The dark at the bottom of the bore of a mouth at `muzzle`. */
export const boreBottom = (kit: ModelKit, parent: THREE_NS.Object3D, { muzzle, bore, y = 0, z = 0 }: { readonly muzzle: number; readonly bore: number; readonly y?: number; readonly z?: number }): THREE_NS.Mesh =>
  kit.cylinderX(parent, bore + BORE_CLEARANCE / 2, 0.001, kit.M.hole, muzzle - BORE_SEEN, y, z, 16)

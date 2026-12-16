import { markKitOrigin } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'

import { markVessel } from '../fx/vessel-liquid'
import { modelKit } from './kit'
import type { ModelKit } from './kit'

type ExplosiveBuilder = (kit: ModelKit, group: THREE_NS.Group) => void

// Port of the gallery's `buildExp` (Galeria 3D do Arsenal, explosivos): same measures in metres, same parts, same order; each stands on its base, y up.
// The `handle` mark is where the hand closes: the middle of the body.
/** The M67 as drawn, in metres (the body is the sphere at the origin, the rest relative to its centre): the one place the drawing and the collider of `engine-loose.ts` read. */
export const M67_PARTS = {
  bodyRadius: 0.032,
  fuze: { radius: 0.011, height: 0.022, y: 0.04 },
  spoon: { size: [0.012, 0.07, 0.006], x: 0.016, y: 0.018, tilt: 0.2 },
} as const

const grenade: ExplosiveBuilder = (kit, group) => {
  const { M, sphere, cylinderY, box, torus, THREE } = kit
  const { bodyRadius, fuze, spoon } = M67_PARTS
  sphere(group, bodyRadius, M.olive, 0, bodyRadius, 0, 1)
  cylinderY(group, fuze.radius, fuze.height, M.metal, 0, bodyRadius + fuze.y, 0)
  box(group, ...spoon.size, M.metal, spoon.x, bodyRadius + spoon.y, 0, spoon.tilt)
  torus(group, new THREE.TorusGeometry(0.0085, 0.0016, 6, 12), M.steel, -0.012, 0.082, 0)
  kit.mark(group, 0, 0.032, 0).name = 'handle'
}

/**
 * The molotov as drawn, in metres: the bottle's body and neck, the inside of its body (the glass 3 mm thick) where its fuel lies (`liquid`, a vessel mark), and the tip
 * of the rag stuffed in the neck, where it burns once lit (`wick`).
 */
export const MOLOTOV_PARTS = {
  body: { radius: 0.036, height: 0.17 },
  inside: { radius: 0.033, bottom: 0.004, height: 0.166 },
  neck: { radius: 0.012, height: 0.06, y: 0.2 },
  wick: { x: -0.007, y: 0.288 },
} as const

// the gallery drew the burning rag as a fixed orange cone over it; the flame is the SDK's fire now, lit on the `wick` mark while the rag burns (`createWickFire`)
const molotov: ExplosiveBuilder = (kit, group) => {
  const { M, cylinderY, box } = kit
  const { body, inside, neck, wick } = MOLOTOV_PARTS
  cylinderY(group, body.radius, body.height, M.bottle, 0, body.height / 2, 0, 10)
  cylinderY(group, neck.radius, neck.height, M.bottle, 0, neck.y, 0, 8, body.radius)
  box(group, 0.03, 0.08, 0.02, M.white, 0.005, 0.25, 0, 0.3)
  kit.mark(group, wick.x, wick.y, 0).name = 'wick'
  markVessel(kit.mark(group, 0, inside.bottom, 0), { kind: 'cylinder', radius: inside.radius, height: inside.height })
  kit.mark(group, 0, body.height / 2, 0).name = 'handle'
}

const pipeBomb: ExplosiveBuilder = (kit, group) => {
  const { M, cylinderX, cylinderY } = kit
  cylinderX(group, 0.025, 0.2, M.metal, 0, 0.03, 0, 8)
  cylinderX(group, 0.031, 0.025, M.dark, -0.1, 0.03, 0, 6)
  cylinderX(group, 0.031, 0.025, M.dark, 0.1, 0.03, 0, 6)
  cylinderY(group, 0.002, 0.06, M.white, 0.1, 0.07, 0)
  kit.mark(group, 0, 0.03, 0).name = 'handle'
}

const dynamite: ExplosiveBuilder = (kit, group) => {
  const { M, cylinderX } = kit
  for (const [z, y] of [[-0.015, 0], [0.015, 0], [0, 0.026]] as const) cylinderX(group, 0.014, 0.2, M.dynamite, 0, 0.016 + y, z, 8)
  cylinderX(group, 0.031, 0.03, M.dark, -0.04, 0.025, 0, 8)
  cylinderX(group, 0.031, 0.03, M.dark, 0.05, 0.025, 0, 8)
  cylinderX(group, 0.002, 0.1, M.white, 0.14, 0.03, 0, 4)
  kit.mark(group, 0, 0.025, 0).name = 'handle'
}

const c4: ExplosiveBuilder = (kit, group) => {
  const { M, box, cylinderY } = kit
  box(group, 0.28, 0.05, 0.11, M.c4, 0, 0.025, 0)
  box(group, 0.05, 0.03, 0.04, M.dark, 0.06, 0.065, 0)
  cylinderY(group, 0.004, 0.05, M.metal, 0.03, 0.07, 0)
  box(group, 0.24, 0.003, 0.003, M.wire, 0.18, 0.055, 0.02)
  box(group, 0.24, 0.003, 0.003, M.metal, 0.18, 0.055, 0.03)
  kit.mark(group, 0, 0.025, 0).name = 'handle'
}

const claymore: ExplosiveBuilder = (kit, group) => {
  const { M, box } = kit
  for (const i of [-1, 0, 1]) box(group, 0.075, 0.083, 0.035, M.olive, i * 0.072, 0.12, Math.abs(i) * 0.012, 0, -i * 0.25)
  for (const [x, z] of [[-0.07, 0.03], [-0.07, -0.03], [0.07, 0.03], [0.07, -0.03]] as const) box(group, 0.004, 0.09, 0.004, M.metal, x, 0.04, z, x > 0 ? -0.25 : 0.25)
  kit.mark(group, 0, 0.12, 0).name = 'handle'
}

const flashbang: ExplosiveBuilder = (kit, group) => {
  const { M, cylinderY, box } = kit
  cylinderY(group, 0.022, 0.13, M.olive, 0, 0.065, 0, 10)
  for (let i = 0; i < 4; i++) cylinderY(group, 0.023, 0.008, M.dark, 0, 0.025 + i * 0.028, 0, 10)
  cylinderY(group, 0.012, 0.02, M.metal, 0, 0.14, 0)
  box(group, 0.01, 0.08, 0.005, M.metal, 0.024, 0.1, 0, 0.15)
  kit.mark(group, 0, 0.065, 0).name = 'handle'
}

// The M18 smoke canister (reference photo, Wikimedia Commons): 63.5 mm across, 146 mm with the fuze, olive drab with the colour band, the M201A1 fuze on top with its spoon and pull ring.
const smokeGrenade: ExplosiveBuilder = (kit, group) => {
  const { M, cylinderY, box, torus, THREE } = kit
  cylinderY(group, 0.0318, 0.118, M.olive, 0, 0.059, 0, 24)
  cylinderY(group, 0.0324, 0.026, M.smokeBand, 0, 0.032, 0, 24)
  cylinderY(group, 0.0334, 0.006, M.olive, 0, 0.118, 0, 24)
  cylinderY(group, 0.0335, 0.003, M.dark, 0, 0.0015, 0, 24)
  cylinderY(group, 0.0155, 0.022, M.metal, 0, 0.134, 0, 14)
  box(group, 0.012, 0.074, 0.008, M.metal, 0.0205, 0.095, 0, 0.04)
  box(group, 0.03, 0.006, 0.008, M.metal, 0.005, 0.146, 0, 0.0)
  torus(group, new THREE.TorusGeometry(0.0095, 0.0017, 6, 14), M.steel, -0.016, 0.145, 0)
  kit.mark(group, 0, 0.059, 0).name = 'handle'
}

// A 500 g block of Semtex-H (reference photo): putty in a loose wrap, with the detonator pushed into the top and its leads; 0.16 x 0.045 x 0.047 m (1.5 g/cm3).
const semtex: ExplosiveBuilder = (kit, group) => {
  const { M, box, cylinderX, cylinderY } = kit
  box(group, 0.16, 0.045, 0.047, M.semtex, 0, 0.0225, 0)
  box(group, 0.163, 0.048, 0.05, M.cellophane, 0, 0.0245, 0)
  box(group, 0.07, 0.001, 0.03, M.white, 0.02, 0.0462, 0)
  cylinderY(group, 0.0035, 0.04, M.steelL, 0.05, 0.062, 0, 8)
  cylinderX(group, 0.0012, 0.12, M.wire, 0.1, 0.075, 0.004, 4)
  cylinderX(group, 0.0012, 0.12, M.metal, 0.1, 0.075, -0.004, 4)
  kit.mark(group, 0, 0.0225, 0).name = 'handle'
}

// the explosives of game-weapons each builder draws (the gallery's keys: granada, molotov, pipe, dyn, c4, claymore, flash)
const BUILDERS: Readonly<Record<string, ExplosiveBuilder>> = {
  m67: grenade,
  molotov,
  pipe_bomb: pipeBomb,
  dynamite,
  c4,
  claymore,
  flashbang,
  smoke_grenade: smokeGrenade,
  semtex,
}

/** The explosive ids of game-weapons the gallery drew (`m67`, `molotov`, `pipe_bomb`, `dynamite`, `c4`, `claymore`, `flashbang`). */
export const EXPLOSIVE_MODEL_IDS: readonly string[] = Object.keys(BUILDERS)

export const hasExplosiveModel = (explosiveId: string): boolean => explosiveId in BUILDERS

/** The gallery model of an explosive standing on its base (y up, origin at the bottom centre, a `handle` mark where the hand closes); undefined for one the gallery did not draw. */
export function buildExplosiveModel(THREE: typeof THREE_NS, explosiveId: string): THREE_NS.Group | undefined {
  const builder = BUILDERS[explosiveId]
  if (!builder) return undefined
  const kit = modelKit(THREE)
  const group = markKitOrigin(kit.group(), { owner: 'game-weapons-three', kind: 'explosive', id: explosiveId })
  group.name = explosiveId
  builder(kit, group)
  return group
}

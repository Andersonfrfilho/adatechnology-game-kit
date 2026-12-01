/**
 * What the player does with the body instead of a gun (`BODY_ACTIONS`): the open hand, the fists, the shove and the kick, drawn the way a hotbar shows a tool, as one low-poly piece lying
 * along x (the reaching end to the right) so the thumbnail tool traces it like any weapon. They are pictures, not what the hands hold: the body already has arms and legs.
 */
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS
type Block = readonly [width: number, height: number, depth: number, x: number, y: number, z?: number, turn?: number]

/** Skin tone of the arms and hands. */
const SKIN = 0xd9a47c
/** Cloth of the sleeve and the boot. */
const CLOTH = 0x2f4b7a
/** The sole of the boot: the only part drawn as metal, so the thumbnail gives it the lighter tone. */
const SOLE = 0x888888

const block = (THREE: Three, group: THREE_NS.Group, [width, height, depth, x, y, z = 0, turn = 0]: Block, color: number, metalness = 0): void => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshStandardMaterial({ color, metalness }))
  mesh.position.set(x, y, z)
  mesh.rotation.z = turn
  group.add(mesh)
}

/** The forearm in its sleeve, ending at `x` = 0 with the wrist, at height `y`. */
const forearm = (THREE: Three, group: THREE_NS.Group, y: number): void => block(THREE, group, [0.34, 0.075, 0.07, -0.17, y], CLOTH)

const openHand = (THREE: Three, group: THREE_NS.Group): void => {
  forearm(THREE, group, 0)
  block(THREE, group, [0.1, 0.09, 0.03, 0.05, 0], SKIN)
  // the four fingers fanned a little, the thumb out to the side
  for (const [index, y] of [-0.033, -0.011, 0.011, 0.033].entries()) block(THREE, group, [0.085 - (index === 0 || index === 3 ? 0.012 : 0), 0.019, 0.025, 0.145, y + (index - 1.5) * 0.004, 0, (index - 1.5) * 0.09], SKIN)
  block(THREE, group, [0.06, 0.022, 0.025, 0.07, 0.07, 0, 0.7], SKIN)
}

const fists = (THREE: Three, group: THREE_NS.Group): void => {
  for (const y of [-0.075, 0.075]) {
    forearm(THREE, group, y)
    block(THREE, group, [0.095, 0.085, 0.08, 0.05, y], SKIN)
    // the knuckles of the closed hand
    for (const step of [-1.5, -0.5, 0.5, 1.5]) block(THREE, group, [0.025, 0.018, 0.02, 0.105, y + step * 0.02], SKIN)
  }
}

const shove = (THREE: Three, group: THREE_NS.Group): void => {
  forearm(THREE, group, 0)
  // the palm flat to the front, the fingers up and the thumb out
  block(THREE, group, [0.035, 0.16, 0.11, 0.05, 0.04], SKIN)
  block(THREE, group, [0.05, 0.03, 0.03, 0.02, -0.06, 0, 0.5], SKIN)
}

const kick = (THREE: Three, group: THREE_NS.Group): void => {
  // the leg out ahead, the boot at its end with its sole to the front and its toe up
  block(THREE, group, [0.5, 0.11, 0.11, -0.25, 0], CLOTH)
  block(THREE, group, [0.07, 0.3, 0.12, 0.035, 0.04], CLOTH)
  block(THREE, group, [0.03, 0.3, 0.125, 0.085, 0.04], SOLE, 0.8)
  block(THREE, group, [0.07, 0.07, 0.12, 0.05, 0.2, 0, 0.3], CLOTH)
}

const BUILDERS: Readonly<Record<string, (THREE: Three, group: THREE_NS.Group) => void>> = { hand: openHand, fists, shove, kick }

/** The picture of a body action, or undefined for an id that is not one. */
export function buildBodyActionModel(THREE: Three, id: string): THREE_NS.Group | undefined {
  const draw = BUILDERS[id]
  if (!draw) return undefined
  const group = new THREE.Group()
  group.name = id
  draw(THREE, group)
  return group
}

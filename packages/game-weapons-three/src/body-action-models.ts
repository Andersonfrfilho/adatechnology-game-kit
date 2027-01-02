/**
 * What the player does with the body instead of a gun (`BODY_ACTIONS`): the open hand and the fists as one low-poly piece lying along x (the reaching end to the right), the shove and the kick
 * as a figure that does it, so the thumbnail tool traces them like any weapon. They are pictures, not what the hands hold: the body already has arms and legs.
 */
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS
type Block = readonly [width: number, height: number, depth: number, x: number, y: number, z?: number, turn?: number]

/** Skin tone of the arms and hands. */
const SKIN = 0xd9a47c
/** Cloth of the sleeve and the boot. */
const CLOTH = 0x2f4b7a
/** The boot and the palms that land: the only part drawn as metal, so the thumbnail gives it the lighter tone. */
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

type Point = readonly [x: number, y: number]

/** A limb through `points`, round at its joints and its ends. `struck`: the part that lands, in the lighter tone. */
const limb = (THREE: Three, group: THREE_NS.Group, wide: number, points: readonly Point[], struck = false): void => {
  const color = struck ? SOLE : CLOTH, metalness = struck ? 0.8 : 0
  points.forEach(([x, y], i) => {
    const joint = new THREE.Mesh(new THREE.CylinderGeometry(wide / 2, wide / 2, wide, 20), new THREE.MeshStandardMaterial({ color, metalness }))
    joint.rotation.x = Math.PI / 2
    joint.position.set(x, y, 0)
    group.add(joint)
    const to = points[i + 1]
    if (to) block(THREE, group, [Math.hypot(to[0] - x, to[1] - y), wide, wide, (x + to[0]) / 2, (y + to[1]) / 2, 0, Math.atan2(to[1] - y, to[0] - x)], color, metalness)
  })
}

// a leg or two palms alone read as a hammer and a paddle: the whole figure doing it is what is told at the size of a slot
const shove = (THREE: Three, group: THREE_NS.Group): void => {
  limb(THREE, group, 0.28, [[0.28, 0.86]])
  limb(THREE, group, 0.32, [[0, 0], [0.13, 0.46]])
  limb(THREE, group, 0.22, [[0, 0], [0.24, -0.34], [0.14, -0.76], [0.28, -0.78]])
  limb(THREE, group, 0.22, [[0, 0], [-0.26, -0.38], [-0.56, -0.7], [-0.46, -0.78]])
  limb(THREE, group, 0.16, [[0.16, 0.52], [0.42, 0.42], [0.68, 0.52]])
  limb(THREE, group, 0.15, [[0.86, 0.36], [0.86, 0.72]], true)
}

const kick = (THREE: Three, group: THREE_NS.Group): void => {
  limb(THREE, group, 0.28, [[-0.4, 0.82]])
  limb(THREE, group, 0.32, [[0, 0], [-0.2, 0.44]])
  limb(THREE, group, 0.22, [[0, 0], [0.05, -0.4], [-0.04, -0.78], [0.1, -0.8]])
  limb(THREE, group, 0.24, [[0, 0], [0.36, 0.2], [0.76, 0.22]])
  limb(THREE, group, 0.18, [[0.98, 0.12], [1, 0.46]], true)
  limb(THREE, group, 0.15, [[-0.22, 0.48], [0, 0.3], [0.14, 0.5]])
  limb(THREE, group, 0.15, [[-0.22, 0.48], [-0.5, 0.36], [-0.62, 0.16]])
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

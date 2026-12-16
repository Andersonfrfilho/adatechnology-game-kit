/**
 * The bodies of the catalogue and how to read them in the rest pose (spec 027 phase 0): the pure model (game-characters) and the drawn rig (people, zombies, player),
 * every one of them from what the catalogues list (professions and age groups of the people pack, the undead types, the player avatar), never from a fixed list of names.
 * Read-only: nothing here changes `src/`.
 */
import { GUIDE, HEIGHTS_BY_TYPE_METRES, createRig, createRng, describeBody } from '@adatechnology/game-characters'
import type { JointId, Rig } from '@adatechnology/game-characters'
import type { DestructibleSpec, PartSpec } from '@adatechnology/game-contracts'
import * as THREE from 'three'

import { createBestBuilder, createPersonBuilder, createPlayerAvatar, personSpecOf } from '../../src'
import type { PersonCharacter, PersonSpec, ProfessionCard } from '../../src'
import undeadTypes from '../../../game-characters-undead/src/data/types.json'
import ages from '../../../game-characters-people/src/data/ages.json'
import professionsJson from '../../../game-characters-people/src/data/professions.json'

export type Pipeline = 'A' | 'B'
export type DrawnKind = 'person' | 'zombie' | 'player'

type Node = THREE.Object3D
export type RestRig = {
  readonly root: Node
  readonly fig: Node
  readonly upper: Node
  readonly headG: Node
  readonly neck: Node | undefined
  readonly arms: ReadonlyArray<{ readonly g: Node; readonly el: Node; readonly hg: Node | undefined }>
  readonly legs: ReadonlyArray<{ readonly g: Node; readonly kn: Node }>
  /** The material of the skin when the builder exposes it (finds the skull). */
  readonly skin: THREE.Material | undefined
}

/** One body of the catalogue: the pure spec it is made with and how to draw it. */
export type BodyCase = {
  readonly id: string
  readonly kind: DrawnKind
  readonly female: boolean
  readonly height: number
  readonly build: number
  readonly make: (pipeline: Pipeline) => RestRig
}

const canvas = (): HTMLCanvasElement => document.createElement('canvas')
const professions = professionsJson as unknown as readonly ProfessionCard[]
const cards = undeadTypes.map((type) => ({ name: type.name['pt-BR'], eye: Number.parseInt(type.eye.color, 16) }))
const mid = (range: readonly [number, number]): number => (range[0] + range[1]) / 2

const restOfPerson = (c: PersonCharacter): RestRig => ({
  root: c.root,
  fig: c.fig,
  upper: c.upper,
  headG: c.headG,
  neck: undefined,
  arms: c.arms.map((a) => ({ g: a.g, el: a.el, hg: a.hg })),
  legs: c.legs.map((l) => ({ g: l.g, kn: l.kn })),
  skin: c.skinM,
})

type BestLike = { fig: Node; upper: Node; headG: Node; neck?: Node; arms: Array<{ g: Node; el: Node }>; legs: Array<{ g: Node; kn: Node }> }
const restOfBest = (root: Node, rigOf: BestLike = root.userData.rig as BestLike): RestRig => {
  const rig = rigOf
  return { root, fig: rig.fig, upper: rig.upper, headG: rig.headG, neck: rig.neck, arms: rig.arms.map((a) => ({ g: a.g, el: a.el, hg: undefined })), legs: rig.legs.map((l) => ({ g: l.g, kn: l.kn })), skin: undefined }
}

const base: PersonSpec = { skin: 0xc49070, hair: { s: 'short', c: 0x222222 }, top: { c: 0x445566, sl: 'long' }, pants: { c: 0x333333 }, shoes: 0x111111 }
const stripped = (spec: PersonSpec): PersonSpec => {
  const { ex: _ex, hat: _hat, hand: _hand, lhand: _lhand, back: _back, face: _face, ...rest } = spec
  return rest
}

const personCase = (id: string, spec: PersonSpec, height: number, build: number): BodyCase => ({
  id,
  kind: 'person',
  female: !!spec.fem,
  height,
  build,
  make: (pipeline) => {
    const builder = createPersonBuilder(THREE, { random: createRng(5), createCanvas: canvas })
    // A: what the test area does (drawn at 1.8 m, bulk 1, then the root scaled to the pure height); B: the constructor's own height and bulk
    const made = builder.build(pipeline === 'B' ? { ...stripped(spec), heightMetres: height, bulk: build } : stripped(spec))
    if (pipeline === 'A') made.root.scale.setScalar(height / GUIDE.heightMetres)
    return restOfPerson(made)
  },
})

const zombieCase = (name: string, id: string, height: number): BodyCase => ({
  id: `zombie/${id}`,
  kind: 'zombie',
  female: false,
  height,
  build: 1,
  make: (pipeline) => {
    const builder = createBestBuilder(THREE, { types: cards, random: () => 0.5 })
    const root = builder.build({ type: name, decay: 0, seed: 2 })
    if (pipeline === 'A') root.scale.setScalar(height / GUIDE.heightMetres)
    return restOfBest(root)
  },
})

/** Every body the catalogue can make: the professions at their own age, each age group's extremes for both sexes, every undead type, and the player. */
export const bodyCases = (): BodyCase[] => {
  const out: BodyCase[] = []
  const adult = ages.find((age) => age.id === 'adult')!
  for (const profession of professions) out.push(personCase(`person/${profession.id}`, personSpecOf(profession), mid(adult.heightMetres as [number, number]), mid(adult.build as [number, number])))
  for (const age of ages) {
    for (const female of [false, true]) {
      for (const [label, pick] of [['min', 0], ['max', 1]] as const) {
        out.push(personCase(`person/${female ? 'F' : 'M'}-${age.id}-${label}`, { ...base, ...(female ? { fem: 1 } : {}) }, age.heightMetres[pick]!, age.build[pick]!))
      }
    }
  }
  for (const type of undeadTypes) {
    const name = type.name['pt-BR']
    const typed = HEIGHTS_BY_TYPE_METRES[name as keyof typeof HEIGHTS_BY_TYPE_METRES]
    out.push(zombieCase(name, type.id, typed ?? GUIDE.heightMetres))
  }
  out.push({
    id: 'player/default',
    kind: 'player',
    female: false,
    height: GUIDE.heightMetres,
    build: 1,
    make: () => {
      const avatar = createPlayerAvatar(THREE, { cascade: false })
      return restOfBest(avatar.root, avatar.rig as unknown as BestLike)
    },
  })
  return out
}

/** Every rotation of the rig to zero and the hips on the ground: the rest pose both the pure body and the measurements stand for. */
export const toRest = (rig: RestRig): void => {
  const zero = (node: Node | undefined): void => {
    node?.rotation.set(0, 0, 0)
  }
  zero(rig.upper)
  zero(rig.headG)
  for (const arm of rig.arms) [arm.g, arm.el, arm.hg].forEach(zero)
  for (const leg of rig.legs) [leg.g, leg.kn].forEach(zero)
  rig.fig.position.y = 0
  rig.root.updateMatrixWorld(true)
}

export type Joints = Record<JointId, THREE.Vector3>
export const WRIST_BELOW_ELBOW = 0.3
/** The drawn ankle: the knee joint plus the shoe's ankle offset (the person builder puts the sole 0.38 m under the knee group). */
export const SHOE_ANKLE = 0.38

const world = (node: Node, local: readonly [number, number, number] = [0, 0, 0]): THREE.Vector3 => node.localToWorld(new THREE.Vector3(...local))

/** The drawn joints in world space, `L` being the one at +x (the side is read from the coordinate, never from the rig's index). */
export const drawnJoints = (rig: RestRig): Joints => {
  rig.root.updateMatrixWorld(true)
  const upperOf = rig.upper.children[0]!
  const out = {} as Joints
  out.hip = world(rig.fig, [0, 0.92, 0])
  out.spine = world(rig.upper)
  out.neck = world(upperOf, [0, 1.56, 0])
  out.head = world(rig.headG)
  out.jaw = world(rig.headG, [0, 0.07, 0.07])
  for (const arm of rig.arms) {
    const shoulder = world(arm.g)
    const side = shoulder.x >= 0 ? 'L' : 'R'
    out[`shoulder${side}`] = shoulder
    out[`elbow${side}`] = world(arm.el)
    out[`wrist${side}`] = world(arm.el, [0, -WRIST_BELOW_ELBOW, 0])
  }
  for (const leg of rig.legs) {
    const hip = world(leg.g)
    const side = hip.x >= 0 ? 'L' : 'R'
    out[`hip${side}`] = hip
    out[`knee${side}`] = world(leg.kn)
    out[`ankle${side}`] = world(leg.kn, [0, -SHOE_ANKLE, 0])
  }
  return out
}

export type DrawnSegments = Partial<Record<string, THREE.Mesh[]>>

const meshesUnder = (node: Node, skip: ReadonlySet<Node> = new Set()): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  const walk = (current: Node): void => {
    if (skip.has(current)) return
    if ((current as THREE.Mesh).isMesh) out.push(current as THREE.Mesh)
    current.children.forEach(walk)
  }
  walk(node)
  return out
}

const radiusOf = (mesh: THREE.Mesh): number | undefined => {
  const parameters = (mesh.geometry as { parameters?: { radius?: number; radiusTop?: number } }).parameters
  return parameters?.radius ?? parameters?.radiusTop
}
const isJaw = (mesh: THREE.Mesh): boolean => mesh.geometry.type === 'SphereGeometry' && Math.abs((radiusOf(mesh) ?? 0) - 0.12) < 1e-6

/** The meshes of each segment of the pure tree (L and R in the key as `upperArmL`), classified by the rig's own hierarchy. */
export const drawnSegments = (rig: RestRig): DrawnSegments => {
  const out: DrawnSegments = {}
  const upperOf = rig.upper.children[0]!
  const head = meshesUnder(rig.headG)
  out.jaw = head.filter(isJaw)
  out.head = head.filter((mesh) => !isJaw(mesh))
  const neck = rig.neck
    ? [rig.neck as THREE.Mesh]
    : upperOf.children.filter((child): child is THREE.Mesh => (child as THREE.Mesh).isMesh && child.type === 'Mesh' && (child as THREE.Mesh).geometry.type === 'CylinderGeometry' && Math.abs((radiusOf(child as THREE.Mesh) ?? 0) - 0.058) < 1e-6)
  out.neck = neck
  const firstMesh = upperOf.children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh | undefined
  out.torso = firstMesh ? [firstMesh] : []
  out.pelvis = rig.fig.children.filter((child): child is THREE.Mesh => (child as THREE.Mesh).isMesh)
  for (const arm of rig.arms) {
    const side = world(arm.g).x >= 0 ? 'L' : 'R'
    const handNode = arm.hg
    const skip = new Set<Node>([arm.el])
    out[`upperArm${side}`] = meshesUnder(arm.g, skip)
    const foreSkip = new Set<Node>(handNode ? [handNode] : [])
    const fore = meshesUnder(arm.el, foreSkip)
    if (handNode) {
      out[`forearm${side}`] = fore
      out[`hand${side}`] = meshesUnder(handNode)
    } else {
      const inHand = (mesh: THREE.Mesh): boolean => {
        for (let up: Node | null = mesh; up && up !== arm.el; up = up.parent) if (up.name.startsWith('hand_group')) return true
        return mesh.position.y <= -WRIST_BELOW_ELBOW
      }
      out[`forearm${side}`] = fore.filter((mesh) => !inHand(mesh))
      out[`hand${side}`] = fore.filter(inHand)
    }
  }
  for (const leg of rig.legs) {
    const side = world(leg.g).x >= 0 ? 'L' : 'R'
    out[`thigh${side}`] = meshesUnder(leg.g, new Set<Node>([leg.kn]))
    const shank = meshesUnder(leg.kn)
    out[`shin${side}`] = shank.filter((mesh) => mesh.position.y > -0.4)
    out[`foot${side}`] = shank.filter((mesh) => mesh.position.y <= -0.4)
  }
  return out
}

/** The world-space vertices of some meshes. */
export const verticesOf = (meshes: readonly THREE.Mesh[]): THREE.Vector3[] => {
  const out: THREE.Vector3[] = []
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false)
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
  }
  return out
}

/** Stature of the drawn body: the top of the skull (the 0.165 sphere under the head group), hair and hats left out. */
export const drawnStature = (rig: RestRig): number => {
  const skull = meshesUnder(rig.headG).find((mesh) => mesh.geometry.type === 'SphereGeometry' && Math.abs((radiusOf(mesh) ?? 0) - 0.165) < 1e-6)
  return skull ? new THREE.Box3().setFromObject(skull).max.y : new THREE.Box3().setFromObject(rig.headG).max.y
}

/** The pure body of a case: its rig and capsules (kit-independent: `createRig` and `describeBody` over the guide body). */
export const pureOf = (height: number, build: number): { rig: Rig; spec: DestructibleSpec } => {
  const rig = createRig({ body: GUIDE, height, build })
  return { rig, spec: describeBody({ rig, body: GUIDE, build }) }
}

export type Capsule = { readonly id: string; readonly a: THREE.Vector3; readonly b: THREE.Vector3; readonly radius: number }

/** A part as a capsule on its axis (a cylinder's two ends or a sphere's centre twice), as the ragdoll reads it. */
export const capsuleOf = (part: PartSpec): Capsule => {
  const [x, y, z] = part.position
  const centre = new THREE.Vector3(x, y, z)
  if (part.shape.kind === 'sphere') return { id: part.id, a: centre, b: centre.clone(), radius: part.shape.radius }
  if (part.shape.kind !== 'cylinder') throw new Error(`body part ${part.id} is not a cylinder or a sphere`)
  const axis = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(part.rotation?.[0] ?? 0, part.rotation?.[1] ?? 0, part.rotation?.[2] ?? 0, 'XYZ')).multiplyScalar(part.shape.height / 2)
  return { id: part.id, a: centre.clone().sub(axis), b: centre.clone().add(axis), radius: part.shape.radius }
}

export const distanceToAxis = (point: THREE.Vector3, capsule: Capsule): number => {
  const ab = capsule.b.clone().sub(capsule.a)
  const length2 = ab.lengthSq()
  const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, point.clone().sub(capsule.a).dot(ab) / length2))
  return point.distanceTo(capsule.a.clone().add(ab.multiplyScalar(t)))
}

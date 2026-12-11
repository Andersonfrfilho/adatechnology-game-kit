import { JOINT_IDS, createRig, GUIDE, createRng } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBestBuilder, createPersonBuilder, createPlayerAvatar, createRigAnimator } from '../src'
import type { PoseTargets, RichRig } from '../src'
import undeadTypes from '../../game-characters-undead/src/data/types.json'

/**
 * Guard `body-sides` (spec 027 T0.5): one convention for left and right. A character facing its forward (+z) has its left at +x (`game-characters` `BodySpec`: "left side on +x"). For the pure
 * model, the person builder, the zombie builder and the player avatar, every name that says a side is read where the thing it names really is (the world x of the node it moves or the
 * socket it gives), and a name on the other side of the convention is a contradiction. The named limbs of a rig (`armL`, `armR`, `legL`, `legR`) are read the same way. The count is zero and
 * `FAILING_CEILING` keeps it there. `BODY_GUARD_TABLE=1` prints the table.
 */
/** The count of contradictions: zero since the convention was made one (spec 027 T1.1 step 1); never raise it. */
const FAILING_CEILING = 0

type Side = 'L' | 'R'
type Binding = { readonly id: string; readonly rig: string; readonly name: string; readonly side: Side; readonly x: number }
const sideAt = (x: number): Side => (x >= 0 ? 'L' : 'R')

const cards = undeadTypes.map((type) => ({ name: type.name['pt-BR'], eye: Number.parseInt(type.eye.color, 16) }))
const world = (node: THREE.Object3D): THREE.Vector3 => {
  node.updateWorldMatrix(true, false)
  return node.getWorldPosition(new THREE.Vector3())
}
const POSE_NAMES: ReadonlyArray<readonly [keyof PoseTargets, 'arm' | 'leg' | 'elbow' | 'knee']> = [['armR', 'arm'], ['armL', 'arm'], ['elbR', 'elbow'], ['elbL', 'elbow'], ['legL', 'leg'], ['legR', 'leg'], ['kneeL', 'knee'], ['kneeR', 'knee']]

/** The node a pose-target name moves, found by setting it on a rig and seeing which rotation changed. */
const nodeMovedBy = (rig: RichRig, name: keyof PoseTargets): THREE.Object3D => {
  const nodes = [...rig.arms.flatMap((a) => [a.g, a.el]), ...rig.legs.flatMap((l) => [l.g, l.kn])] as unknown as THREE.Object3D[]
  const before = nodes.map((node) => node.rotation.x)
  createRigAnimator().setPose(rig, { [name]: 0.9 } as PoseTargets)
  const moved = nodes.filter((node, index) => node.rotation.x !== before[index])
  if (moved.length !== 1) throw new Error(`pose target ${name} moved ${moved.length} nodes`)
  return moved[0]!
}

const posePart = (kind: 'arm' | 'leg' | 'elbow' | 'knee'): string => kind

const measure = (): Binding[] => {
  const out: Binding[] = []
  const add = (rigName: string, name: string, side: Side, x: number): void => {
    out.push({ id: `${rigName}:${name}`, rig: rigName, name, side, x })
  }

  const rig = createRig({ body: GUIDE, height: GUIDE.heightMetres, build: 1 })
  for (const id of JOINT_IDS) if (/[LR]$/.test(id)) add('pure', id, id.slice(-1) as Side, rig.joints[id][0])

  const person = createPersonBuilder(THREE, { random: createRng(5), createCanvas: () => document.createElement('canvas') }).build({ skin: 0xc49070, hair: { s: 'short', c: 0x222222 }, top: { c: 0x445566, sl: 'long' }, pants: { c: 0x333333 }, shoes: 0x111111 })
  for (const [key, segment] of Object.entries(person.segs)) {
    if (!segment.node || (segment.arm === undefined && segment.leg === undefined)) continue
    const label = segment.label.toLowerCase()
    const named: Side | undefined = /esquerd/.test(label) ? 'L' : /direit/.test(label) ? 'R' : undefined
    if (named) add('person', `segs.${key} "${segment.label}"`, named, world(segment.node as unknown as THREE.Object3D).x)
  }

  const zombie = createBestBuilder(THREE, { types: cards, random: () => 0.5 }).build({ type: cards[0]!.name, seed: 2 })
  const zombieRig = zombie.userData.rig as RichRig
  zombie.updateMatrixWorld(true)
  for (const [name, kind] of POSE_NAMES) add('zombie', `setPose ${name} (${posePart(kind)})`, String(name).slice(-1) as Side, world(nodeMovedBy(zombieRig, name)).x)
  for (const [name, node] of [['armL', zombieRig.armL.g], ['armR', zombieRig.armR.g], ['legL', zombieRig.legL.g], ['legR', zombieRig.legR.g]] as const) add('zombie', `rig.${name}`, name.slice(-1) as Side, world(node as unknown as THREE.Object3D).x)
  for (const [name, node] of [['armL', person.armL.g], ['armR', person.armR.g], ['legL', person.legL.g], ['legR', person.legR.g]] as const) add('person', `rig.${name}`, name.slice(-1) as Side, world(node as unknown as THREE.Object3D).x)

  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  for (const [name, kind] of POSE_NAMES) add('avatar', `setPose ${name} (${posePart(kind)})`, String(name).slice(-1) as Side, world(nodeMovedBy(avatar.rig, name)).x)
  for (const [name, node] of [['armL', avatar.rig.armL.g], ['armR', avatar.rig.armR.g], ['legL', avatar.rig.legL.g], ['legR', avatar.rig.legR.g]] as const) add('avatar', `rig.${name}`, name.slice(-1) as Side, world(node as unknown as THREE.Object3D).x)
  for (const side of ['R', 'L'] as const) {
    add('avatar', `hand('${side}')`, side, world(avatar.hand(side)).x)
    add('avatar', `shoulder('${side}')`, side, world(avatar.shoulder(side)).x)
    const group = avatar.root.getObjectByName(`hand_group_${side}`)
    if (group) add('avatar', `hand_group_${side}`, side, world(group).x)
  }
  return out
}

describe('body-sides (spec 027 T0.5)', () => {
  it(`finds no name that puts left and right on the wrong side of +x (ceiling ${FAILING_CEILING})`, () => {
    const bindings = measure()
    const wrong = bindings.filter((b) => b.side !== sideAt(b.x))
    if (process.env.BODY_GUARD_TABLE === '1') {
      process.stdout.write(`${bindings.map((b) => `${b.id} | named ${b.side} | x ${b.x.toFixed(3)} | ${b.side === sideAt(b.x) ? 'ok' : 'CONTRADICTS'}`).join('\n')}\nTOTAL contradictions ${wrong.length}/${bindings.length}\n`)
    }
    expect(bindings.length).toBeGreaterThan(0)
    expect(wrong.map((b) => b.id), `lower FAILING_CEILING to ${wrong.length} when this falls`).toEqual([])
    expect(wrong.length).toBeLessThanOrEqual(FAILING_CEILING)
  })
})

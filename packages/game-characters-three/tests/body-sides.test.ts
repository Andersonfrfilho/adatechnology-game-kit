import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { JOINT_IDS, createRig, GUIDE, createRng } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBestBuilder, createPersonBuilder, createPlayerAvatar, createRigAnimator } from '../src'
import type { PoseTargets, RichRig } from '../src'
import undeadTypes from '../../game-characters-undead/src/data/types.json'

/**
 * Guard `body-sides` (spec 027 T0.5): one convention for left and right. A character facing its forward (+z) has its left at +x (`game-characters` `BodySpec`: "left side on +x"). For the pure
 * model, the person builder, the zombie builder and the player avatar, every name that says a side is read where the thing it names really is (the world x of the node it moves or the
 * socket it gives), and a name on the other side of the convention is a contradiction. Each contradiction today is a pending entry with the file and line that names it; the
 * entry must still be found in the file, so a moved or fixed line shows up. A ratchet: `FAILING_CEILING` is today's count and may only fall. `BODY_GUARD_TABLE=1` prints the table.
 */
/** Today's count of contradictions; lower it when a fix lands, never raise it. */
const FAILING_CEILING = 16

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

type Place = { readonly file: string; readonly needle: string }
/** Where today's contradictions are written: the pose-target names put `R` on the arm at +x and `L` on the leg at -x. The line is found by its text, so a moved or fixed line shows up. */
const BEST_ARMS: Place = { file: 'src/rich/best-builder.ts', needle: '([[1,P.armR,P.elbR,cut.armR],[-1,P.armL,P.elbL,cut.armL]] as const)' }
const BEST_LEGS: Place = { file: 'src/rich/best-builder.ts', needle: '([[-1,P.legL,P.kneeL],[1,P.legR,P.kneeR]] as const)' }
const PENDING: Readonly<Record<string, readonly Place[]>> = {
  'zombie:setPose armR (arm)': [BEST_ARMS, { file: 'src/rich/animator.ts', needle: 'const [armR, armL] = rig.arms' }],
  'zombie:setPose armL (arm)': [BEST_ARMS, { file: 'src/rich/animator.ts', needle: 'const [armR, armL] = rig.arms' }],
  'zombie:setPose elbR (elbow)': [BEST_ARMS],
  'zombie:setPose elbL (elbow)': [BEST_ARMS],
  'zombie:setPose legL (leg)': [BEST_LEGS, { file: 'src/rich/animator.ts', needle: 'const [legL, legR] = rig.legs' }],
  'zombie:setPose legR (leg)': [BEST_LEGS, { file: 'src/rich/animator.ts', needle: 'const [legL, legR] = rig.legs' }],
  'zombie:setPose kneeL (knee)': [BEST_LEGS],
  'zombie:setPose kneeR (knee)': [BEST_LEGS],
  'avatar:setPose armR (arm)': [{ file: 'src/player/avatar.ts', needle: 'armR: rig.arms[0]!.g.rotation.x' }, { file: 'src/player/avatar.ts', needle: 'const armOf = { R: rig.arms[1]!, L: rig.arms[0]! }' }],
  'avatar:setPose armL (arm)': [{ file: 'src/player/avatar.ts', needle: 'armL: rig.arms[1]!.g.rotation.x' }],
  'avatar:setPose elbR (elbow)': [{ file: 'src/player/avatar.ts', needle: 'elbR: rig.arms[0]!.el.rotation.x' }],
  'avatar:setPose elbL (elbow)': [{ file: 'src/player/avatar.ts', needle: 'elbL: rig.arms[1]!.el.rotation.x' }],
  'avatar:setPose legL (leg)': [{ file: 'src/player/avatar.ts', needle: 'legL: rig.legs[0]!.g.rotation.x' }, { file: '../game-characters/src/gait/profile.ts', needle: '`arms[0]` is the right arm' }],
  'avatar:setPose legR (leg)': [{ file: 'src/player/avatar.ts', needle: 'legR: rig.legs[1]!.g.rotation.x' }],
  'avatar:setPose kneeL (knee)': [{ file: 'src/player/avatar.ts', needle: 'kneeL: rig.legs[0]!.kn.rotation.x' }],
  'avatar:setPose kneeR (knee)': [{ file: 'src/player/avatar.ts', needle: 'kneeR: rig.legs[1]!.kn.rotation.x' }],
}
const lineOf = (place: Place): number | undefined => {
  const index = readFileSync(join(process.cwd(), place.file), 'utf8').split('\n').findIndex((line) => line.includes(place.needle))
  return index < 0 ? undefined : index + 1
}
const where = (id: string): string => (PENDING[id] ?? []).map((place) => `${place.file}:${lineOf(place) ?? '??'}`).join(' + ')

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

  const avatar = createPlayerAvatar(THREE, { cascade: false })
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  for (const [name, kind] of POSE_NAMES) add('avatar', `setPose ${name} (${posePart(kind)})`, String(name).slice(-1) as Side, world(nodeMovedBy(avatar.rig, name)).x)
  for (const side of ['R', 'L'] as const) {
    add('avatar', `hand('${side}')`, side, world(avatar.hand(side)).x)
    add('avatar', `shoulder('${side}')`, side, world(avatar.shoulder(side)).x)
    const group = avatar.root.getObjectByName(`hand_group_${side}`)
    if (group) add('avatar', `hand_group_${side}`, side, world(group).x)
  }
  return out
}

describe('body-sides (spec 027 T0.5)', () => {
  it(`finds the names that put left and right on the wrong side of +x at or under ${FAILING_CEILING}`, () => {
    const bindings = measure()
    const wrong = bindings.filter((b) => b.side !== sideAt(b.x))
    if (process.env.BODY_GUARD_TABLE === '1') {
      process.stdout.write(`${bindings.map((b) => `${b.id} | named ${b.side} | x ${b.x.toFixed(3)} | ${b.side === sideAt(b.x) ? 'ok' : `CONTRADICTS at ${where(b.id)}`}`).join('\n')}\nTOTAL contradictions ${wrong.length}/${bindings.length}\n`)
    }
    expect(bindings.length).toBeGreaterThan(0)
    const unlisted = wrong.filter((b) => !(b.id in PENDING)).map((b) => b.id)
    expect(unlisted, 'a contradiction that is not a pending entry').toEqual([])
    const stale = Object.keys(PENDING).filter((id) => !wrong.some((b) => b.id === id))
    expect(stale, 'pending entries that no longer contradict: remove them and lower FAILING_CEILING').toEqual([])
    const lost = Object.entries(PENDING).flatMap(([id, places]) => places.filter((place) => lineOf(place) === undefined).map((place) => `${id}: ${place.file} "${place.needle}"`))
    expect(lost, 'pending entries whose line is no longer in the file').toEqual([])
    expect(wrong.length, `lower FAILING_CEILING to ${wrong.length} when this falls`).toBeLessThanOrEqual(FAILING_CEILING)
  })
})

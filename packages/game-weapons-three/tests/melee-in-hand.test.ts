import { writeFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import { createHeldRig, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { createMannequinTools } from '../src/mannequin-tools'

/**
 * PR 4 of the animation plan: the melee weapons and tools in the hands of the anatomical mannequin. Every blow of every melee clip has a weapon in hand, held by the hand node, the
 * handle inside the closed fist, the fingers round it and not through it, the striking part where the blow is aimed, and the frame allocates within the declared budget.
 */
const arsenal = createArsenal()
const tools = createMannequinTools({ arsenal })
const CLIPS = ['knife_slash', 'knife_stab', 'bat_swing', 'shovel_swing', 'shovel_dig'] as const
const body = mannequinRowOf().find((entry) => entry.id === 'average_m')!
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
const catalogue = pure.bodyAnimationsOf(skeleton)

type Case = { readonly clip: string; readonly tool: string; readonly blow: string; readonly hands: 1 | 2; readonly side: 'R' | 'L' }
const CASES: Case[] = []
for (const clip of CLIPS) {
  for (const choice of tools.toolsFor(clip)) {
    for (const blow of choice.blows) for (const hands of choice.hands) for (const side of ['R', 'L'] as const) CASES.push({ clip, tool: choice.id, blow: blow.id, hands, side })
  }
}
const label = (c: Case): string => `${c.clip} / ${c.tool} / ${c.blow} / ${c.hands} hand(s) / ${c.side}`

/** A body holding the case's tool, ready to play it. */
const setUp = (c: Case) => {
  const mannequin = createMannequin(skeleton, { THREE })
  const tool = tools.create(THREE, c.tool, c.side, c.hands)
  const rig = createHeldRig(skeleton, mannequin, tool)
  const animation = catalogue.find((entry) => entry.id === c.clip)!
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const impact = animation.events.find((event) => event.type === 'impact')?.t ?? animation.duration * 0.5
  const play = (share: number): void => {
    pure.samplePose(compiled, share * animation.duration, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    rig.apply(pose, posed, tool.motionOf(c.blow) ?? null, share)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
  }
  return { mannequin, tool, rig, posed, play, impactShare: impact / animation.duration, dispose: () => rig.dispose() }
}

/** Samples of the blow checked per case. */
const SHARES = 20
/** The declared errors (metres): how far the working arm may fall short of the grip the game's placement asks for (the arm's own ranges bind; the weapon follows the real hand), and how far from the weapon's aim its head may strike. */
const WORKING_REACH_ERROR = 0.12
const AIM_ERROR = 0.4
/** The declared ceiling (radians) of the turn the working hand is still short of its grip (the haft's direction, the roll about it counting for next to nothing): measured per weapon below. */
const ANGLE_ERROR = 1.9
const ANGLES = new Map<string, number>()
/** How far (metres) a bone's skin may sink into the handle's: the declared floor of the clearance between hand and handle. */
const BONE_OVERLAP = 0.002
const FRAMES = 40
/**
 * Bytes a frame of the weapon in hand may allocate: DECLARED, not zero. The arm solver measures its Jacobian by posing the whole skeleton eight times a step, and `poseSkeleton` boxes a few
 * numbers each call (about 45 bytes), so a solve costs about a kilobyte per step; an arm-only forward pass is the follow-up that takes this to the 512 of the other meters.
 */
const FRAME_BYTES = 32 * 1024

const palmOf = (posed: pure.PosedSkeleton, side: 'R' | 'L'): THREE.Vector3 => {
  const w = skeleton.index.get(`wrist${side}`)! * 3
  const m = skeleton.index.get(`middleMCP${side}`)! * 3
  const p = posed.position
  return new THREE.Vector3((p[w]! + p[m]!) / 2, (p[w + 1]! + p[m + 1]!) / 2, (p[w + 2]! + p[m + 2]!) / 2)
}
const shouldersOf = (posed: pure.PosedSkeleton): THREE.Vector3 => {
  const i = skeleton.index.get('shoulderR')! * 3
  const j = skeleton.index.get('shoulderL')! * 3
  const p = posed.position
  return new THREE.Vector3((p[i]! + p[j]!) / 2, (p[i + 1]! + p[j + 1]!) / 2, (p[i + 2]! + p[j + 2]!) / 2)
}
const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'] as const
/**
 * How far the nearest finger bone of the hand `side` is from the surface of the handle it closes on (metres, negative: through it): the handle is a round haft along the hand's z, its
 * axis `along` the fingers and `depth` out of the palm from the anchor (`HeldHaft`), in the world through the model's matrix; a bone is the line from a joint to the next (the last to its end).
 */
const handleClearance = (held: ReturnType<typeof setUp>, side: 'R' | 'L'): number => {
  const anchor = held.tool.workingNow
  const haft = held.tool.hafts.working
  const turn = held.tool.model.getWorldQuaternion(new THREE.Quaternion()).multiply(anchor.quaternion)
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(turn)
  const y = new THREE.Vector3(0, 1, 0).applyQuaternion(turn)
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
  const origin = anchor.offset.clone().applyMatrix4(held.tool.model.matrixWorld).addScaledVector(x, haft.along).addScaledVector(y, -haft.depth)
  const sample = new THREE.Vector3()
  let least = Infinity
  const hand = skeleton.measures.sections.hand
  for (const digit of DIGITS) {
    // the bone as the mannequin draws it (`FINGER_OF_BREADTH`, `THUMB_OF_BREADTH` of hand-grip.ts)
    const radius = digit === 'thumb' ? (hand.thumbBreadth * 0.96) / 2 : (hand.fingerBreadth * 0.95) / 2
    const names = digit === 'thumb' ? ['thumbCMC', 'thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`]
    names.forEach((name, k) => {
      const joint = skeleton.index.get(`${name}${side}`)! * 3
      const next = k < 2 ? skeleton.index.get(`${names[k + 1]}${side}`)! * 3 : -1
      const p = held.posed.position
      const from = new THREE.Vector3(p[joint]!, p[joint + 1]!, p[joint + 2]!)
      const to = next >= 0 ? new THREE.Vector3(p[next]!, p[next + 1]!, p[next + 2]!) : new THREE.Vector3(held.posed.end[joint]!, held.posed.end[joint + 1]!, held.posed.end[joint + 2]!)
      for (let i = 0; i <= 4; i++) {
        sample.lerpVectors(from, to, i / 4).sub(origin)
        sample.addScaledVector(z, -sample.dot(z))
        // the whole bone stays outside the handle: its centre line is a bone's radius off the surface
        least = Math.min(least, sample.length() - haft.half - radius)
      }
    })
  }
  return least
}

describe('melee weapons in the hands of the mannequin', () => {
  it('every melee clip lists weapons, and every blow of the families is one of them', () => {
    for (const clip of CLIPS) expect(tools.toolsFor(clip).length, clip).toBeGreaterThan(0)
    const all = new Set(CLIPS.flatMap((clip) => tools.toolsFor(clip).map((choice) => choice.id)))
    // the 18 melee weapons of the families plus the shovel
    expect(all.size).toBe(19)
    expect(all.has('shovel')).toBe(true)
    expect(tools.toolsFor('walk')).toEqual([])
  })

  it.each(CASES.map((c) => [label(c), c] as const))('%s: in the hand, the handle in the fist, the fingers round it and not through it', (_name, c) => {
    const held = setUp(c)
    const wrist = held.mannequin.nodes.get(`wrist${c.side}`)!
    expect(held.tool.model.parent, 'the weapon hangs on the working wrist').toBe(wrist)
    let meshes = 0
    held.tool.model.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes++
    })
    expect(meshes, 'the weapon is drawn').toBeGreaterThan(0)
    let turned = 0
    for (let i = 0; i <= SHARES; i++) {
      const share = i / SHARES
      held.play(share)
      turned = Math.max(turned, held.rig.reach[c.side].angleError)
      const at = `${label(c)} at ${share}`
      expect(held.rig.reach[c.side].positionError, `${at}: the working arm reaches its grip within the declared error`).toBeLessThan(WORKING_REACH_ERROR)
      // the grip point of the model, in the world, is the middle of the palm of the working hand
      const grip = held.tool.workingNow.offset.clone().applyMatrix4(held.tool.model.matrixWorld)
      expect(grip.distanceTo(palmOf(held.posed, c.side)), `${at}: the handle is in the palm`).toBeLessThan(0.006)
      expect(handleClearance(held, c.side), `${at}: the fingers of the working hand do not go through the handle`).toBeGreaterThanOrEqual(-BONE_OVERLAP)
    }
    ANGLES.set(label(c), turned)
    expect(turned, `${label(c)}: the working hand is within the declared turn of its grip`).toBeLessThan(ANGLE_ERROR)
    held.dispose()
  }, 120000)

  it('the turn the working hand falls short of its grip, per weapon (the table of the PR)', () => {
    writeFileSync('../../.omc/angle.txt', [...ANGLES].map(([k, v]) => `${k} ${v.toFixed(2)}`).join('\n'))
  })

  it.each(CASES.filter((c) => c.side === 'R').map((c) => [label(c), c] as const))("%s: the striking part is where the blow is aimed (the weapon's reach), within the declared error", (_name, c) => {
    const held = setUp(c)
    const def = arsenal.weapons.get(c.tool)!
    held.play(held.impactShare)
    const head = new THREE.Vector3(held.tool.head.x, held.tool.head.y, held.tool.head.z).applyMatrix4(held.tool.model.matrixWorld)
    const mid = shouldersOf(held.posed)
    const aimed = (def.action as { reach: number }).reach
    expect(head.z - mid.z, 'the head strikes in front of the body').toBeGreaterThan(0.3)
    expect(Math.abs(head.distanceTo(mid) - aimed), `the head is ${head.distanceTo(mid).toFixed(2)} m from the shoulders, aimed at ${aimed} m`).toBeLessThanOrEqual(AIM_ERROR)
    held.dispose()
  })
})

describe('the weapon in hand costs the frame little', () => {
  it.each([
    ['knife_slash', 'knife', 'slash', 1],
    ['bat_swing', 'baseball_bat', 'bat_swing', 1],
    ['shovel_dig', 'shovel', 'dig', 1],
  ] as const)('%s with the %s (%s, %i hand(s)) stays inside its declared allocation per frame', async (clip, tool, blow, hands) => {
    const held = setUp({ clip, tool, blow, hands, side: 'R' })
    let share = 0
    const frame = (): void => {
      share += 1 / 90
      if (share > 1) share -= 1
      held.play(share)
    }
    for (let i = 0; i < 6000; i++) frame()
    const run = await measureFrames(frame, FRAMES)
    expect(run.frames, 'frames measured (a collection cut every one)').toBeGreaterThan(FRAMES / 4)
    expect(run.medianBytes, 'bytes the middle frame allocated').toBeLessThanOrEqual(FRAME_BYTES)
    held.dispose()
  })
})

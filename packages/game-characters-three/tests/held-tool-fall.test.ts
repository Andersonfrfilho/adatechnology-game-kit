/**
 * A body knocked down keeps its gun in the working hand (owner: the pistol stayed standing in the air where the aim had it while the body fell), and takes it back to its grip on the
 * way up. A gun placed on the body (`HeldTool.placed`) is the case: it does not hang on the wrist by itself.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createHeldRig, createPlayerMannequin } from '../src'
import type { HeldTool } from '../src'

const pistolOf = (): HeldTool => {
  const model = new THREE.Group()
  const anchor = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const placed = { offset: new THREE.Vector3(-0.1, 1.35, 0.45), quaternion: new THREE.Quaternion() }
  const position: [number, number, number] = [-0.1, 1.35, 0.45]
  const targets = { R: { position, quaternion: [0, -Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number] } }
  return { id: 'pistol', side: 'R', hands: 1, model, working: anchor, workingNow: anchor, support: null, hafts: { working: { along: 0, depth: 0.02, half: 0.015 }, support: null }, placed, motionOf: () => undefined, place: () => targets, dispose: () => undefined }
}

const scene = async () => {
  const avatar = createPlayerMannequin({ THREE })
  // the ground clip's keys are solved off the frame
  await new Promise((done) => setTimeout(done, 0))
  const tool = pistolOf()
  const rig = createHeldRig(avatar.skeleton, avatar.mannequin, tool)
  avatar.setHeld(rig)
  const wrist = avatar.mannequin.nodes.get('wristR')!
  const run = (seconds: number, down: boolean): void => {
    for (let i = 0; i < seconds * 60; i++) avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down })
    avatar.root.updateMatrixWorld(true)
  }
  const gap = (): number => tool.model.getWorldPosition(new THREE.Vector3()).distanceTo(wrist.getWorldPosition(new THREE.Vector3()))
  const height = (): number => tool.model.getWorldPosition(new THREE.Vector3()).y
  return { avatar, tool, rig, run, gap, height }
}

describe('a gun held by a body that falls', () => {
  it('goes down in the hand and comes back to the grip on the way up', async () => {
    const { avatar, tool, run, gap, height } = await scene()
    run(1, false)
    const standing = height()
    run(3, true)
    expect(gap(), 'in the hand').toBeLessThan(0.15)
    expect(height(), 'on the floor with the body').toBeLessThan(standing - 0.8)
    run(4, false)
    expect(tool.model.parent).toBe(avatar.mannequin.root)
    expect(tool.model.position.distanceTo(tool.placed!.offset)).toBeLessThan(1e-6)
  })

  it('leaves nothing behind when the hands are emptied with the body down', async () => {
    const { tool, rig, run } = await scene()
    run(1, false)
    run(1, true)
    rig.dispose()
    expect(tool.model.parent).toBeNull()
  })
})

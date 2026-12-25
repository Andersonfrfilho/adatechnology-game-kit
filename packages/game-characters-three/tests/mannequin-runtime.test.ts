import { skeleton as pure } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { STATE, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import type { CrowdPack, CrowdTarget } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HORDE_CLIPS, createMannequinHorde, createPlayerMannequin, hordeKindOf, playerSkeletonOf, sampleClip } from '../src'

/**
 * The mannequin as a runtime piece (owner, 2026-12-21: "o boneco novo é o único corpo" of the reference district): the player's body without a test room, and the horde of game-crowd drawn
 * as mannequins on the GPU. The drawing itself (the shader in a browser) is checked by prints in both cameras, outside the CI (§9).
 */

const targetAt = (x: number, z: number): CrowdTarget => ({
  state: { x, z, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 },
  grab: () => undefined,
  hurt: () => undefined,
  knock: () => undefined,
  release: () => undefined,
})

describe('createPlayerMannequin', () => {
  it('is the avatar of the test room with no room: a root at the feet, the gaits by speed, the head hidden in first person, the meshes given back', () => {
    const avatar = createPlayerMannequin({ THREE, body: { sex: 'female' } })
    expect(avatar.sex).toBe('female')
    expect(avatar.root.children.length).toBeGreaterThan(0)
    avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false })
    expect(avatar.locomotion.id).toBe('idle')
    for (let k = 0; k < 10; k++) avatar.update(1 / 60, { speed: 1.3, running: false, crouch: false, down: false })
    expect(avatar.locomotion.id).toBe('walk')
    for (let k = 0; k < 10; k++) avatar.update(1 / 60, { speed: 3.6, running: true, crouch: false, down: false })
    expect(avatar.locomotion.id).toBe('run')
    const camera = new THREE.PerspectiveCamera()
    expect(() => avatar.setView('first', camera)).not.toThrow()
    expect(() => avatar.setView('third', null)).not.toThrow()
    let meshes = 0
    avatar.root.traverse((object) => void ((object as THREE.Mesh).isMesh && meshes++))
    expect(meshes).toBeGreaterThan(50)
    avatar.dispose()
  })

  it('builds the skeleton of the sex median adult when the body says only the sex', () => {
    const man = playerSkeletonOf({ sex: 'male' })
    const woman = playerSkeletonOf({ sex: 'female' })
    expect(man.measures.stature).toBeGreaterThan(woman.measures.stature)
    expect(playerSkeletonOf({ sex: 'male', stature: 1.9 }).measures.stature).toBeCloseTo(1.9, 6)
  })
})

describe('the horde as mannequins', () => {
  it('the kind of an agent is a function of its height, the same for its corpse', () => {
    expect(hordeKindOf(1.02, 1)).toBe(0)
    for (const height of [0.93, 1, 1.07]) {
      const kind = hordeKindOf(height, 2)
      expect(kind === 0 || kind === 1).toBe(true)
      expect(hordeKindOf(height, 2)).toBe(kind)
    }
  })

  it('samples a gait cycle evenly and holds a clip once at its end', () => {
    const skeleton = playerSkeletonOf({ sex: 'male' })
    const walk = pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === HORDE_CLIPS.walk)!
    const table = sampleClip(skeleton, walk, 8, true)
    expect(table.frames.length).toBe(8)
    expect(table.cyclic).toBe(true)
    expect(table.frames[0]!.position.length).toBe(skeleton.count * 3)
    // the samples differ: the legs move through the cycle
    const pelvis = skeleton.index.get('ankleL')! * 3
    expect(Math.abs(table.frames[0]!.position[pelvis + 2]! - table.frames[4]!.position[pelvis + 2]!)).toBeGreaterThan(0.05)
  })

  it('draws the crowd chasing the player: runs from afar, strikes within reach, falls when killed (the knockout, never lie_down)', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack() as unknown as CrowdPack, seed: 5, grid: createNavGrid({ size: 160, border: false }), capacity: 32, hunt: { always: true, minChaseSpeed: 3 } })
    const target = targetAt(0, 0)
    crowd.target = target
    const walker = crowd.typeIndex('walker')
    const far = crowd.spawn(0, 30, walker)
    const near = crowd.spawn(0.6, 0.6, walker)
    const scene = new THREE.Group()
    const horde = createMannequinHorde({ THREE, scene, crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], drawDistance: 80, nearAll: 80 })
    await horde.warm()
    expect(horde.kinds[0]).toEqual({ ready: true, fall: true, clips: ['walk', 'run', ...HORDE_CLIPS.strikes], rises: Object.values(pure.KNOCKOUT_CLIPS).map((clips) => clips.up) })
    const frame = { camera: { x: 0, z: 2 }, viewYaw: 0, target: { x: 0, z: 0, alive: true } }
    for (let k = 0; k < 45; k++) {
      crowd.update(1 / 30)
      horde.update(1 / 30, frame)
    }
    expect(crowd.store.state[far]).toBe(STATE.CHASE)
    expect(horde.clipOf(far)).toBe('run')
    expect(horde.clipOf(near)).toBe('strike')
    expect(horde.drawn).toBe(2)
    expect(scene.children.length).toBeGreaterThan(0)
    // the bake fitted the undead colours into the vertices: the skin's pallor is there
    const mesh = scene.children[0] as THREE.Mesh
    const colors = mesh.geometry.getAttribute('color')
    const pallor = new THREE.Color(UNDEAD_MANNEQUIN_LOOKS[0]!.colors.body)
    let found = false
    for (let v = 0; v < colors.count && !found; v++) found = Math.abs(colors.getX(v) - pallor.r) < 1e-3 && Math.abs(colors.getY(v) - pallor.g) < 1e-3 && Math.abs(colors.getZ(v) - pallor.b) < 1e-3
    expect(found).toBe(true)
    // the horde passes the camera to the crowd: the near body is the full mesh, the far one (still some 20 m away) a lower level of detail
    const full = mesh.geometry.index!.count / 3
    expect(horde.triangles).toBeGreaterThan(full)
    expect(horde.triangles).toBeLessThan(full * 1.2)
    crowd.kill(near)
    horde.update(1 / 30, frame)
    expect(crowd.corpses.entries.length).toBe(1)
    expect(horde.drawn).toBe(2)
    horde.dispose()
    crowd.dispose()
  })
})

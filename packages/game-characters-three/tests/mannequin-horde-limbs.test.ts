import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, MISSING, STATE, createCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'

const FRAME = { camera: { x: 0, z: -8 }, viewYaw: Math.PI }
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!

const hordeOf = async () => {
  const pack = undeadCrowdPack({ limbCombat: true })
  const crowd = createCrowd({ pack, seed: 17, capacity: 2 })
  const i = crowd.spawn(0, 0, crowd.typeIndex('walker'))
  // one of those with both feet whole: a broken one limps by itself
  crowd.store.identity[i] = 0x12345679
  crowd.store.armHp[i * 2] = crowd.store.armHp[i * 2 + 1] = 60
  const scene = new THREE.Group()
  const horde = createMannequinHorde({ THREE, scene, crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
  await horde.warm()
  return { crowd, i, horde, scene }
}

describe('the horde mannequin follows limb state', () => {
  it('limps on the injured side and keeps a legless body crawling through get-up state', async () => {
    const { crowd, i, horde } = await hordeOf()
    crowd.store.limp[i] = 1
    crowd.store.legHp[i * 2] = 40
    crowd.store.legHp[i * 2 + 1] = 80
    crowd.store.renderSpeed[i] = 0.5
    for (let n = 0; n < 3; n++) horde.update(1 / 60, FRAME)
    expect(horde.clipOf(i)).toBe('limp_left')
    const rig = playerSkeletonOf(LOOK)
    const hand = horde.poseOf(i)!.position
    for (const side of ['L', 'R']) {
      const base = rig.index.get('littleMCP' + side)! * 3
      const mid = rig.index.get('littlePIP' + side)! * 3
      const tip = rig.index.get('littleDIP' + side)! * 3
      const v = (j: number) => new THREE.Vector3().fromArray(hand, j)
      const bend = v(mid).sub(v(base)).angleTo(v(tip).sub(v(mid)))
      expect(bend).toBeGreaterThan(0.45)
    }

    crowd.store.crawl[i] = 1
    crowd.store.balance[i] = BALANCE.GETTING_UP
    horde.update(1 / 60, FRAME)
    // it rolls onto its belly first, then goes on by its arms
    expect(horde.clipOf(i)).toBe('rise')
    crowd.store.balance[i] = BALANCE.STANDING
    horde.update(1 / 60, FRAME)
    expect(horde.clipOf(i)).toBe('crawl')
    crowd.store.missing[i] = MISSING.LEG_L
    for (let n = 0; n < 40; n++) horde.update(1 / 60, FRAME)
    const thigh = horde.bodyVolumes(i)!.find((v) => v.region === 4 && v.retained)!
    expect(thigh).toBeDefined()
    const end = new THREE.Vector3(...thigh.end)
    expect(end.distanceTo(new THREE.Vector3(...thigh.start))).toBeLessThan(rig.measures.thigh * 0.75)
    for (let n = 0; n < 21; n++) horde.update(1 / 60, FRAME)
    expect(end.distanceTo(new THREE.Vector3(...horde.bodyVolumes(i)!.find((v) => v.retained)!.end))).toBeGreaterThan(0.01)
    horde.dispose()
  })

  it('does not flip between rest and walk while its speed swings at the edge of its reach', async () => {
    const { crowd, i, horde } = await hordeOf()
    crowd.store.renderSpeed[i] = 0
    horde.update(1 / 60, FRAME)
    const seen = new Set<string>()
    for (let n = 0; n < 240; n++) {
      crowd.store.renderSpeed[i] = 0.12 + 0.11 * Math.sin(n / 10)
      horde.update(1 / 60, FRAME)
      seen.add(horde.clipOf(i))
    }
    expect([...seen]).toEqual(['idle'])
    crowd.store.renderSpeed[i] = 0.6
    horde.update(1 / 60, FRAME)
    expect(horde.clipOf(i)).toBe('walk')
    crowd.store.renderSpeed[i] = 0.2
    horde.update(1 / 60, FRAME)
    expect(horde.clipOf(i)).toBe('walk')
    horde.dispose()
  })

  it('keeps biting between swings while the prey is within reach', async () => {
    const { crowd, i, horde } = await hordeOf()
    const frame = { ...FRAME, target: { x: 0, z: 1, alive: true } }
    crowd.store.strikeArm[i] = 0
    const seen = new Set<string>()
    for (let n = 0; n < 300; n++) {
      const isSwinging = n % 100 < 30
      crowd.store.state[i] = isSwinging ? STATE.SWING : STATE.CHASE
      crowd.store.stateTimer[i] = isSwinging ? (30 - (n % 100)) / 60 : 0
      horde.update(1 / 60, frame)
      seen.add(horde.clipOf(i))
    }
    expect([...seen]).toEqual(['strike'])
    horde.update(1 / 60, { ...FRAME, target: { x: 0, z: 9, alive: true } })
    crowd.store.state[i] = STATE.CHASE
    horde.update(1 / 60, { ...FRAME, target: { x: 0, z: 9, alive: true } })
    expect(horde.clipOf(i)).toBe('idle')
    horde.dispose()
  })

  it('exposes registered tissue on damage only and retires the instances with the body', async () => {
    const { crowd, i, horde, scene } = await hordeOf()
    crowd.store.hp[i] = 300
    crowd.damage(i, { region: 1, amount: 5, distance: 2, cut: 1 })
    expect(crowd.store.missing[i]! & MISSING.OPEN_CHEST).toBe(0)
    crowd.damage(i, { region: 1, amount: 60, distance: 2, cut: 1 })
    expect(crowd.store.missing[i]! & MISSING.OPEN_CHEST).toBeTruthy()
    crowd.store.missing[i]! |= MISSING.ARM_R | MISSING.LEG_L
    horde.update(1 / 60, FRAME)
    for (const joint of ['thoracic', 'shoulderR', 'hipL']) {
      const mesh = scene.getObjectByName('anatomy:' + joint) as THREE.InstancedMesh
      expect(mesh.count).toBe(1)
      expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(60)
      expect(mesh.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true)
    }
    expect(horde.bodyVolumes(i)!.some(v => v.region === 3 && v.retained)).toBe(true)
    crowd.store.missing[i] = 0
    horde.update(1 / 60, FRAME)
    expect((scene.getObjectByName('anatomy:hipL') as THREE.InstancedMesh).count).toBe(0)
    horde.dispose()
    expect(scene.getObjectByName('anatomy:hipL')).toBeUndefined()
  })

  it('uses the simulation-selected arm for a limb-combat strike, never starts one from proximity, and cancels a lost hand', async () => {
    const { crowd, i, horde } = await hordeOf()
    const target = { x: 0, z: 0.7, alive: true }
    for (let n = 0; n < 3; n++) horde.update(1 / 60, { ...FRAME, target })
    expect(horde.clipOf(i)).not.toBe('strike')

    crowd.store.strikeArm[i] = 0
    crowd.store.state[i] = STATE.SWING
    crowd.store.stateTimer[i] = 0.45
    horde.update(1 / 60, { ...FRAME, target })
    expect(horde.clipOf(i)).toBe('strike')

    crowd.store.armHp[i * 2] = 0
    crowd.store.missing[i] = MISSING.ARM_L_BROKEN
    horde.update(1 / 60, { ...FRAME, target })
    expect(horde.clipOf(i)).not.toBe('strike')
    horde.dispose()
  })

  it('keeps the hole of a round on the skin it met, on its feet and dead on the floor', async () => {
    const { crowd, i, horde, scene } = await hordeOf()
    horde.update(1 / 60, FRAME)
    const chest = horde.wound(i, { origin: [0, 1.3, 4], direction: [0, 0, -1], radius: 0.02 })!
    // the skin of the chest: ahead of the body's middle, on the line of the round
    expect(chest[2]).toBeGreaterThan(0.02)
    expect(chest[2]).toBeLessThan(0.3)
    expect(horde.wound(i, { origin: [3, 1.3, 4], direction: [0, 0, -1], radius: 0.02 })).toBeNull()
    const marks = (): number[] => {
      const mesh = scene.children.find((child) => child.name === 'mannequin-gpu-batch') as THREE.Mesh
      const shader = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '' }
      ;(mesh.material as THREE.Material[])[0]!.onBeforeCompile(shader as never, undefined as never)
      return [...(shader.uniforms.gMarks!.value.image.data as unknown as Float32Array).slice(0, 8)]
    }
    const alive = marks()
    expect(alive[3]).toBeCloseTo(0.02)
    expect(alive[7]).toBe(0)
    crowd.kill(i)
    horde.update(1 / 60, FRAME)
    expect(crowd.store.n).toBe(0)
    expect(marks()).toEqual(alive)
    // a body that comes after in the same row has none
    crowd.corpses.remove(0)
    horde.update(1 / 60, FRAME)
    const next = crowd.spawn(0, 0, crowd.typeIndex('walker'))
    horde.update(1 / 60, FRAME)
    expect(horde.poseOf(next)).not.toBeNull()
    expect(marks()[3]).toBe(0)
    horde.dispose()
  })
})

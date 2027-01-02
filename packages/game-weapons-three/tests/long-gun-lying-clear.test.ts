import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import { wornInBody } from './support/worn-in-body'
import { yieldToRunner } from './support/yield-to-runner'

// Lying on the belly with the shells on the vest, the palm of the support hand went 51 to 55 mm under the floor on its way round the flank, and its fingers up to 29 mm into the chest at the loops (2027-01-01).
/** Frames the body takes to lie down, those of a round there, the rounds (every loop of the eight, and the first again) and the way back to the forend. */
const LIES_DOWN = 320
const ROUND = 66
const ROUNDS = 9
const BACK = 30

/** Millimetres, the deepest in any frame: the hand, the forearm and the shell in the hand under the floor, the hand in the skin of the chest and of the hips (`wornInBody`: less than 1.5 is a graze). */
interface Most { readonly handUnder: number; readonly forearmUnder: number; readonly shellUnder: number; readonly inChest: number; readonly inHips: number }
const CLEAR: Most = { handUnder: 0, forearmUnder: 0, shellUnder: 0, inChest: 0, inHips: 0 }
/**
 * DEBT, as measured; it may only go down. On the vest, the fingers closed on a shell in the first loop, by the floating ribs (a woman's shell lies there 16 mm off the skin, less than a finger under it takes): on no other frame. At the waist, the shells lie
 * between the hips and the floor: every turn of the hand on the two farthest round to the front is in one or in the other.
 */
const OWED: Readonly<Record<string, Partial<Most>>> = {
  'female chest': { inChest: 5.3 },
  'male side': { inChest: 3.7 },
  'male waist': { handUnder: 23, forearmUnder: 5.4, inChest: 32.2, inHips: 55.6 },
  'female waist': { handUnder: 21.9, forearmUnder: 5.5, inChest: 7.4, inHips: 46.5 },
}

type Case = { readonly weapon: string; readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly shells: 'waist' | 'chest' | 'side' }
const CASES: readonly Case[] = [
  ...(['male', 'female'] as const).flatMap((sex) => (['waist', 'chest', 'side'] as const).map((shells) => ({ weapon: 'remington_870', sex, side: 'R' as const, shells }))),
  { weapon: 'mossberg_590', sex: 'male', side: 'L', shells: 'chest' },
  { weapon: 'cbc_pump_military_3_0', sex: 'female', side: 'L', shells: 'side' },
]

const point = new THREE.Vector3()
/** How far the lowest corner of the drawn meshes is under the floor, mm. */
const underFloor = (meshes: readonly THREE.Mesh[]): number => {
  let low = 0
  for (const mesh of meshes) {
    const corners = mesh.geometry.getAttribute('position')
    for (let i = 0; i < corners.count; i++) low = Math.min(low, point.fromBufferAttribute(corners, i).applyMatrix4(mesh.matrixWorld).y)
  }
  return -low * 1000
}

describe('the support arm of a long gun loaded lying is over the floor and out of the trunk', () => {
  it.each(CASES)('$weapon $sex $side, the shells at the $shells', { timeout: 240_000 }, async ({ weapon, sex, side, shells }) => {
    const { gunner, step, goes, support, model } = scene(weapon, side, 'third', sex, undefined, shells !== 'waist', shells)
    goes.crouch = true
    gunner.lying = true
    step(LIES_DOWN)
    await yieldToRunner()
    const { root } = gunner.avatar
    const drawnOn = (joints: RegExp): THREE.Mesh[] => {
      const found: THREE.Mesh[] = []
      root.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && joints.test(node.parent!.name) && found.push(node as THREE.Mesh)))
      return found
    }
    const hand = drawnOn(new RegExp(`^(wrist|thumb|index|middle|ring|little).*${support}$`)), forearm = drawnOn(new RegExp(`^(elbow|forearm)${support}$`))
    expect(hand.length, 'the meshes of the hand').toBeGreaterThan(15)
    expect(forearm.length, 'the meshes of the forearm').toBeGreaterThan(1)
    // the hand looked for in each part of the trunk by itself
    const pieces = ['skin:thoracic', 'skin:pelvis'].map((name) => ({ name, meshes: hand }))
    const held = model().getObjectByName('held-shell')!
    const worst = { handUnder: { mm: 0, when: '' }, forearmUnder: { mm: 0, when: '' }, shellUnder: { mm: 0, when: '' }, inChest: { mm: 0, when: '' }, inHips: { mm: 0, when: '' } } satisfies Record<keyof Most, unknown>
    const play = async (what: string, frames: number): Promise<void> => {
      for (let i = 1; i <= frames; i++) {
        step()
        const shell: THREE.Mesh[] = []
        if (held.visible) held.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && shell.push(node as THREE.Mesh)))
        const sunk = wornInBody(root, pieces, (piece, part) => !part.startsWith(piece))
        const into = (trunk: string): number => (sunk.get(trunk)?.depth ?? 0) * 1000
        const now: Most = { handUnder: underFloor(hand), forearmUnder: underFloor(forearm), shellUnder: underFloor(shell), inChest: into('skin:thoracic'), inHips: into('skin:pelvis') }
        for (const key of Object.keys(now) as (keyof Most)[]) if (now[key] > worst[key].mm) worst[key] = { mm: now[key], when: `${what}, frame ${i}` }
      }
      await yieldToRunner()
    }
    expect(gunner.act('reload')).toBe(true)
    for (let round = 1; round <= ROUNDS; round++) {
      await play(`round ${round}`, ROUND)
      gunner.loaded('round')
    }
    gunner.loaded('done')
    await play('back on the forend', BACK)
    gunner.dispose()
    const most: Most = { ...CLEAR, ...OWED[`${sex} ${shells}`] }
    const wrong = (Object.keys(worst) as (keyof Most)[]).filter((key) => worst[key].mm > most[key]).map((key) => `${key} ${worst[key].mm.toFixed(1)} mm (${worst[key].when})`)
    expect(wrong).toEqual([])
  })
})

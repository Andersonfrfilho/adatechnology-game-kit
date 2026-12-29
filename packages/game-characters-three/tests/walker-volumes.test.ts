import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { MISSING, createCrowd, createNavGrid, rayHitCrowd, shootCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createMannequinHorde } from '../src'

it('tracks both sides of a turned walker, skips a severed arm and kills on a low-energy skull hit', async () => {
  const pack = undeadCrowdPack({ limbCombat: true })
  const crowd = createCrowd({ pack, seed: 5, grid: createNavGrid({ size: 32 }), capacity: 2 })
  const i = crowd.spawn(2, 3, pack.types.findIndex((type) => type.id === 'walker'))
  const { store } = crowd
  store.helmet[i] = 0
  store.renderYaw[i] = Math.PI / 2
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [UNDEAD_MANNEQUIN_LOOKS[0]!], groundAt: () => 2 })
  try {
    await horde.warm()
    horde.update(1 / 60, { camera: { x: 6, z: 3 }, viewYaw: 0 })
    const options = { bodyVolumes: horde.bodyVolumes, groundAt: () => 2 }
    const body = horde.bodyVolumes(i)!
    for (const region of [2, 3, 4, 5]) {
      const segment = body.find((v) => v.region === region)!
      const [x, y, z] = segment.end
      expect(rayHitCrowd(store, [x + 4, y, z], [-1, 0, 0], options)?.region).toBe(region)
      if (region === 2) {
        store.missing[i] = MISSING.ARM_L
        expect(rayHitCrowd(store, [x + 4, y, z], [-1, 0, 0], options)?.region).not.toBe(region)
      }
    }
    const [x, y, z] = body.find((v) => v.fatalHit)!.end
    expect(y).toBeGreaterThan(3.4)
    const shot = { origin: [x + 4, y, z] as [number, number, number], direction: [-1, 0, 0] as [number, number, number], energy: 10, caliberId: '9x19' }
    store.helmet[i] = 1
    expect(shootCrowd(crowd, shot, options)).toMatchObject({ region: 0, died: false })
    expect(shootCrowd(crowd, shot, options)).toMatchObject({ region: 0, died: true, headshot: true })
    expect(crowd.corpses.entries[0]!.data.missing & MISSING.ARM_L).toBeTruthy()
  } finally {
    horde.dispose()
  }
}, 90_000)

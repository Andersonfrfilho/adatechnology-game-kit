/**
 * O som de cada aparelho que roda (docs/checklist-ajustes.md §5: "máquina de lavar: não faz barulho"): todo `hum` que um aparelho da casa declara é um laço do banco
 * de foley que a sala registra (`FOLEY_BANK` do game-audio), senão a sala o pede e não toca nada.
 */
import { createHousehold } from '@adatechnology/game-interactables-household'
import { FOLEY_BANK, createSoundRegistry } from '@adatechnology/game-audio'
import { createMeshApi } from '@adatechnology/game-interactables-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

describe('todo som de aparelho que roda existe no banco da sala', () => {
  it('cada hum dos aparelhos da casa é um laço do FOLEY_BANK', () => {
    const household = createHousehold({ region: 'br', locale: 'en' })
    const registry = createSoundRegistry([FOLEY_BANK])
    const hums = new Map<string, string>()
    for (const type of household.types) {
      const spec = household.build(type.id, { seed: 3 }, createMeshApi(THREE, { quality: 'game' }).api)
      for (const device of spec.devices ?? []) if (device.hum) hums.set(`${type.id}/${device.id}`, device.hum)
    }
    expect(hums.size).toBeGreaterThanOrEqual(7)
    const missing = [...hums].filter(([, hum]) => !registry.loop(hum)).map(([where, hum]) => `${where}: ${hum}`)
    expect(missing).toEqual([])
  })
})

/**
 * Varredura do grupo J na sala (docs/checklist-ajustes.md §9.4: tiro na garrafa embaixo da mesa, a água saiu de onde a garrafa estava antes). O líquido
 * de todo recipiente com líquido da sala está onde o recipiente está desenhado: depois de cair, rolar ou ser levado e solto, e depois de levar tiro. A
 * falha lista cada recipiente e a distância entre o líquido e o recipiente.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'

const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) room.update(1 / 60)
}
const CONTAINERS = demoItems('en').filter((item) => item.fluid)

describe('grupo J na sala: o líquido segue o recipiente', () => {
  it('todo recipiente com líquido: levado, solto, caído e baleado, o líquido continua dentro dele', () => {
    const wrong: string[] = []
    for (const item of CONTAINERS) {
      const room = makeRoom({ catalog: demoItems('en'), scenery: { table: null, shelf: null } })
      const so = room.spawn(item.id, [0, 0, -1.2], 0)
      run(room, 0.5)
      // taken in the hand and let go somewhere else: it falls by itself to a new place
      room.look([0, 1.6, 0], [0, 0.1, -1.2])
      if (!room.grab()) {
        wrong.push(`${item.id}: não deu para pegar`)
        continue
      }
      run(room, 1)
      room.look([0, 1.6, 0], [1.2, 0.4, -0.6])
      run(room, 0.6)
      const before = new Set(room.fluids.stains().map((stain) => stain.id))
      // thrown gently: it lands somewhere else and rolls (a glass may break as it lands)
      room.throwHeld(2)
      run(room, 2)
      const at = new THREE.Box3().setFromObject(so.root).getCenter(new THREE.Vector3())
      room.setTool('pistol_9mm')
      run(room, 0.4)
      room.look([at.x, at.y + 0.5, at.z + 0.6], [at.x, at.y, at.z])
      room.use()
      run(room, 0.2)
      const container = room.fluids.container(`${so.objectId}_fluid`)
      if (container?.position) {
        // still whole: the liquid is in it, where it is drawn
        const gap = new THREE.Box3().setFromObject(so.root).distanceToPoint(new THREE.Vector3(...container.position))
        if (gap > 0.05) wrong.push(`${item.id}: líquido a ${(gap * 100).toFixed(0)} cm do recipiente`)
      }
      run(room, 2)
      // what ran out of it (a hole, a glass broken as it landed or by the shot) lies where it was, never where it stood before it fell
      const spilled = room.fluids.stains().filter((one) => !before.has(one.id))
      if (spilled.length === 0 && !container?.holes.length) wrong.push(`${item.id}: nem o tombo nem o tiro o abriram`)
      for (const stain of spilled) {
        const off = Math.hypot(stain.center[0] - at.x, stain.center[2] - at.z)
        if (off > 0.6) wrong.push(`${item.id}: o líquido saiu a ${off.toFixed(2)} m de onde o recipiente estava`)
      }
    }
    expect(CONTAINERS.length).toBeGreaterThan(2)
    expect(wrong, `${wrong.length} de ${CONTAINERS.length} recipientes com o líquido fora do lugar:\n${wrong.join('\n')}`).toEqual([])
  })
})

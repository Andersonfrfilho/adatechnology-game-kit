// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { EXPLOSIONS } from '@adatechnology/game-vfx'

import { makeWorld } from './world-helpers'

/**
 * Grupo D (docs/checklist-ajustes.md §0 e §3, "mesa explodida: a marca de explosão fica flutuando no ar em forma de retângulo"). O chão em que os corpos pousam
 * (`ground.at`) inclui o tampo das mesas e bancadas; as marcas de queimado e de terra das explosões eram assentadas nele, por cima do tampo e com a borda
 * descendo pelas laterais (os "painéis pretos verticais"), e ficavam no ar quando a mesa quebrava ou caía. A marca vai no terreno, o que fica: toda explosão do
 * catálogo que deixa marca, detonada logo acima de um tampo de 0,75 m, assenta cada vértice da marca a poucos centímetros do terreno, nenhum no tampo.
 * No código antigo as 17 explosões com marca a deixavam a 0,78 m do terreno (o tampo).
 */
const TABLE_TOP = 0.75
const TABLE_HALF = 0.6
/** Highest a vertex of a mark may stand over the terrain (its own lift over the ground). */
const MARK_LIFT = 0.05

describe('grupo D: a marca de uma explosão fica no terreno, nunca sobre o tampo de uma mesa', () => {
  it('toda explosão do catálogo que deixa marca, detonada sobre um tampo', async () => {
    const scene = new THREE.Scene()
    const world = await makeWorld({ bounds: [-12, -12, 12, 12], blastPacing: false, scene })
    const terrain = world.ground.terrain
    world.ground.addProvider(() => (x, z) => (Math.abs(x) < TABLE_HALF && Math.abs(z) < TABLE_HALF ? TABLE_TOP : 0))
    const marked = Object.entries(EXPLOSIONS).filter(([, def]) => def.mark.scorch || def.mark.crater)
    const wrong: string[] = []
    for (const [id] of marked) {
      world.reset()
      world.effects.world.explosion(id, [0, TABLE_TOP + 0.02, 0], { seed: 1 })
      for (let frame = 0; frame < 30; frame++) world.frame.scheduler.frame(1 / 60, { render: false, exact: true })
      let highest = -Infinity
      let seen = 0
      const at = new THREE.Vector3()
      scene.traverse((node: THREE.Object3D) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh || mesh.geometry?.type !== 'PlaneGeometry' || !mesh.visible) return
        mesh.updateMatrixWorld(true)
        const position = mesh.geometry.getAttribute('position')
        for (let index = 0; index < position.count; index++) {
          at.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld)
          if (Math.abs(at.x) < TABLE_HALF + 1 && Math.abs(at.z) < TABLE_HALF + 1) {
            seen++
            highest = Math.max(highest, at.y - terrain.heightAt(at.x, at.z))
          }
        }
      })
      if (seen === 0) wrong.push(`${id}: nenhuma marca no chão`)
      else if (highest > MARK_LIFT) wrong.push(`${id}: marca a ${highest.toFixed(2)} m do terreno`)
    }
    expect(marked.length).toBeGreaterThan(0)
    expect(wrong, `${wrong.length} de ${marked.length} explosões com marca no ar:\n${wrong.join('\n')}`).toEqual([])
  }, 300_000)
})

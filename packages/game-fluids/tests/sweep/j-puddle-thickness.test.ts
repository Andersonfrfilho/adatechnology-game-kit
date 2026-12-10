/**
 * Varredura do grupo J (docs/checklist-ajustes.md §0, §9.4: a água espalhada fica ridícula, poça enorme sem forma de líquido). Uma poça para de abrir
 * quando chega à espessura de equilíbrio que a tensão superficial segura: a água fica com 3 a 5 mm no chão liso; álcool, sabão e fluido de freio com
 * uns 2 mm; combustível, que molha o chão, com cerca de 1 mm; o viscoso fica mais grosso. Todo líquido do catálogo, meio litro derramado num chão liso, para numa poça
 * com pelo menos essa espessura. A falha lista cada líquido e a espessura em que a poça ficou.
 */
import { describe, expect, it } from 'vitest'

import { LIQUIDS, createFluids } from '../../src'
import type { Quat } from '../../src'

const FLOOR = { id: 'floor', point: [0, 0, 0] as [number, number, number], normal: [0, 1, 0] as [number, number, number], halfSize: [5, 5] as [number, number], porosity: 0 }
/** A espessura mínima real de uma poça no chão liso (m): a água e o que é quase água ficam com 3 a 5 mm; álcool, sabão e fluido de freio, uns 2 mm; combustível molha o chão e fica com cerca de 1 mm. */
const leastThickness = (id: string): number => (/^(fuel|diesel)$/.test(id) ? 0.0009 : /^(spirits|wine|beer|detergent|shampoo|fabric_softener|disinfectant|brake_fluid|motor_oil|cooking_oil|paint)$/.test(id) ? 0.0018 : 0.003)
const tiltZ = (angle: number): Quat => [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)]
/** A área de uma frente de 16 raios (m²). */
const areaOf = (front: readonly number[]): number => {
  let area = 0
  for (let i = 0; i < front.length; i++) area += front[i]! * front[(i + 1) % front.length]!
  return 0.5 * Math.sin((Math.PI * 2) / front.length) * area
}

describe('grupo J: a poça para na espessura de equilíbrio do líquido', () => {
  it('meio litro de todo líquido para com a espessura real', () => {
    const wrong: string[] = []
    for (const liquid of LIQUIDS) {
      const world = createFluids({ seed: 11 })
      world.addSurface(FLOOR)
      world.addContainer({ capacity: 0.5, liquid: liquid.id, liters: 0.5, shape: { kind: 'cylinder', radius: 0.05, height: 0.12 }, opening: 0.05 }, { id: 'c', position: [0, 0.4, 0] })
      world.setTransform('c', [0, 0.4, 0], tiltZ(-Math.PI / 2))
      for (let t = 0; t < 12; t += 0.05) world.update(0.05)
      const stains = world.stains().filter((stain) => stain.liters > 0)
      const liters = stains.reduce((sum, stain) => sum + stain.liters, 0)
      const area = stains.reduce((sum, stain) => sum + areaOf(stain.front), 0)
      if (area <= 0) {
        wrong.push(`${liquid.id}: nenhuma poça`)
        continue
      }
      const thickness = liters / 1000 / area
      const least = leastThickness(liquid.id)
      if (thickness < least) wrong.push(`${liquid.id}: ${(thickness * 1000).toFixed(2)} mm (mínimo ${least * 1000} mm), ${area.toFixed(2)} m²`)
    }
    expect(wrong, `${wrong.length} de ${LIQUIDS.length} líquidos com poça fina demais:\n${wrong.join('\n')}`).toEqual([])
  })
})

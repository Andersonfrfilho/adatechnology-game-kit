/**
 * Varredura das carcaças de chapa (docs/checklist-ajustes.md §5: "máquina de lavar com tiro: não é oca"). Todo aparelho da casa de corpo de chapa de metal (o
 * material que a destruição trata como casca fina, `THICKNESS` da montagem) que tem por dentro um vão (é uma caixa: geladeira, fogão, micro-ondas, máquina de
 * lavar, quadro de luz, caixa de correio) é desenhado como casca: pelo meio de cada lado, do fundo e do tampo, um tiro atravessa a parede desenhada e entra no
 * oco. A parede de um aparelho com isolamento (a geladeira, o forno) é a chapa, a espuma e o forro: até 5 cm. A da máquina de lavar é só a chapa: até 3 mm
 * (no código antigo, blocos de 2 a 3 cm).
 */
import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { DESTRUCTION } from '../../src/destruction'
import { build, closedPoints, holds, localPrims, pack } from '../helpers'

const STEP = 0.0005
/** The thickest wall a sheet-bodied box is drawn with (a fridge's sheet, foam and liner: 4 to 6 cm in a real one), and the least air behind it. */
const WALL_MAX = 0.05
const AIR_MIN = 0.01
/** Sides a ray through the middle does not meet the box by: the mailbox's back is the post it stands on. */
const NOT_A_WALL: Readonly<Record<string, readonly string[]>> = { mailbox: ['back'] }
/** Walls that are only the sheet (no insulation), by type. */
const SHEET_ONLY: Readonly<Record<string, number>> = { washing_machine: 0.003 }
/** Sheet-bodied things that are no box with an inside: a pole, a pipe, a frame of bars, a bottle (its wall is a lathe the box test does not read). */
const NOT_BOXES = new Set(['service_mast', 'clothesline', 'camp_table', 'camp_chair', 'gas_bottle', 'gas_canister', 'lantern_lamp', 'camp_stove', 'blinds'])
const SHEET_METALS = new Set(['steel', 'aluminium'])

function crossing(prims: readonly Primitive[], from: readonly number[], axis: number, sign: number): { wall: number; air: number } | null {
  const at = [...from] as [number, number, number]
  let run = 0
  for (; run < 0.2; run += STEP) {
    at[axis] = from[axis]! + sign * run
    if (prims.some((p) => holds(p, at))) break
  }
  if (run >= 0.2) return null
  let wall = 0
  for (; wall < 0.1; wall += STEP) {
    at[axis] = from[axis]! + sign * (run + wall)
    if (!prims.some((p) => holds(p, at))) break
  }
  let air = 0
  for (; air < 0.1; air += STEP) {
    at[axis] = from[axis]! + sign * (run + wall + air)
    if (prims.some((p) => holds(p, at))) break
  }
  return { wall, air }
}

describe('todo aparelho de chapa é uma casca oca', () => {
  it('cada lado, fundo e tampo: a parede desenhada e o oco atrás dela', () => {
    const wrong: string[] = []
    let walls = 0
    for (const type of pack().types) {
      if (!SHEET_METALS.has(DESTRUCTION[type.id]?.body.material ?? '') || NOT_BOXES.has(type.id)) continue
      const built = build(type.id)
      const prims = [...built.rec.primitives, ...Object.keys(built.rec.parts).flatMap((id) => localPrims(built, id))]
      const points = closedPoints(built)
      const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!)))
      const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]!)))
      const mid = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2)
      const rays: Array<{ name: string; axis: number; sign: number }> = [
        { name: 'left', axis: 0, sign: 1 },
        { name: 'right', axis: 0, sign: -1 },
        { name: 'top', axis: 1, sign: -1 },
        { name: 'back', axis: 2, sign: 1 },
      ]
      for (const ray of rays) {
        if (NOT_A_WALL[type.id]?.includes(ray.name)) continue
        const from = [mid[0]! + (ray.axis === 0 ? 0 : 0.03), mid[1]! + (ray.axis === 1 ? 0 : 0.05), mid[2]! + (ray.axis === 2 ? 0 : 0.02)]
        from[ray.axis] = ray.sign > 0 ? lo[ray.axis]! - 0.01 : hi[ray.axis]! + 0.01
        const met = crossing(prims, from, ray.axis, ray.sign)
        if (!met) continue
        walls++
        const most = SHEET_ONLY[type.id] ?? WALL_MAX
        if (met.wall > most + 1e-6 || met.air < AIR_MIN) wrong.push(`${type.id} ${ray.name}: parede ${(met.wall * 1000).toFixed(1)} mm (até ${most * 1000}), oco ${(met.air * 1000).toFixed(0)} mm`)
      }
    }
    expect(walls, 'paredes medidas').toBeGreaterThanOrEqual(20)
    expect(wrong, wrong.join('\n')).toEqual([])
  })
})

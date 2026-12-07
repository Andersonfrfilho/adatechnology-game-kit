/**
 * Máquina de lavar (docs/checklist-ajustes.md §5): "a porta não tem profundidade (aro e vidro chapados, abertura com bordas erradas)" e "com tiro: não é oca".
 * O que se mede:
 * - a abertura da frente é redonda: todo raio ao longo do eixo pelo anel entre a boca do tambor e a chapa da frente para na moldura, na borracha ou na chapa, a
 *   menos de 3,5 cm da frente (no código antigo a abertura era um quadrado em volta do tambor redondo e os raios dos cantos entravam no gabinete);
 * - a porta tem profundidade: o vidro fica embutido no aro (atrás da face dele) e é uma cuba que entra além das costas da porta e estreita para trás (no código
 *   antigo o vidro era um disco de 3 mm na frente do aro);
 * - o gabinete é de chapa: as chapas de fora (lados, fundo, tampo e frente) têm a espessura de chapa e por trás delas é oco (no código antigo eram blocos de 2 a
 *   3 cm desenhados sobre uma peça que a destruição trata como chapa de 1,2 mm).
 */
import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { build, holds, localPrims, materialOf } from './helpers'

type Point = readonly [number, number, number]
const STEP = 0.0005
/** The cabinet's sheet, at most (a real one is 0.6 to 0.8 mm; drawn 2 mm). */
const SHEET_MAX = 0.003
/** How far behind the front sheet a ray through the ring round the porthole may run before it meets something. */
const RING_STOP = 0.035

const boxesOf = (prims: readonly Primitive[]): Array<Extract<Primitive, { kind: 'box' }>> => prims.filter((p): p is Extract<Primitive, { kind: 'box' }> => p.kind === 'box')

/** Metres a ray from `from` along the unit axis `axis` (0 x, 1 y, 2 z) by `sign` runs before it is inside a primitive, up to `max`. */
function runOf(prims: readonly Primitive[], from: Point, axis: 0 | 1 | 2, sign: 1 | -1, max: number): number {
  for (let run = 0; run <= max; run += STEP) {
    const at: [number, number, number] = [from[0], from[1], from[2]]
    at[axis] += sign * run
    if (prims.some((p) => holds(p, at))) return run
  }
  return Infinity
}

describe('the porthole of the washing machine', () => {
  const built = build('washing_machine')
  // the door stands open: what is in front is the cabinet, the bezel, the gasket and the drum
  const cabinet = built.rec.parts.drum ? [...built.rec.primitives, ...localPrims(built, 'drum')] : built.rec.primitives
  const drum = { y: 0.4, mouth: 0.2 }
  const front = Math.max(...boxesOf(built.rec.primitives).filter((b) => b.w > 0.4 && b.h > 0.1).map((b) => b.z + b.d / 2))

  it('is round: every ray along its axis through the ring between the drum and the front sheet stops at the bezel, the gasket or the sheet', () => {
    const open: string[] = []
    for (let degrees = 0; degrees < 360; degrees += 5) {
      const angle = (degrees * Math.PI) / 180
      for (const radius of [drum.mouth + 0.015, drum.mouth + 0.025, drum.mouth + 0.035, drum.mouth + 0.05, drum.mouth + 0.065, drum.mouth + 0.08]) {
        const from: Point = [radius * Math.cos(angle), drum.y + radius * Math.sin(angle), front + 0.01]
        const run = runOf(cabinet, from, 2, -1, 0.2)
        if (run > 0.01 + RING_STOP) open.push(`${degrees}° r=${radius.toFixed(3)}: ${Number.isFinite(run) ? `${(run * 100).toFixed(1)} cm` : 'nada'}`)
      }
    }
    expect(open, `${open.length} raios entram no gabinete pela abertura:\n${open.slice(0, 20).join('\n')}`).toEqual([])
  })

  it('has a door with depth: the glass sits in its ring, behind its face, as a bowl that reaches past the door into the drum and narrows to the back', () => {
    const door = localPrims(built, 'door')
    const glass = door.filter((p) => materialOf(p) === 'glass')
    const frame = door.filter((p) => materialOf(p) !== 'glass')
    // a glass bowl turned round the door's axis (a lathe laid along +z) runs from its point at the bottom of its profile to its top
    const along = (p: Extract<Primitive, { kind: 'lathe' }>): number[] => p.points.map((q) => p.z + q[1])
    const far = (p: Primitive): number => (p.kind === 'box' ? p.z + p.d / 2 : p.kind === 'cylinder' ? p.z + p.h / 2 : p.kind === 'lathe' ? Math.max(...along(p)) : p.z)
    const near = (p: Primitive): number => (p.kind === 'box' ? p.z - p.d / 2 : p.kind === 'cylinder' ? p.z - p.h / 2 : p.kind === 'lathe' ? Math.min(...along(p)) : p.z)
    const frameFront = Math.max(...frame.map(far))
    const frameBack = Math.min(...frame.map(near))
    const glassFront = Math.max(...glass.map(far))
    const glassBack = Math.min(...glass.map(near))
    /** The widest the glass is at `z`: a cylinder's radius, or where the edges of a lathe's profile cross that depth. */
    const radiusAt = (z: number): number => Math.max(0, ...glass.flatMap((p) => {
      if (p.kind === 'cylinder') return near(p) <= z && far(p) >= z ? [p.r] : []
      if (p.kind !== 'lathe') return []
      const t = z - p.z
      return p.points.flatMap((a, i) => {
        const b = p.points[(i + 1) % p.points.length]!
        if ((a[1] - t) * (b[1] - t) > 0 || a[1] === b[1]) return []
        return [a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1])]
      })
    }))
    expect(frameFront - frameBack, 'depth of the door').toBeGreaterThanOrEqual(0.03)
    expect(frameFront - glassFront, 'glass set in behind the ring face (m)').toBeGreaterThanOrEqual(0.004)
    expect(frameBack - glassBack, 'glass bowl reaching past the back of the door (m)').toBeGreaterThanOrEqual(0.02)
    expect(radiusAt(glassBack + 0.002) / radiusAt(glassFront - 0.002), 'the bowl narrows to the back').toBeLessThan(0.85)
  })

  it('has a cabinet of sheet steel, hollow behind every outer sheet', () => {
    const statics = boxesOf(built.rec.primitives)
    const sizes = (b: (typeof statics)[number]): number[] => [b.w, b.h, b.d].sort((a, c) => a - c)
    const sheets = statics.filter((b) => sizes(b)[1]! >= 0.2)
    const thick = sheets.filter((b) => sizes(b)[0]! > SHEET_MAX).map((b) => `${b.w.toFixed(3)} x ${b.h.toFixed(3)} x ${b.d.toFixed(3)} at (${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)})`)
    expect(sheets.length, 'outer sheets').toBeGreaterThanOrEqual(5)
    expect(thick, `chapas grossas:\n${thick.join('\n')}`).toEqual([])
    // through the middle of each side, the back and the top: the sheet, then at least 5 cm of air before anything (the drum, the far sheet)
    const hw = 0.3
    const hd = 0.3
    const rays: Array<{ name: string; from: Point; axis: 0 | 1 | 2; sign: 1 | -1 }> = [
      { name: 'left', from: [-hw - 0.01, 0.6, 0], axis: 0, sign: 1 },
      { name: 'right', from: [hw + 0.01, 0.6, 0], axis: 0, sign: -1 },
      { name: 'back', from: [0.2, 0.7, -hd - 0.01], axis: 2, sign: 1 },
      { name: 'top', from: [0.2, 0.86, 0], axis: 1, sign: -1 },
    ]
    for (const ray of rays) {
      const entry = runOf(cabinet, ray.from, ray.axis, ray.sign, 0.1)
      const inside: [number, number, number] = [ray.from[0], ray.from[1], ray.from[2]]
      let crossed = 0
      for (; crossed < 0.05; crossed += STEP) {
        inside[ray.axis] = ray.from[ray.axis] + ray.sign * (entry + crossed)
        if (!cabinet.some((p) => holds(p, inside))) break
      }
      const air = runOf(cabinet, inside, ray.axis, ray.sign, 0.06)
      expect(crossed, `${ray.name}: drawn sheet crossed (m)`).toBeLessThanOrEqual(SHEET_MAX)
      expect(air, `${ray.name}: air behind the sheet (m)`).toBeGreaterThanOrEqual(0.05)
    }
  })
})

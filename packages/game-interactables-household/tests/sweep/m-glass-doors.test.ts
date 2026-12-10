/**
 * Varredura das portas de vidro (docs/checklist-ajustes.md §5: "máquina de lavar: a porta não tem profundidade, aro e vidro chapados"). Em toda porta do catálogo
 * que tem vidro: um vidro desenhado como placa plana (janela, espelho) fica sobre a face da folha, no máximo à espessura de um vidro dela; um vidro com corpo
 * (cilindro, caixa) fica embutido na folha, nunca na frente dela, a menos que ele seja a própria folha (o box do chuveiro); e o vidro redondo de uma escotilha é
 * uma cuba que passa das costas da porta, não um disco. No código antigo o vidro da máquina de lavar era um disco de 3 mm de pé 4,5 mm na frente do aro.
 */
import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { build, materialOf, pack } from '../helpers'

/** How far a pane drawn as a plane may lie over its leaf: the thickness of a mirror or a window pane on it. */
const PANE_MAX = 0.004
const lyingAlongZ = (p: Primitive): boolean => p.kind === 'cylinder' && Math.abs(p.rx - Math.PI / 2) < 1e-6
const far = (p: Primitive): number => (p.kind === 'box' ? p.z + p.d / 2 : p.kind === 'cylinder' ? (lyingAlongZ(p) ? p.z + p.h / 2 : p.z + p.r) : p.z)
const near = (p: Primitive): number => (p.kind === 'box' ? p.z - p.d / 2 : p.kind === 'cylinder' ? (lyingAlongZ(p) ? p.z - p.h / 2 : p.z - p.r) : p.z)
/** The face a primitive shows to the front (x by y), m². */
const faceOf = (p: Primitive): number => (p.kind === 'box' ? p.w * p.h : p.kind === 'cylinder' ? (lyingAlongZ(p) ? Math.PI * p.r * p.r : 2 * p.r * p.h) : p.kind === 'plane' ? p.w * p.h : 0)

describe('toda porta de vidro tem o vidro na folha, e a escotilha redonda é uma cuba', () => {
  it('cada porta com vidro do catálogo', () => {
    const wrong: string[] = []
    let doors = 0
    for (const type of pack().types) {
      const built = build(type.id)
      for (const [id, part] of Object.entries(built.rec.parts)) {
        const glass = part.primitives.filter((p) => materialOf(p) === 'glass')
        const frame = part.primitives.filter((p) => materialOf(p) !== 'glass')
        if (glass.length === 0 || frame.length === 0) continue
        doors++
        // the leaf: what of the door shows the most face to the front (the panel, the ring), not its handle
        const widest = Math.max(...frame.map(faceOf))
        const leaf = frame.filter((p) => faceOf(p) >= widest * 0.25)
        const leafFront = Math.max(...leaf.map(far))
        for (const pane of glass) {
          // a glass wider than the leaf is the leaf itself (a shower's glass door held by its profiles)
          if (faceOf(pane) > widest) continue
          const proud = far(pane) - leafFront
          const allowed = pane.kind === 'plane' ? PANE_MAX : 0
          if (proud > allowed + 1e-6) wrong.push(`${type.id}/${id}: vidro (${pane.kind}) ${(proud * 1000).toFixed(1)} mm na frente da folha`)
        }
        const round = glass.filter(lyingAlongZ) as Array<Extract<Primitive, { kind: 'cylinder' }>>
        if (round.length > 0) {
          const radii = new Set(round.map((p) => p.r.toFixed(3)))
          const behind = Math.min(...leaf.map(near)) - Math.min(...round.map(near))
          if (radii.size < 3 || behind < 0.02) wrong.push(`${type.id}/${id}: escotilha chapada (${radii.size} raios, ${(behind * 1000).toFixed(0)} mm além das costas)`)
        }
      }
    }
    expect(doors, 'portas com vidro').toBeGreaterThanOrEqual(8)
    expect(wrong, wrong.join('\n')).toEqual([])
  })
})

/**
 * Varredura dos anéis de tábuas (docs/checklist-ajustes.md §5, a porta da máquina de lavar com "lascas brancas" no aro, na guarnição e na moldura): todo anel feito
 * de caixas viradas para o eixo (aro de escotilha, guarnição, moldura, tambor) é fechado por fora, sem fenda em V entre uma tábua e a vizinha. No código antigo cada
 * tábua tinha a largura da corda no meio da espessura: entre duas tábuas abria uma fenda de `espessura × tan(π/n)` na borda de fora (6,8 mm no aro da porta), que
 * mostrava o que está atrás como uma lasca clara.
 */
import { describe, expect, it } from 'vitest'
import type { Primitive } from '@adatechnology/game-props3d'
import { cornersOf } from '../../src'
import { build, pack } from '../helpers'

type Box = Extract<Primitive, { kind: 'box' }>
type Ring = { readonly where: string; readonly boards: readonly Box[]; readonly center: readonly [number, number]; readonly middle: number }

const BOARDS_MIN = 8
const SAME = 0.001
/** Boards stacked on one point (the slats of a bed) are no ring. */
const RADIUS_MIN = 0.02
/** What the closure leaves alone at the two edges of the ring: half a millimetre. */
const EDGE = 0.0005
const ANGLES = 720
const RADII = 6

const centerOf = (b: Box): [number, number] => [b.x, b.y + b.h / 2]

/** Boards of one look and size whose centres lie on a circle round their mean, each turned to face it: a ring. */
function ringsOf(where: string, prims: readonly Primitive[]): Ring[] {
  const groups = new Map<string, Box[]>()
  for (const p of prims) {
    if (p.kind !== 'box') continue
    const key = `${p.color}|${p.w.toFixed(4)}|${p.h.toFixed(4)}`
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const rings: Ring[] = []
  for (const boards of groups.values()) {
    if (boards.length < BOARDS_MIN) continue
    const centers = boards.map(centerOf)
    const center: [number, number] = [centers.reduce((s, c) => s + c[0], 0) / centers.length, centers.reduce((s, c) => s + c[1], 0) / centers.length]
    const distances = centers.map((c) => Math.hypot(c[0] - center[0], c[1] - center[1]))
    const middle = distances.reduce((s, d) => s + d, 0) / distances.length
    if (middle < RADIUS_MIN || distances.some((d) => Math.abs(d - middle) > SAME)) continue
    const facing = boards.every((b, i) => Math.abs(Math.sin(b.rz - Math.atan2(centers[i]![1] - center[1], centers[i]![0] - center[0]))) < 1e-3)
    if (facing) rings.push({ where, boards, center, middle })
  }
  return rings
}

const covers = (b: Box, x: number, y: number): boolean => {
  const [cx, cy] = centerOf(b)
  const lx = Math.cos(b.rz) * (x - cx) + Math.sin(b.rz) * (y - cy)
  const ly = -Math.sin(b.rz) * (x - cx) + Math.cos(b.rz) * (y - cy)
  return Math.abs(lx) <= b.w / 2 + 1e-9 && Math.abs(ly) <= b.h / 2 + 1e-9
}

/**
 * The points of the ring's band, seen along its axis, that no board covers: the band between the inner and the outer polygon of the boards' faces (at an angle `δ` from
 * the nearest board's middle, the flat at distance `a` lies `a / cos δ` out), half a millimetre in from each.
 */
function holesOf(ring: Ring): number {
  const n = ring.boards.length
  const t = ring.boards[0]!.w
  const facing = ring.boards.map((b) => b.rz)
  let holes = 0
  for (let a = 0; a < ANGLES; a++) {
    const angle = (2 * Math.PI * a) / ANGLES
    const delta = Math.min(...facing.map((rz) => Math.abs(Math.atan2(Math.sin(angle - rz), Math.cos(angle - rz)))))
    if (delta > Math.PI / n + 1e-6) holes += RADII // no board faces this way: a board is missing
    const inner = (ring.middle - t / 2) / Math.cos(delta) + EDGE
    const outer = (ring.middle + t / 2) / Math.cos(delta) - EDGE
    for (let k = 0; k < RADII; k++) {
      const r = inner + ((outer - inner) * k) / (RADII - 1)
      const x = ring.center[0] + r * Math.cos(angle)
      const y = ring.center[1] + r * Math.sin(angle)
      if (!ring.boards.some((b) => covers(b, x, y))) holes++
    }
  }
  return holes
}

/** Every ring of the catalogue, with the other primitives drawn in the same frame (the object's statics, or the part's). */
function catalogueRings(): { ring: Ring; others: readonly Primitive[] }[] {
  const out: { ring: Ring; others: readonly Primitive[] }[] = []
  const add = (where: string, prims: readonly Primitive[]): void => {
    const rings = ringsOf(where, prims)
    const boards = new Set<Primitive>(rings.flatMap((r) => r.boards))
    for (const ring of rings) out.push({ ring, others: prims.filter((p) => !boards.has(p)) })
  }
  for (const type of pack().types) {
    const built = build(type.id)
    add(type.id, built.rec.primitives)
    for (const [id, part] of Object.entries(built.rec.parts)) add(`${type.id}/${id}`, part.primitives)
  }
  return out
}

/** The ring's declared band, seen along its axis: from the inner flats of its boards to the corners of its outer polygon. */
function bandOf(ring: Ring): { inner: number; outer: number } {
  const n = ring.boards.length
  const t = ring.boards[0]!.w
  const apothem = ring.middle + t / 2
  return { inner: apothem - t, outer: apothem / Math.cos(Math.PI / n) }
}

const radiusOf = (ring: Ring, c: readonly number[]): number => Math.hypot(c[0]! - ring.center[0], c[1]! - ring.center[1])

describe('todo anel de tábuas do catálogo é fechado por fora', () => {
  const rings = catalogueRings().map((r) => r.ring)
  it('nenhum ponto da faixa do anel fica entre duas tábuas', () => {
    expect(rings.length, 'anéis achados').toBeGreaterThanOrEqual(6)
    const open = rings.map((ring) => ({ ring, holes: holesOf(ring) })).filter((r) => r.holes > 0)
    expect(open.map(({ ring, holes }) => `${ring.where}: anel de ${ring.boards.length} tábuas, raio ${ring.middle.toFixed(3)} m, ${holes} de ${ANGLES * RADII} pontos sem tábua`)).toEqual([])
  })
})

/** What a ring's drawing may leave past its declared band (CLAUDE.md §13 puts details 2 mm off; a corner past this is a sliver that shows). */
const CONTOUR = 0.001
/** Thickest a sheet in a ring's plane is drawn (m). */
const SHEET_MAX = 0.005

describe('nenhuma lasca sai de uma abertura redonda (aro, guarnição, moldura, recorte da chapa)', () => {
  const found = catalogueRings()
  it('todo canto de tábua fica dentro da faixa declarada do anel, a menos de 1 mm', () => {
    const out: string[] = []
    for (const { ring } of found) {
      const { inner, outer } = bandOf(ring)
      for (const board of ring.boards) {
        for (const c of cornersOf(board)) {
          const r = radiusOf(ring, c)
          if (r > outer + CONTOUR || r < inner - CONTOUR) out.push(`${ring.where} (raio ${ring.middle.toFixed(3)}): canto a ${(r * 1000).toFixed(1)} mm, faixa ${(inner * 1000).toFixed(1)}–${(outer * 1000).toFixed(1)} mm`)
        }
      }
    }
    expect([...new Set(out)]).toEqual([])
  })

  it('nada desenhado no plano do anel entra no vão dele (a chapa recortada para no contorno)', () => {
    const out: string[] = []
    let checked = 0
    for (const { ring, others } of found) {
      const { inner } = bandOf(ring)
      const zs = ring.boards.flatMap((b) => cornersOf(b).map((c) => c[2]))
      const [z0, z1] = [Math.min(...zs), Math.max(...zs)]
      for (const p of others) {
        if (p.kind !== 'box') continue
        const corners = cornersOf(p)
        const pz = corners.map((c) => c[2])
        if (Math.max(...pz) < z0 - SHEET_MAX || Math.min(...pz) > z1 + SHEET_MAX) continue
        // a sheet in the ring's plane (the cut front, a fascia): thin along the axis; a paddle or a handle reaching along it is no sheet
        if (Math.max(...pz) - Math.min(...pz) > SHEET_MAX) continue
        // a box beside the opening keeps every corner outside its circle; a box across it (a shelf, a back plate) is not a cut sheet
        const radii = corners.map((c) => radiusOf(ring, c))
        checked++
        const inside = radii.filter((r) => r < inner - CONTOUR).length
        if (inside > 0 && inside < corners.length && Math.max(...radii) < inner * 4) out.push(`${ring.where}: caixa ${p.color.toString(16)} com ${inside} cantos dentro do vão (${(Math.min(...radii) * 1000).toFixed(1)} mm do centro, vão ${(inner * 1000).toFixed(1)} mm)`)
      }
    }
    expect(checked, 'chapas no plano de um anel (a frente recortada da máquina)').toBeGreaterThanOrEqual(48)
    expect([...new Set(out)]).toEqual([])
  })
})

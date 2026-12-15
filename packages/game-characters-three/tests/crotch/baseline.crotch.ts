import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { it } from 'vitest'

import { MANNEQUIN_ROW } from '../helpers/mannequin-row'
import { azimuthAt, azimuthLevels, columnTurning, crotchBody, dihedralSplit, frontColumns, gapAt, junctionTurning, spacing } from '../helpers/crotch-measure'

/**
 * The numeric baseline of the lower trunk (skin:pelvis) of the 9 bodies of the row at rest (spec 027 phase 0, plano-virilha.md section 6.1), written as JSON and CSV into CROTCH_OUT
 * (default: the boneco folder of bugs-prints, base-virilha/). Not a guard: it asserts nothing. Run: pnpm test:crotch tests/crotch/baseline.crotch.ts
 */
const out = process.env.CROTCH_OUT ?? join(process.env.HOME ?? '', 'Documents/personal/bugs-prints/golpe-antebraco/anatomia/boneco/base-virilha')

it('writes the baseline of the 9 bodies', () => {
  mkdirSync(out, { recursive: true })
  const summary: Record<string, unknown>[] = []
  const turning: string[] = ['body,column,y_m,x_m,turning_deg_per_cm']
  const azimuth: string[] = ['body,y_m,azimuth_f05_deg,azimuth_f08_deg']
  const rings: string[] = ['body,column,span_index,span_cm']
  for (const body of MANNEQUIN_ROW) {
    const b = crotchBody(body)
    const t = junctionTurning(b)
    const d = dihedralSplit(b)
    const s = spacing(b)
    frontColumns(b).forEach((column, c) => {
      for (const q of columnTurning(b, column)) turning.push(`${b.id},${c},${q.y.toFixed(4)},${q.x.toFixed(4)},${q.value.toFixed(3)}`)
    })
    for (const y of azimuthLevels(b)) azimuth.push(`${b.id},${y.toFixed(4)},${azimuthAt(b, y, 0.5).toFixed(2)},${azimuthAt(b, y, 0.8).toFixed(2)}`)
    s.spans.forEach((span, i) => rings.push(`${b.id},${s.column},${i},${span.toFixed(3)}`))
    const levels = azimuthLevels(b)
    const knee = b.stations.find((st) => st.id === 'thigh.distal' && st.side === 1)!
    const mid = b.stations.find((st) => st.id === 'thigh.mid' && st.side === 1)!
    const round = (v: number, k = 3): number => Number(v.toFixed(k))
    summary.push({
      body: b.id,
      heights_m: { top: round(b.topY, 4), waist: round(b.waistY, 4), crest: b.crestY === undefined ? null : round(b.crestY, 4), split: round(b.splitY, 4), crotch: round(b.crotchY, 4), bottom: round(b.bottomY, 4) },
      normal_turning_deg_per_cm: {
        at_crotch: round(t.atCrotch.value),
        at_split: round(t.atSplit.value),
        at_crest: t.atCrest && Number.isFinite(t.atCrest.value) ? round(t.atCrest.value) : null,
        junction_max: { value: round(t.band.value), x: round(t.band.x, 4), y: round(t.band.y, 4) },
        rest_max: { value: round(t.rest.value), x: round(t.rest.x, 4), y: round(t.rest.y, 4) },
      },
      dihedral_max_deg: { saddle_region: round(d.saddle.angle, 1), rest: round(d.rest.angle, 1) },
      azimuth_deg: {
        waist_f05: round(azimuthAt(b, levels[levels.length - 1]!, 0.5), 1),
        crotch_f05: round(azimuthAt(b, levels[0]!, 0.5), 1),
        flattest_f05: round(Math.min(...levels.map((y) => azimuthAt(b, y, 0.5))), 1),
        waist_f08: round(azimuthAt(b, levels[levels.length - 1]!, 0.8), 1),
        crotch_f08: round(azimuthAt(b, levels[0]!, 0.8), 1),
      },
      ring_spacing: { max_neighbour_ratio: round(s.ratio, 2), column: s.column, spans_cm: s.spans.map((v) => round(v, 2)) },
      gap_between_thighs_cm: { crotch_minus_2cm: round(gapAt(b, b.crotchY - 0.02) * 100, 2), mid_thigh: round(gapAt(b, mid.y) * 100, 2), knee_side_end_plus_2cm: round(gapAt(b, b.bottomY + 0.02) * 100, 2), distal_station: round(gapAt(b, knee.y - 1e-6) * 100, 2) },
      skin_pelvis: { vertices: b.positions.length / 3, triangles: (b.mesh.geometry.index!.count / 3) | 0, skin_triangles: (b.mesh.geometry.groups[0]!.count / 3) | 0 },
    })
    b.dispose()
  }
  writeFileSync(join(out, 'base-virilha.json'), `${JSON.stringify(summary, null, 2)}\n`)
  writeFileSync(join(out, 'virilha-viragem-colunas.csv'), `${turning.join('\n')}\n`)
  writeFileSync(join(out, 'virilha-azimute-aneis.csv'), `${azimuth.join('\n')}\n`)
  writeFileSync(join(out, 'virilha-espacamento-coluna.csv'), `${rings.join('\n')}\n`)
})

import { it } from 'vitest'
import { MANNEQUIN_ROW } from '../../src/testing'
import { crotchBody } from '../helpers/crotch-measure'

it('region', () => {
  const rows: string[] = []
  for (const body of MANNEQUIN_ROW) {
    const b = crotchBody(body)
    const hips = b.stations.find((s) => s.id === 'torso.hips')!.y
    const cm = (v: number): string => (v * 100).toFixed(2)
    rows.push(`REG ${b.id} crotch ${cm(b.crotchY)} split ${cm(b.splitY)} hips ${cm(hips)} thighBreadth ${cm(2 * b.thighHalf)} drop ${cm(hips - b.crotchY)} boxTop(split+3) ${cm(b.splitY + 0.03)} boxBottom ${cm(b.crotchY - 0.03)} top-hips ${cm(b.splitY + 0.03 - hips)}`)
    b.dispose()
  }
  console.log(rows.join('\n'))
})

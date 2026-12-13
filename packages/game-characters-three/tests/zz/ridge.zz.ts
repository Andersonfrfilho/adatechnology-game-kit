import { it } from 'vitest'
import { MANNEQUIN_ROW } from '../../src/testing'
import { namedMesh, posedAt } from '../helpers/lower-trunk-profile'
import type { Station } from '../helpers/lower-trunk-profile'

it('ridge', () => {
  const only = process.env.BODY ?? 'full_f'
  for (const body of MANNEQUIN_ROW.filter((b) => b.id === only)) {
    const { mannequin, show, rest } = posedAt(body)
    show(rest())
    const mesh = namedMesh(mannequin, 'skin:pelvis')
    const st = mesh.userData.stations as Station[]
    const crotch = st.find((s) => s.id === 'thigh.proximal' && s.side === 1)!
    const hips = st.find((s) => s.id === 'torso.hips')!
    const hipX = mannequin.nodes.get('hipL')!.position.x - mannequin.nodes.get('pelvis')!.position.x
    const p = mesh.geometry.getAttribute('position')
    const rows = new Map<string, { z: number; x: number }>()
    for (let v = 0; v < p.count; v++) {
      const y = p.getY(v)
      if (p.getX(v) < 0.8 * hipX || y < crotch.y - 1e-6 || y > hips.y + 1e-6) continue
      const k = y.toFixed(5)
      const cur = rows.get(k)
      if (!cur || p.getZ(v) > cur.z) rows.set(k, { z: p.getZ(v), x: p.getX(v) })
    }
    console.log(`RIDGE ${body.id} crotch ${crotch.y.toFixed(5)} hips ${hips.y.toFixed(5)}\n` + [...rows.entries()].sort((a, b) => Number(b[0]) - Number(a[0])).map(([y, r]) => `${y} z=${(r.z * 1000).toFixed(2)} x=${(r.x * 1000).toFixed(1)}`).join('\n'))
  }
})

import { it } from 'vitest'
import { MANNEQUIN_ROW } from '../../src/testing'
import { frontProfile, namedMesh, posedAt } from '../helpers/lower-trunk-profile'
import type { Station } from '../helpers/lower-trunk-profile'

it('profile', () => {
  const only = process.env.BODY ?? 'thin_f'
  for (const body of MANNEQUIN_ROW.filter((b) => b.id === only)) {
    const { mannequin, show, rest } = posedAt(body)
    show(rest())
    const mesh = namedMesh(mannequin, 'skin:pelvis')
    const st = mesh.userData.stations as Station[]
    const crest = st.find((s) => s.id === 'torso.iliacCrest')!
    const hips = st.find((s) => s.id === 'torso.hips')!
    const ys: number[] = []
    for (let y = crest.y - 0.09; y <= crest.y + 0.09; y += 0.005) ys.push(y)
    const z = frontProfile(mesh, 1e-4, ys)
    const out: string[] = [`crest ${crest.y.toFixed(4)} hips ${hips.y.toFixed(4)} stations ${st.filter((s) => s.side === undefined).map((s) => s.id + '@' + s.y.toFixed(3)).join(' ')}`]
    ys.forEach((y, i) => out.push(`${((y - crest.y) * 100).toFixed(1)} ${(z[i]! * 1000).toFixed(2)}`))
    console.log(out.join('\n'))
  }
})

import { writeFileSync } from 'node:fs'
import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'
import { createMannequin } from '../../src/mannequin'
import { MANNEQUIN_ROW } from '../helpers/mannequin-row'

it('probe', () => {
  const out: string[] = []
  for (const id of (process.env.PROBE_IDS ?? 'average_m').split(',')) {
    const body = MANNEQUIN_ROW.find((e) => e.id === id)!
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const ref = (j: string, k: number) => skeleton.reference[skeleton.index.get(j)! * 3 + k]!
    const c7 = ref('neck', 1)
    out.push(`# ${id} C7=${c7.toFixed(4)} head=${ref('head', 1).toFixed(4)} notch=${skeleton.measures.sections.torso.neckBase.frontHeight!.toFixed(4)} shoulders=${skeleton.measures.sections.torso.shoulders.height.toFixed(4)}`)
    for (const name of ['skin:thoracic', 'skin:neck']) {
      let mesh: THREE.Mesh | undefined
      mannequin.root.traverse((o) => { if (o.name === name) mesh = o as THREE.Mesh })
      const node = mesh!.parent!
      const pos = mesh!.geometry.getAttribute('position')
      const rows = new Map<string, [number, number][]>()
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v) + node.position.y
        const key = y.toFixed(5)
        if (!rows.has(key)) rows.set(key, [])
        rows.get(key)!.push([pos.getX(v) + node.position.x - ref('neck', 0), pos.getZ(v) + node.position.z - ref('neck', 2)])
      }
      for (const [key, pts] of [...rows].sort((a, b) => Number(a[0]) - Number(b[0]))) {
        const y = Number(key)
        if (y < c7 - 0.1) continue
        // ring vertices are in order round the ring: the ray from the axis (0, 0) crosses the polygon
        const along = (deg: number) => {
          const a = (deg * Math.PI) / 180
          const dx = Math.sin(a), dz = Math.cos(a)
          let far = -Infinity
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [x1, z1] = pts[j]!, [x2, z2] = pts[i]!
            const ex = x2 - x1, ez = z2 - z1
            const det = dx * -ez - dz * -ex
            if (Math.abs(det) < 1e-12) continue
            const t = (x1 * -ez - z1 * -ex) / det
            const u = (dx * z1 - dz * x1) / det
            if (t > far && u >= 0 && u <= 1) far = t
          }
          return far
        }
        out.push(`${name}\t${((y - c7) * 1000).toFixed(1)}\t${[0, 45, 90, 135, 180].map((d) => (along(d) * 1000).toFixed(1)).join('\t')}\tn=${pts.length}`)
      }
    }
    mannequin.dispose()
  }
  writeFileSync(process.env.PROBE_OUT ?? '/tmp/claude-1000/pescoco-probe.tsv', out.join('\n') + '\n')
})

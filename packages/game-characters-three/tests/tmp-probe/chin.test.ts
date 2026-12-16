import { writeFileSync } from 'node:fs'
import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'
import { createMannequin } from '../../src/mannequin'
import { MANNEQUIN_ROW } from '../helpers/mannequin-row'

it('chin', () => {
  const out: string[] = []
  const body = MANNEQUIN_ROW.find((e) => e.id === (process.env.PROBE_IDS ?? 'average_m'))!
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  mannequin.root.updateMatrixWorld(true)
  const ref = (j: string, k: number) => skeleton.reference[skeleton.index.get(j)! * 3 + k]!
  const deg = Number(process.env.PROBE_DEG ?? 0)
  const a = (deg * Math.PI) / 180
  for (const name of ['cranium', 'skin:neck']) {
    let mesh: THREE.Mesh | undefined
    mannequin.root.traverse((o) => { if (o.name === name) mesh = o as THREE.Mesh })
    const pos = mesh!.geometry.getAttribute('position')
    const v = new THREE.Vector3()
    const best = new Map<number, number>()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh!.matrixWorld)
      const x = v.x - ref('neck', 0), z = v.z - ref('neck', 2)
      const along = x * Math.sin(a) + z * Math.cos(a)
      const across = x * Math.cos(a) - z * Math.sin(a)
      if (Math.abs(across) > 0.004 || along < 0) continue
      const y = Math.round((v.y - ref('neck', 1)) * 1000)
      if (y < -20 || y > 60) continue
      best.set(y, Math.max(best.get(y) ?? 0, along * 1000))
    }
    out.push(name + ' ' + [...best].sort((p, q) => p[0] - q[0]).map(([y, r]) => `${y}:${r.toFixed(0)}`).join(' '))
  }
  mannequin.dispose()
  writeFileSync('/tmp/claude-1000/pescoco-chin.txt', out.join('\n') + '\n')
})

import { writeFileSync } from 'node:fs'
import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'
import { createMannequin } from '../../src/mannequin'
import { MANNEQUIN_ROW } from '../helpers/mannequin-row'
it('rays', () => {
  const body = MANNEQUIN_ROW.find((e) => e.id === 'average_m')!
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  const skins: THREE.Mesh[] = []
  mannequin.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && /^(skin:.*|cranium)$/.test(m.name)) { const c = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); c.matrixAutoUpdate = false; c.matrixWorld.copy(m.matrixWorld); c.name = m.name; skins.push(c) } })
  const ref = (j: string, k: number) => skeleton.reference[skeleton.index.get(j)! * 3 + k]!
  const origin = new THREE.Vector3(ref('neck', 0), ref('head', 1), ref('neck', 2))
  const a = Math.PI / 4
  const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
  const lines: string[] = []
  const ray = new THREE.Raycaster()
  for (let e = -70; e <= -30; e += 1) {
    const el = (e * Math.PI) / 180
    const dir = out.clone().multiplyScalar(Math.cos(el)).add(new THREE.Vector3(0, Math.sin(el), 0))
    ray.set(origin.clone().addScaledVector(dir, 1), dir.clone().negate())
    const hits = ray.intersectObjects(skins, false).slice(0, 3)
    lines.push(`${e}\t${hits.map((h) => `${h.object.name}@${(h.point.y * 1000).toFixed(0)},${(((h.point.x - origin.x) * out.x + (h.point.z - origin.z) * out.z) * 1000).toFixed(0)}`).join(' ')}`)
  }
  writeFileSync('/tmp/claude-1000/pescoco-rays.tsv', lines.join('\n'))
})

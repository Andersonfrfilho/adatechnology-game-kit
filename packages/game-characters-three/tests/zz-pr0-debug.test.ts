import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Ring as LoftRing } from '../src/mannequin/loft'
import { meshVolume, objectFrame } from './helpers/interpenetration'
import { ROW_BODIES } from './helpers/mannequin-volumes'

it('debug', () => {
  const body = ROW_BODIES.find((b) => b.id === (process.env.B ?? 'thin_f'))!
  const { skeleton } = body
  const mannequin = createMannequin(skeleton, { THREE })
  let pelvis!: THREE.Mesh
  mannequin.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.name === 'skin:pelvis') pelvis = o as THREE.Mesh })
  const thighRings = pelvis.userData.thighRings as readonly LoftRing[]
  const thighSide = (pelvis.userData.lowerTrunk as { thighSide: Int8Array }).thighSide
  const vol = (side: string, sign: number) => meshVolume(THREE, `thigh${side}`, pelvis, thighRings.map((ring) => ({ ...ring, cx: sign * (ring.cx ?? 0) })), objectFrame(THREE, mannequin.nodes.get(`hip${side}`)!), (v) => thighSide[v] === sign)
  const L = vol('L', 1)
  const R = vol('R', -1)
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  const seq = [...pure.DEMO_SEQUENCES, pure.jointSweeps(skeleton)].find((s) => s.id === (process.env.S ?? 'legs'))!
  const compiled = pure.compileSequence(skeleton, seq)
  pure.sampleSequence(compiled, Number(process.env.T ?? '6'), pose)
  pure.poseSkeleton(skeleton, pose, posed)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  const p = pelvis.geometry.getAttribute('position')
  const v3 = new THREE.Vector3()
  const report = (name: string, sign: number, other: typeof L) => {
    let worst = { d: 0, v: -1, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
    const rest = (pelvis.userData.lowerTrunk as unknown) as object
    void rest
    for (let v = 0; v < p.count; v++) {
      if (thighSide[v] !== sign) continue
      v3.fromBufferAttribute(p, v).applyMatrix4(pelvis.matrixWorld)
      const d = other.depthAt(v3.x, v3.y, v3.z)
      if (d > worst.d) worst = { d, v, x: p.getX(v), y: p.getY(v), z: p.getZ(v), rx: 0, ry: 0, rz: 0 }
    }
    console.log(name, (worst.d * 1000).toFixed(2), 'mm vertex', worst.v, 'pelvis-local', worst.x.toFixed(4), worst.y.toFixed(4), worst.z.toFixed(4), 'press mm', (pure.limbContactPressOf(skeleton.measures, 'thigh', 'thigh') * 1000).toFixed(2))
  }
  report('L in R', 1, R)
  report('R in L', -1, L)
  console.log('rings y', thighRings.map((r) => r.y.toFixed(3)).join(' '), 'crotchY', (pelvis.userData.lowerTrunk as { crotchY: number }).crotchY)
})

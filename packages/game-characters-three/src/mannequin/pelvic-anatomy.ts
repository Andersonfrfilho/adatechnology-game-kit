import type { skeleton as pure } from '@adatechnology/game-characters'
import type { THREE_NS, Three } from '../three'
import type { MannequinKit } from './kit'
import { smooth } from './loft'
import type { BodyLevel } from './bones'

/** Stylised additions in the pelvis frame. The pubic surface moves with the pelvis, independently of thigh swing. */
export const pelvicAnatomy = (THREE: Three, kit: MannequinKit, pelvis: THREE_NS.Object3D, m: pure.Skeleton['measures'], rest: Float32Array) => {
  if (!(m.age >= 18)) return
  const unit = m.stature / 1700
  const base = m.crotchHeight - pelvis.position.y
  const front = m.sections.torso.hips.front
  const folds: number[] = []
  const outer: THREE_NS.Mesh[] = []
  const internal: THREE_NS.Mesh[] = []
  const tissue = new THREE.Color(0xb96d68)
  const organ = (piece: THREE_NS.Mesh): void => {
    const colors = new Float32Array(piece.geometry.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tissue.toArray(colors, i)
    piece.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    piece.visible = false
    piece.userData.organ = true
    internal.push(piece)
  }
  if (m.sex === 'male') {
    outer.push(kit.ellipsoid(pelvis, [0, base + 5 * unit, front - 9 * unit], [22 * unit, 29 * unit, 23 * unit], 'body', 'pelvic:scrotum'))
    const rings = [[-31, 5, 23], [-29, 18, 23], [-24, 27, 23], [-17, 30, 23], [0, 30, 22], [20, 32, 18], [34, 35, 10], [45, 37, -3], [54, 28, -18]] as const
    outer.push(kit.skin(pelvis, rings.map(([y, width, z]) => ({
      y: base + y * unit, breadth: width * unit, depth: width * unit, cz: front + z * unit,
    })), 'body', { name: 'pelvic:penis', segments: 24 }))
    organ(kit.mesh(pelvis, outer[1]!.geometry, 'organ', [0, 0, 0], 'pelvic:penis-internal'))
    for (const side of [-1, 1]) {
      organ(kit.ellipsoid(pelvis, [side * 10 * unit, base + 4 * unit, front - 9 * unit], [10 * unit, 17 * unit, 12 * unit], 'organ', side < 0 ? 'pelvic:testisR' : 'pelvic:testisL'))
    }
  } else {
    // Shape the vulva directly on the shared pubic skin. The two low folds
    // taper into the groin, following the same vertices throughout a stride.
    for (let v = 0; v < rest.length; v += 3) {
      const x = Math.abs(rest[v]!) / unit
      const y = (rest[v + 1]! - base) / unit
      const z = rest[v + 2]! / front
      if (x >= 23 || y <= 0 || y >= 68 || z < 0.3) continue
      const length = smooth((z - 0.3) / 0.4) * smooth((68 - y) / 36) * smooth(y / 33)
      const breadth = 1 - smooth(x / 23)
      const relief = (5.5 * breadth - 3.8 * Math.exp(-((x / 5.4) ** 2))) * length
      folds.push(v + 2, unit * relief)
    }
    organ(kit.skin(pelvis, [0, 0.25, 0.5, 0.75, 1].map(t => ({
      y: base + (7 + 76 * t) * unit, breadth: (22 + 8 * t) * unit, depth: 15 * unit, cz: front * (0.58 - 0.53 * t),
    })), 'organ', { name: 'pelvic:vagina', segments: 20 }))
  }
  const deform = (positions: Float32Array, sign = 1): void => {
    for (let i = 0; i < folds.length; i += 2) {
      const z = folds[i]!
      positions[z] = positions[z]! + sign * folds[i + 1]!
    }
  }
  const show = (level: BodyLevel, enabled: boolean): void => {
    for (const piece of outer) piece.visible = enabled && level.skin > 0
    for (const piece of internal) piece.visible = enabled && level.organs
  }
  return { show, deform }
}

import type { THREE_NS, Three } from '../three'
import type { MannequinKit } from './kit'

/**
 * What is inside the mouth: the two rows of teeth on their gums and the tongue. The upper row is the skull's and stays; the lower one and the tongue are the jaw's and go down with it
 * (`userData.follow`, a share of the jaw's motion per vertex, as every piece of the mouth has).
 */
export type MouthPlace = {
  /** The line the lips meet on, the head joint's frame. */
  readonly y: number
  /** Half the mouth's breadth, cheilion to stomion. */
  readonly half: number
  /** How far ahead the skin is over the middle of the mouth. */
  readonly front: number
  /** Half the height of the mouth's cavity with the lips shut: nothing is taller. */
  readonly high: number
}

/** Mesiodistal breadths of the crowns from the midline out, central incisor to second premolar (no farther ones show between the lips), millimetres (Ash and Nelson, "Wheeler's Dental Anatomy", 8th ed.). */
const CROWNS = { upper: [8.5, 6.5, 7.5, 7, 7], lower: [5, 5.5, 7, 7, 7] } as const
/** How tall each stands beside the tallest (the canine's cusp and the lateral incisor's shorter edge; a drawing ratio). */
const TALL = { upper: [1, 0.9, 1, 0.86, 0.82], lower: [0.92, 0.94, 1, 0.9, 0.86] } as const
/** The mouth's half breadth the crowns' millimetres are for: another mouth has them in proportion. */
const HALF_OF = 0.025
/** The arch: half an ellipse this broad and this deep in the mouth's half breadths; its front this far behind the skin over it, the lower one's farther in, metres. */
const ARCH = { broad: 1.04, deep: 0.62, behind: 0.006, overjet: 0.0022 } as const
/** Of the cavity's half height: where the gum ends and the crown begins, and the edge; the upper edges show some 2 mm under the lip, before the lower ones (overbite), which stand a little over theirs. Negative: past the line of the lips. */
const HEIGHT = { gum: 0.92, neck: 0.72, edge: -0.3, lowerEdge: -0.24 } as const
/** Columns and rows of a crown's face, how far its sides turn in to the next one and how far it stands out over the gum, metres. */
const CROWN = { across: 5, down: 4, turns: 0.0013, out: 0.0006 } as const
const TONGUE = { broad: 0.62, from: 0.0085, long: 1.15, high: 0.36, at: -0.36, groove: 0.16 } as const

export const drawMouthInside = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D, { y: middle, half, front, high }: MouthPlace): void => {
  const scale = half / HALF_OF, broad = ARCH.broad * half, deep = ARCH.deep * half
  type Draft = { readonly points: number[]; readonly index: number[]; readonly follow: number[] }
  const teeth: Draft = { points: [], index: [], follow: [] }, soft: Draft = { points: [], index: [], follow: [] }
  /** A sheet of `rows` by `columns` points already pushed to `draft`, seen from ahead. */
  const sheet = (draft: Draft, start: number, rows: number, columns: number, isDown: boolean): void => {
    for (let row = 0; row + 1 < rows; row++) for (let k = 0; k + 1 < columns; k++) {
      const a = start + row * columns + k, b = a + columns
      if (isDown) draft.index.push(a, b, a + 1, a + 1, b, b + 1)
      else draft.index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  for (const name of ['upper', 'lower'] as const) {
    const up = name === 'upper' ? 1 : -1, follows = name === 'upper' ? 0 : 1
    const inset = ARCH.behind + (name === 'upper' ? 0 : ARCH.overjet), [a, b] = [broad - (inset - ARCH.behind), deep - (inset - ARCH.behind)]
    /** The point of the arch `along` metres from the midline (negative: the other side) and the way out of it, walked in short steps. */
    const onArch = (along: number): { x: number; z: number; nx: number; nz: number } => {
      let angle = 0
      const steps = 40, step = Math.abs(along) / steps
      for (let n = 0; n < steps; n++) angle += step / Math.hypot(a * Math.cos(angle), b * Math.sin(angle))
      const [sin, cos] = [Math.sin(angle) * Math.sign(along || 1), Math.cos(angle)], length = Math.hypot(sin / a, cos / b)
      return { x: a * sin, z: front - inset - b * (1 - cos), nx: sin / a / length, nz: cos / b / length }
    }
    const neck = middle + up * HEIGHT.neck * high, edge = middle + up * (name === 'upper' ? HEIGHT.edge : HEIGHT.lowerEdge) * high
    let from = 0
    CROWNS[name].forEach((millimetres, i) => {
      const width = (millimetres / 1000) * scale, to = from + width
      for (const side of [1, -1]) {
        const start = teeth.points.length / 3
        for (let row = 0; row < CROWN.down; row++) {
          const v = row / (CROWN.down - 1)
          for (let k = 0; k < CROWN.across; k++) {
            const u = (k / (CROWN.across - 1)) * 2 - 1
            // narrower at its neck, its corners rounded off, its face bulging and its sides turned in to the next one
            const at = onArch(side * (from + width / 2) + (u * width * (0.44 + 0.055 * v)))
            const off = CROWN.out + CROWN.turns * (1 - u ** 4) * (1 - 0.5 * v * v) - CROWN.turns * u ** 4
            const y = neck + (edge - neck) * v * TALL[name][i]! * (1 - 0.1 * u ** 4 * v)
            teeth.points.push(at.x + at.nx * off, y, at.z + at.nz * off)
            teeth.follow.push(follows)
          }
        }
        sheet(teeth, start, CROWN.down, CROWN.across, up > 0)
      }
      from = to
    })
    // the gum behind and over them, down between their necks
    const start = soft.points.length / 3, columns = 25
    for (const [height, off] of [[HEIGHT.gum, 0.001], [HEIGHT.neck * 0.8, 0.0012], [HEIGHT.neck * 0.55, -0.0014], [HEIGHT.neck * 0.1, -0.003]] as const) {
      for (let k = 0; k < columns; k++) {
        const at = onArch(((k / (columns - 1)) * 2 - 1) * from)
        soft.points.push(at.x + at.nx * off, middle + up * height * high, at.z + at.nz * off)
        soft.follow.push(follows)
      }
    }
    sheet(soft, start, 4, columns, up > 0)
  }
  // the tongue lies behind the lower teeth, a groove down its middle
  const ball = new THREE.SphereGeometry(1, 16, 10), at = ball.getAttribute('position'), first = soft.points.length / 3, long = TONGUE.long * half
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const hollow = y > 0 ? 1 - TONGUE.groove * 3 * Math.exp(-((x / 0.16) ** 2)) * (1 - z * z) : 1
    soft.points.push(x * TONGUE.broad * half, middle + (TONGUE.at + y * TONGUE.high * hollow) * high, front - ARCH.behind - TONGUE.from * scale - long + z * long)
    soft.follow.push(1)
  }
  for (const i of Array.from(ball.getIndex()!.array as ArrayLike<number>)) soft.index.push(first + i)
  ball.dispose()

  for (const [draft, key, name] of [[teeth, 'tooth', 'teeth'], [soft, 'gum', 'tongue']] as const) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(draft.points, 3))
    geometry.setIndex(draft.index)
    geometry.computeVertexNormals()
    kit.mesh(node, geometry, key, [0, 0, 0], name).userData.follow = Float32Array.from(draft.follow)
  }
}

import type { ChestRim, ChestTear } from './chest-tear'
import type { THREE_NS, Three } from '../three'

/** Design values, metres: how deep the chest is open between its walls, the share of it over the belly (what is there is full), how far the flesh goes back under the skin, how far its rim stays inside the skin's edge and how much of the section its skirt takes, steep enough not to lie along the skin over it (CLAUDE.md §13). */
const OPEN = { deep: 0.045, floor: 0.2, skirt: 0.035, sunk: 0.0025, tucked: 0.4, along: 34, across: 14 } as const
/** The ribs broken along the tear: their shares of the way down beside the breastbone, and what sticks out of each at the front and at the back. */
const RIBS = [[0.3, 0.02, 0.012], [0.46, 0.011, 0.024], [0.62, 0.026, 0.015], [0.78, 0.014, 0.02], [0.93, 0.02, 0.01]] as const
const RIB = { high: 0.0075, thick: 0.0048, root: 0.022, sides: 8 } as const

/**
 * The open chest where a whole side of it came off, in the body's rest pose, its vertices moved by the bones of the skin they meet: the wall of muscle in its rim, the hollow between, the lung in it and the ribs broken off along the
 * tear. `rim`: where the skin ends. `isPart`: on what came off, which is open towards the body; else on the body.
 */
export function chestFleshGeometry(THREE: Three, { path }: ChestTear, rim: ChestRim, skin: THREE_NS.BufferGeometry, side: 'L' | 'R', isPart: boolean): THREE_NS.InstancedBufferGeometry {
  const stepAt = (s: number): { readonly n: number; readonly share: number } => {
    const last = rim.back.length - 1
    const at = Math.min(1, Math.max(0, (s - rim.from) / (rim.to - rim.from))) * last
    const n = Math.min(last - 1, Math.floor(at))
    return { n, share: at - n }
  }
  /** The skin's back and front at `s` of the way of the tear. */
  const depths = (s: number): readonly [back: number, front: number] => {
    const { n, share } = stepAt(s)
    const between = (values: readonly number[]): number => values[n]! + (values[n + 1]! - values[n]!) * share
    return [between(rim.back), between(rim.front)]
  }
  const [boneOf, weightOf] = [skin.getAttribute('gSkinIndex').array, skin.getAttribute('gSkinWeight').array]
  const skinIndex: number[] = [], skinWeight: number[] = []
  /** The bones of what is `t` of the way across (-1 the back, 1 the front) at `s` of the tear: those of the skin around it, by how near it is. */
  const bind = (s: number, t: number): void => {
    const { n, share } = stepAt(s)
    const ahead = Math.min(1, Math.max(0, (t + 1) / 2))
    const sum = new Map<number, number>()
    for (const [vertices, across] of [[rim.backVertex, 1 - ahead], [rim.frontVertex, ahead]] as const) for (const [step, by] of [[n, 1 - share], [n + 1, share]] as const) for (let k = 0; k < 4; k++) {
      const at = vertices[step]! * 4 + k
      sum.set(boneOf[at]!, (sum.get(boneOf[at]!) ?? 0) + weightOf[at]! * across * by)
    }
    const most = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = most.reduce((all, [, weight]) => all + weight, 0)
    for (let k = 0; k < 4; k++) {
      skinIndex.push(most[k]?.[0] ?? 0)
      skinWeight.push((most[k]?.[1] ?? 0) / total)
    }
  }
  const mirror = side === 'L' ? 1 : -1
  /** Into the flesh that keeps this face. */
  const inwards = isPart ? 1 : -1
  const position: number[] = [], color: number[] = [], index: number[] = []
  const meat = [0x682423, 0x511f20, 0x79312d, 0x3d1518].map((hex) => new THREE.Color(hex))
  const [dark, bone, marrow, lung, tint] = [new THREE.Color(0x2e0a0b), new THREE.Color(0xb59a7b), new THREE.Color(0x4a1c18), new THREE.Color(0x7a3f45), new THREE.Color()]
  const push = (x: number, y: number, z: number, of: THREE_NS.Color, s: number, t: number): void => {
    bind(s, t)
    position.push(x * mirror, y, z)
    color.push(of.r, of.g, of.b)
  }
  const face = (a: number, b: number, c: number): void => void (mirror * inwards < 0 ? index.push(a, b, c) : index.push(a, c, b))
  const lengths = [0, 1].map((n) => Math.hypot(path[n + 1]![0] - path[n]![0], path[n + 1]![1] - path[n]![1])) as [number, number]
  const total = lengths[0] + lengths[1]
  const normals = [0, 1].map((n) => [-(path[n + 1]![1] - path[n]![1]) / lengths[n]!, (path[n + 1]![0] - path[n]![0]) / lengths[n]!] as const)
  /** A place on the tear, `s` of its way from the neck to the flank, and which way the side that comes off is from there. */
  const on = (s: number) => {
    const n = s * total < lengths[0] ? 0 : 1
    const t = n === 0 ? (s * total) / lengths[0] : (s * total - lengths[0]) / lengths[1]
    // the corner is rounded
    const turn = Math.min(1, Math.max(0, (s * total - lengths[0]) / 0.06 + 0.5))
    const nx = normals[0]![0] * (1 - turn) + normals[1]![0] * turn, ny = normals[0]![1] * (1 - turn) + normals[1]![1] * turn
    const length = Math.hypot(nx, ny)
    return { x: path[n]![0] + (path[n + 1]![0] - path[n]![0]) * t, y: path[n]![1] + (path[n + 1]![1] - path[n]![1]) * t, nx: nx / length, ny: ny / length }
  }
  const { along, across } = OPEN
  const row = across + 3
  for (let r = 0; r <= along; r++) {
    const s = rim.from + (rim.to - rim.from) * (r / along)
    const { x, y, nx, ny } = on(s)
    const [back, front] = depths(s)
    const [middle, half] = [(back + front) / 2, (front - back) / 2 - OPEN.sunk]
    const wide = Math.min(1, half / 0.06)
    /** Past the corner: over the belly. */
    const over = Math.min(1, Math.max(0, (s * total - lengths[0]) / 0.04 + 0.6))
    for (let k = -1; k <= across + 1; k++) {
      const isSkirt = k < 0 || k > across
      const t = isSkirt ? Math.sign(k) || -1 : (k / across) * 2 - 1
      const hollow = Math.max(0, 1 - (t / 0.8) ** 2) * wide * Math.min(1, s * 6) * (1 - (1 - OPEN.floor) * over)
      const lump = (0.004 * Math.sin(t * 9 + s * 31) + 0.003 * Math.sin(t * 17 - s * 47) + 0.002 * Math.sin(s * 90 + t * 5)) * wide
      const depth = inwards * (isSkirt ? OPEN.skirt : OPEN.deep * hollow) + lump
      tint.copy(meat[Math.abs(Math.floor(s * 19 + t * 2.4)) % 4]!).multiplyScalar(isSkirt ? 0.5 : 1).lerp(dark, isSkirt ? 0 : 0.7 * Math.min(1, hollow * 1.3))
      push(x + nx * depth, y + ny * depth, middle + t * half * (isSkirt ? OPEN.tucked : 1), tint, s, t)
    }
  }
  for (let r = 0; r < along; r++) for (let k = 0; k < row - 1; k++) {
    const a = r * row + k
    face(a, a + 1, a + row)
    face(a + 1, a + row + 1, a + row)
  }
  // the lung, slack at the bottom of the hollow
  const lobe = on(0.42)
  const [lobeBack, lobeFront] = depths(0.42)
  const first = position.length / 3, rows = 10, around = 14
  for (let r = 0; r <= rows; r++) for (let k = 0; k <= around; k++) {
    const a = (r / rows) * Math.PI, b = ((k % around) / around) * Math.PI * 2
    const [px, py, pz] = [Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)]
    const n = Math.sin(px * 7 + py * 6) * Math.sin(pz * 8 - py * 5)
    push(lobe.x + inwards * OPEN.deep * 0.8 + px * 0.026 * (1 + 0.12 * n), lobe.y - 0.012 + py * 0.07 * (1 + 0.08 * n), (lobeBack + lobeFront) / 2 + pz * (lobeFront - lobeBack) * 0.24 * (1 + 0.1 * n), tint.copy(lung).multiplyScalar(0.55 + 0.2 * n), 0.42, 0)
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < around; k++) {
    const a = first + r * (around + 1) + k, b = a + around + 1
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  RIBS.forEach(([share, atFront, atBack], n) => {
    for (const isFront of [true, false]) {
      const s = (share * lengths[0]) / total
      const { x, y } = on(s)
      const [back, front] = depths(s)
      // a rib slopes down to the front, and what breaks off one end is short on the other
      const at = [x, y + (isFront ? -0.008 : 0.012), isFront ? front * 0.84 : back * 0.8] as const
      const out = isPart ? 0.03 - (isFront ? atFront : atBack) : isFront ? atFront : atBack
      const start = position.length / 3
      for (const [ring, [reach, size]] of ([[-RIB.root, 1], [out, 1], [out - 0.002, 0.55], [out - 0.009, 0.5]] as const).entries()) for (let k = 0; k < RIB.sides; k++) {
        const angle = (k / RIB.sides) * Math.PI * 2
        const splinter = ring === 1 ? 0.005 * Math.sin(angle * 2 + n) + 0.003 * Math.sin(angle * 3 + n * 2) : 0
        push(at[0] - inwards * (reach + splinter), at[1] + Math.sin(angle) * RIB.high * size - 0.15 * reach, at[2] + Math.cos(angle) * RIB.thick * size, ring > 1 ? marrow : bone, s, isFront ? 0.84 : -0.8)
      }
      for (let ring = 0; ring < 3; ring++) for (let k = 0; k < RIB.sides; k++) {
        const a = start + ring * RIB.sides + k, b = start + ring * RIB.sides + ((k + 1) % RIB.sides)
        index.push(a, b, a + RIB.sides, b, b + RIB.sides, a + RIB.sides)
      }
    }
  })
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setAttribute('gSkinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
  geometry.setAttribute('gSkinWeight', new THREE.Float32BufferAttribute(skinWeight, 4))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

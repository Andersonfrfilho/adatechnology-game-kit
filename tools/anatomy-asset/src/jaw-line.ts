/**
 * Measures the jaw line of the BodyParts3D body (CC BY 4.0, "BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International"): the
 * mandible's lower border from the menton round to the gonion (the jaw's angle, under the ear), as the neck meets it. The record it prints last is what `anthropometry.json`
 * (game-characters, `body.jawLine`, source BP3D) keeps.
 *
 * Run (Node 22, outside the repository's packages; the meshes are untrusted data, read by `obj.ts`), on the IS-A set:
 *   node tools/anatomy-asset/src/jaw-line.ts --source ~/bodyparts3d-isa/isa_BP3D_4.0_obj_99
 *
 * Seen from the skull-base joint's vertical (the occipital condyles' centre, as neck-sections.ts finds it), the mandible is cut into wedges of `WEDGE` degrees from straight
 * ahead round to the side, the left and right sides averaged; in each wedge the border is its lowest point, so behind the gonion (where the ramus rises) a wedge keeps the angle's
 * own low point. Each point is kept over the mandible's landmarks, so a body places it on its own: across over the gonion's half breadth (the bigonial breadth, which the kit
 * measures on the skin), up from the menton over the menton-to-condyle height, and back from the menton over the menton-to-condyle depth. The condyle is the mandible's highest
 * point up and back (the head of the condylar process, behind the coronoid); the gonion its farthest point out, down and back.
 */
import { join } from 'node:path'
import type { V3 } from './math.ts'
import { centroid, extreme, normalize, pointsOf } from './math.ts'
import type { ObjMesh } from './obj.ts'
import { readObj } from './obj.ts'

const FILES = { mandible: 'FJ3289', occipital: 'FJ3309' } as const
/** The wedges' width, degrees, from straight ahead to the side. */
const WEDGE = 5
const sourceArg = (): string => {
  const at = process.argv.indexOf('--source')
  const value = at >= 0 ? process.argv[at + 1] : undefined
  if (!value) throw new Error('usage: jaw-line.ts --source <folder of the BodyParts3D IS-A OBJ files>')
  return value
}
const source = sourceArg()
const read = (id: string): ObjMesh => readObj(join(source, `${id}.obj`), id)

const mandible = pointsOf(read(FILES.mandible).positions)
const occipital = pointsOf(read(FILES.occipital).positions)
const occipitalLow = Math.min(...occipital.map((p) => p[1]))
const headJoint = centroid(occipital.filter((p) => Math.abs(p[0]) < 0.03 && p[1] < occipitalLow + 0.006))
const menton = extreme(
  mandible.filter((p) => Math.abs(p[0]) < 0.01),
  [0, -1, 0],
)
/** Each side's landmark, the left and right averaged (x out to either side). */
const sided = (direction: V3): V3 => {
  const left = extreme(
    mandible.filter((p) => p[0] > 0),
    normalize(direction),
  )
  const right = extreme(
    mandible.filter((p) => p[0] < 0),
    normalize([-direction[0], direction[1], direction[2]]),
  )
  return [(left[0] - right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2]
}
const condyle = sided([0, 1, -0.5])
const gonion = sided([1, -1, -1])

const r4 = (v: number): number => Number(v.toFixed(4))
const angleOf = (p: V3): number => (Math.atan2(Math.abs(p[0] - headJoint[0]), p[2] - headJoint[2]) * 180) / Math.PI
/** Each wedge's lowest point of either side, the two sides averaged (x out to either side). */
const wedges: { deg: number; point: V3 }[] = []
for (let deg = 0; deg < 180; deg += WEDGE) {
  const low = (side: number): V3 | undefined => {
    const inWedge = mandible.filter((p) => Math.sign(p[0] - headJoint[0]) === side && angleOf(p) >= deg && angleOf(p) < deg + WEDGE)
    return inWedge.length ? extreme(inWedge, [0, -1, 0]) : undefined
  }
  const [l, r] = [low(1), low(-1)]
  if (!l || !r) continue
  wedges.push({ deg, point: [(Math.abs(l[0]) + Math.abs(r[0])) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2] })
}
const up = condyle[1] - menton[1]
const ahead = menton[2] - condyle[2]
console.log(
  JSON.stringify({
    mm: { bigonial: r4(2 * gonion[0]), gonionOverMenton: r4(gonion[1] - menton[1]), condyleOverMenton: r4(up), mentonAheadOfCondyle: r4(ahead), gonionAheadOfCondyle: r4(gonion[2] - condyle[2]) },
  }),
)
for (const { deg, point } of wedges) console.log(`${deg}\t${(point[0] * 1000).toFixed(1)}\t${((point[1] - menton[1]) * 1000).toFixed(1)}\t${((point[2] - condyle[2]) * 1000).toFixed(1)}`)
// the record: across over the gonion's half breadth, up over the menton-to-condyle height, back from the menton over the menton-to-condyle depth
console.log(
  JSON.stringify({
    gonion: [1, r4((gonion[1] - menton[1]) / up), r4((menton[2] - gonion[2]) / ahead)],
    border: wedges.map(({ point }) => [r4(point[0] / gonion[0]), r4((point[1] - menton[1]) / up), r4((menton[2] - point[2]) / ahead)]),
  }),
)

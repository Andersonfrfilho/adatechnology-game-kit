/** Pack selected BodyParts3D organs in the same joint frames as the skeleton. See README.md. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { readHra } from './hra.ts'
import { fitSimilarity, surfaceCentroid } from './align.ts'
import { measureLandmarks } from './landmarks.ts'
import { readObj } from './obj.ts'
import type { ObjMesh } from './obj.ts'
import type { V3 } from './math.ts'
import { packAsset, SOURCE } from './pack.ts'
import { ALIGN_BONES, BONES, SKIN } from './parts.ts'
import type { GroupId, Part } from './parts.ts'

const [partOf, v3, elementParts, isa, hra] = process.argv.slice(2)
if (!partOf || !v3 || !elementParts) throw new Error('usage: organs.ts <4.0 PART-OF folder> <3.0 OBJ folder> <4.0 PART-OF element parts list> [4.0 IS-A folder]')
const path = (root: string, file: string) => join(root, `${file}.obj`)
const bones = new Map(BONES.map((part) => [part.id, readObj(path(partOf, part.file), part.file)]))
const landmarks = measureLandmarks(BONES, bones, readObj(path(partOf, SKIN.file), SKIN.file))
const alignment = fitSimilarity(
  ALIGN_BONES.trunk.map(([file, name]) => surfaceCentroid(readObj(path(v3, file), file, { name }))),
  ALIGN_BONES.trunk.map(([, , id]) => surfaceCentroid(bones.get(id)!)),
)
if (alignment.rms > 0.006) throw new Error('organ alignment exceeds 6 mm RMS')

const parts: Part[] = []
const pieces = new Map<string, ReturnType<typeof readObj>>()
const add = (family: string, file: string, group: GroupId, v3Name?: string, source = partOf) => {
  const id = `${family}:${file}`
  const mesh = v3Name ? readObj(path(v3, file), file, { name: v3Name }) : readObj(path(source, file), file)
  if (v3Name) {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      mesh.positions.set(alignment.apply([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), i)
    }
  }
  parts.push({ id, file, name: mesh.name, group, layer: 'organ', sided: false })
  pieces.set(id, mesh)
}

add('heart', 'FMA7274', 'thorax', 'wall of heart')
for (const [file, name] of [
  ['FMA7333', 'upper lobe of right lung'], ['FMA7383', 'middle lobe of lung'],
  ['FMA7337', 'lower lobe of right lung'], ['FMA7370', 'upper lobe of left lung'],
  ['FMA7371', 'lower lobe of left lung'],
] as const) add('lung', file, 'thorax', name)
add('liver', 'FMA7197', 'lumbar', 'liver')
add('spleen', 'FMA7196', 'lumbar', 'spleen')
for (const [family, file, group] of [
  ['trachea', 'FJ2541', 'thorax'], ['esophagus', 'FJ2563', 'thorax'], ['stomach', 'FJ2564', 'lumbar'], ['pancreas', 'FJ1895', 'lumbar'],
  ['gallbladder', 'FJ2817', 'lumbar'], ['kidney', 'FJ3145', 'lumbar'], ['kidney', 'FJ3147', 'lumbar'],
  ['bladder', 'FJ3149', 'pelvis'], ['prostate', 'FJ3139', 'pelvis'],
  ['diaphragm', 'FJ3131', 'thorax'],
  ['aorta', 'FJ3413', 'thorax'], ['aorta', 'FJ3411', 'thorax'],
  ['aorta', 'FJ1931', 'thorax'], ['aorta', 'FJ1932', 'lumbar'],
  ['vena cava', 'FJ3645', 'thorax'], ['vena cava', 'FJ3441', 'lumbar'], ['vena cava', 'FJ3659', 'lumbar'],
  ['pulmonary artery', 'FJ2966', 'thorax'], ['pulmonary artery', 'FJ2924', 'thorax'], ['pulmonary artery', 'FJ3019', 'thorax'],
  ['pulmonary vein', 'FJ2933', 'thorax'], ['pulmonary vein', 'FJ2955', 'thorax'],
  ['pulmonary vein', 'FJ3020', 'thorax'], ['pulmonary vein', 'FJ3040', 'thorax'],
] as const) add(family, file, group)

if (isa) {
  for (const file of ['FJ3137', 'FJ3143']) add('seminal vesicle', file, 'pelvis', undefined, isa)
  for (const file of ['FJ3138', 'FJ3142']) add('testis', file, 'pelvis', undefined, isa)
  for (const file of ['FJ3132', 'FJ3133', 'FJ3134']) add('penis', file, 'pelvis', undefined, isa)
}

const groups = new Map([
  ['brain', { joint: 'skull', include: /gyrus|cerebellum|medulla oblongata|midbrain|^pons$/i }],
  ['small intestine', { joint: 'lumbar', include: /duodenum|ileum|jejunum/i }],
  ['large intestine', { joint: 'lumbar', include: /colon|rectum/i }],
] as const)
for (const line of readFileSync(elementParts, 'utf8').split('\n')) {
  const [, name, file] = line.trim().split('\t')
  const group = groups.get(name?.toLowerCase() as 'brain' | 'small intestine' | 'large intestine')
  if (!group || !file) continue
  const mesh = readObj(path(partOf, file), file)
  if (group.include.test(mesh.name) && file !== 'FJ1830') add(name!.toLowerCase(), file, group.joint)
}

if (hra) {
  const organ = (family: string, mesh: ObjMesh, group: GroupId, place: (point: V3) => V3) => {
    const id = `${family}:${mesh.fileId}`
    for (let i = 0; i < mesh.positions.length; i += 3) {
      mesh.positions.set(place([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), i)
    }
    parts.push({ id, file: mesh.fileId, name: mesh.name, group, layer: 'organ', sided: false })
    pieces.set(id, mesh)
  }

  const male = readHra(join(hra, 'male.glb'))
  const cord = readHra(join(hra, 'spinal-cord.glb'))
  const vertebrae = [
    ['cervical_vertebra_1', 'atlas'], ['cervical_vertebra_4', 'c4'], ['cervical_vertebra_7', 'c7'],
    ['thoracic_vertebra_3', 't3'], ['thoracic_vertebra_6', 't6'], ['thoracic_vertebra_9', 't9'],
    ['thoracic_vertebra_12', 't12'], ['lumbar_vertebra_1', 'l1'],
  ] as const
  const spinalSource = vertebrae.map(([name]) => surfaceCentroid(male.mesh(`VH_M_${name}`)))
  const spinalTarget = vertebrae.map(([, id]) => surfaceCentroid(bones.get(id)!))
  const fitSpine = fitSimilarity(spinalSource, spinalTarget)
  if (fitSpine.rms > 0.035) throw new Error('HRA spinal alignment exceeds 35 mm RMS')
  // Follow the curve of the kit's reference vertebrae instead of preserving the donor's curvature.
  const anchors = spinalSource.map((p, i) => ({ source: p, fitted: fitSpine.apply(p), target: spinalTarget[i]! })).sort((a, b) => a.source[1] - b.source[1])
  const placeCord = (point: V3): V3 => {
    const upper = anchors.findIndex((anchor) => anchor.source[1] >= point[1])
    const a = anchors[Math.max(0, upper === -1 ? anchors.length - 1 : upper - 1)]!
    const b = anchors[upper === -1 ? anchors.length - 1 : upper]!
    const t = a === b ? 0 : (point[1] - a.source[1]) / (b.source[1] - a.source[1])
    const placed = fitSpine.apply(point)
    return [0, 1, 2].map((axis) => placed[axis]! + (a.target[axis]! - a.fitted[axis]!) * (1 - t) + (b.target[axis]! - b.fitted[axis]!) * t) as [number, number, number]
  }
  for (const name of cord.names) {
    const mesh = cord.mesh(name)
    const local = placeCord(surfaceCentroid(mesh))
    const group = local[1] > landmarks.frames.neck.origin[1] ? 'neck' : local[1] > landmarks.frames.thorax.origin[1] ? 'thorax' : 'lumbar'
    organ('spinal cord', mesh, group, placeCord)
  }

  const female = readHra(join(hra, 'female.glb'))
  const hipOf = (side: 'L' | 'R'): V3 => {
    const centres = ['ilium', 'ischium', 'pubis'].map((bone) => surfaceCentroid(female.mesh(`VH_F_${bone}_compact_bone_${side}`)))
    // The ilium forms most of the combined hip surface.
    return [0, 1, 2].map((axis) => (2 * centres[0]![axis]! + centres[1]![axis]! + centres[2]![axis]!) / 4) as [number, number, number]
  }
  const hip = surfaceCentroid(bones.get('hip_bone')!)
  const sacrum = surfaceCentroid(bones.get('sacrum')!)
  const fitPelvis = fitSimilarity(
    [hipOf('L'), hipOf('R'), surfaceCentroid(female.mesh('VH_F_sacrum'))],
    [hip, [-hip[0], hip[1], hip[2]], sacrum],
  )
  if (fitPelvis.rms > 0.025) throw new Error('HRA pelvic alignment exceeds 25 mm RMS')
  for (const name of female.names) {
    const family = name === 'VH_F_vagina' ? 'vagina'
      : /^VH_F_(?:left|right)_ovary$/.test(name) ? 'ovary'
      : /^VH_F_(?:ampulla_of_uterine_tube|isthmus_of_fallopian_tube)_[LR]$/.test(name) ? 'uterine tube'
        : /^VH_F_(?:body_of_uterus|fundus_of_uterus|posterior_wall_of_uterus|anterior_wall_of_uterus|cervix)$/.test(name) ? 'uterus' : undefined
    if (family) organ(family, female.mesh(name), 'pelvis', fitPelvis.apply)
  }
  console.log(`HRA registration RMS: spinal ${(fitSpine.rms * 1000).toFixed(1)} mm, pelvic ${(fitPelvis.rms * 1000).toFixed(1)} mm`)
}

const out = fileURLToPath(new URL('../../../packages/game-characters-three/src/mannequin/anatomy/organs.generated.ts', import.meta.url))
const { report } = await packAsset({
  parts, pieces, landmarks, out,
  source: { ...SOURCE, release: 'BodyParts3D 4.0 and 3.0, plus HRA Visible Human v1.2 for spinal cord and female pelvic organs', tree: 'PART-OF, IS-A and 3.0, polygon reduction rate 99 %' },
})
console.log(`${report.pieces} organ meshes, ${report.drawnTriangles} triangles`)

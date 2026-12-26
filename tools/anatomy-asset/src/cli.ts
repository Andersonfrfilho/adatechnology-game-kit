/**
 * Builds the anatomy asset of game-characters-three from the BodyParts3D meshes.
 * Run: node tools/anatomy-asset/src/cli.ts --source <folder of partof_BP3D_4.0_obj_99> --isa <folder of isa_BP3D_4.0_obj_99> --bp3 <folder of BodyParts3D_3.0_obj_99>
 *   --bp3-list <the 3.0 parts_list_e.txt> [--report <file>]
 * The folder is outside the repository (the meshes are downloaded by hand, see README.md); its files are read as data only (obj.ts).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { fitSimilarity, surfaceCentroid } from './align.ts'
import { placeHra } from './hra.ts'
import { measureLandmarks } from './landmarks.ts'
import { readObj } from './obj.ts'
import type { ObjMesh } from './obj.ts'
import { volumeOf } from './math.ts'
import { packAsset } from './pack.ts'
import { ALIGN_BONES, ALIGN_ORGAN_BONES, ALIGN_REGION_OF, BONES, DRAWN_ORGANS, MUSCLES, SKIN, UNWEIGHED } from './parts.ts'
import type { OrganId } from './parts.ts'

const argument = (name: string): string | undefined => {
  const at = process.argv.indexOf(name)
  return at >= 0 ? process.argv[at + 1] : undefined
}

const main = async (): Promise<void> => {
  const source = argument('--source')
  const isa = argument('--isa')
  const bp3 = argument('--bp3')
  const bp3List = argument('--bp3-list')
  const hraFolder = argument('--hra')
  if (!source || !isa || !bp3 || !bp3List || !hraFolder) {
    throw new Error('usage: node tools/anatomy-asset/src/cli.ts --source <partof_BP3D_4.0_obj_99> --isa <isa_BP3D_4.0_obj_99> --bp3 <BodyParts3D_3.0_obj_99> --bp3-list <parts_list_e.txt> --hra <HRA folder> [--report <file>]')
  }
  const repo = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const readIn = (folder: string, file: string, name: string): ObjMesh => {
    const mesh = readObj(join(folder, `${file}.obj`), file)
    if (mesh.name.toLowerCase() !== name.toLowerCase()) throw new Error(`${file}: the file names itself "${mesh.name}", the selection "${name}"`)
    return mesh
  }
  // the 3.0 parts list, read as data: one "FMA id <tab> English name" per line
  const listed = new Map(
    readFileSync(bp3List, 'utf8')
      .split('\n')
      .map((line) => line.trim().split('\t'))
      .filter((cells): cells is [string, string] => cells.length >= 2 && /^FMA\d+$/.test(cells[0]!))
      .map(([id, name]) => [id, name.trim()]),
  )
  const readBp3 = (file: string, name: string): ObjMesh => {
    if (listed.get(file)?.toLowerCase() !== name.toLowerCase()) throw new Error(`${file}: the 3.0 parts list names it "${listed.get(file)}", the selection "${name}"`)
    return readObj(join(bp3, `${file}.obj`), file, { name })
  }
  const pieces = new Map(BONES.map((part) => [part.id, readIn(source, part.file, part.name)]))
  const skin = readIn(source, SKIN.file, SKIN.name)
  const landmarks = measureLandmarks(BONES, pieces, skin)
  // 3.0 into 4.0, one similarity per region, from the bones both releases have
  const alignments = Object.fromEntries(
    (Object.keys(ALIGN_BONES) as (keyof typeof ALIGN_BONES)[]).map((region) => {
      const pairs = ALIGN_BONES[region]
      const fit = fitSimilarity(
        pairs.map(([file, name]) => surfaceCentroid(readBp3(file, name))),
        pairs.map(([, , part]) => surfaceCentroid(pieces.get(part)!)),
      )
      if (fit.rms > 0.006) throw new Error(`3.0 into 4.0 (${region}): the bones still lie ${(fit.rms * 1000).toFixed(1)} mm apart after the fit`)
      return [region, fit]
    }),
  )
  for (const part of MUSCLES) {
    if (part.source === 'isa') {
      pieces.set(part.id, readIn(isa, part.file, part.name))
      continue
    }
    const mesh = readBp3(part.file, part.name)
    const fit = alignments[ALIGN_REGION_OF(part.chain)]!
    const positions = new Float64Array(mesh.positions.length)
    for (let i = 0; i < positions.length; i += 3) positions.set(fit.apply([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), i)
    pieces.set(part.id, { ...mesh, positions })
  }
  // the organs: 3.0's by the axial bones alone (the ribs, the sternum, the spine, the pelvis), each organ's files merged into one piece
  const organFit = fitSimilarity(
    ALIGN_ORGAN_BONES.map(([file, name]) => surfaceCentroid(readBp3(file, name))),
    ALIGN_ORGAN_BONES.map(([, , part]) => surfaceCentroid(pieces.get(part)!)),
  )
  if (organFit.rms > 0.006) throw new Error(`3.0 into 4.0 (organs): the bones still lie ${(organFit.rms * 1000).toFixed(1)} mm apart after the fit`)
  const folders = { partof: source, isa } as const
  // the HRA's organs (what the BodyParts3D man has not), put on the man by his own pelvis and spine
  const hra = placeHra(hraFolder, (id) => pieces.get(id)!)
  /** The volume of what ICRP 89 weighs of each organ on the BodyParts3D man (cubic metres): the drawn files, or the files of `measure` where only the surface is drawn. */
  const organVolumes: Partial<Record<OrganId, number>> = {}
  for (const part of DRAWN_ORGANS) {
    const meshes = part.source === 'hra' ? hra.meshes(part.hra!, part.files) : part.files.map(([file, name]) => {
      if (part.source === 'partof' || part.source === 'isa') return readIn(folders[part.source], file, name)
      const mesh = readBp3(file, name)
      const positions = new Float64Array(mesh.positions.length)
      for (let i = 0; i < positions.length; i += 3) positions.set(organFit.apply([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), i)
      return { ...mesh, positions }
    })
    const positions = new Float64Array(meshes.reduce((n, m) => n + m.positions.length, 0))
    const indices = new Uint32Array(meshes.reduce((n, m) => n + m.indices.length, 0))
    let at = 0
    let tri = 0
    for (const mesh of meshes) {
      positions.set(mesh.positions, at)
      for (let k = 0; k < mesh.indices.length; k++) indices[tri + k] = mesh.indices[k]! + at / 3
      at += mesh.positions.length
      tri += mesh.indices.length
    }
    pieces.set(part.id, { fileId: part.file, name: part.name, conceptId: part.concept, positions, indices })
    if (UNWEIGHED.has(part.organ)) continue
    const measured = part.measure ? part.measure.map((file) => readObj(join(source, `${file}.obj`), file)) : meshes
    organVolumes[part.organ] = (organVolumes[part.organ] ?? 0) + measured.reduce((sum, mesh) => sum + volumeOf(mesh.positions, mesh.indices), 0)
  }
  const parts = [...BONES, ...MUSCLES, ...DRAWN_ORGANS]
  const { report } = await packAsset({ parts, pieces, landmarks, organVolumes, out: join(repo, 'packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts') })
  const alignReport = Object.fromEntries(
    [...Object.entries(alignments), ['organs', organFit] as const].map(([region, fit]) => [region, { scale: fit.scale, rmsMm: fit.rms * 1000, translation: fit.translation }]),
  )
  const reportPath = argument('--report')
  if (reportPath) writeFileSync(reportPath, JSON.stringify({ points: landmarks.points, condyle: landmarks.condyle, pronation: landmarks.pronation, align: alignReport, frames: landmarks.frames, ...report }, null, 1))
  console.log(`HRA onto BodyParts3D: spine ${hra.rmsMm.spine.toFixed(1)} mm, pelvis ${hra.rmsMm.pelvis.toFixed(1)} mm`)
  console.log(`3.0 into 4.0: ${Object.entries(alignReport).map(([r, a]) => `${r} ${a.rmsMm.toFixed(1)} mm (scale ${a.scale.toFixed(3)})`).join(', ')}`)
  console.log(`muscle faces parted from a flush neighbour: ${report.flushMusclePairsParted}, organ faces: ${report.flushOrganPairsParted}`)
  console.log(`organs (cm3 on the BodyParts3D man): ${Object.entries(organVolumes).map(([o, v]) => `${o} ${(v * 1e6).toFixed(0)}`).join(', ')}`)
  console.log(`anatomy asset: ${report.pieces} pieces, ${report.triangles} triangles (${report.drawnTriangles} drawn with the mirrored side), ${report.bytes} bytes`)
}

await main()

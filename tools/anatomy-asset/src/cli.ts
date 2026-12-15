/**
 * Builds the anatomy asset of game-characters-three from the BodyParts3D meshes.
 * Run: node tools/anatomy-asset/src/cli.ts --source <folder of partof_BP3D_4.0_obj_99> [--report <file>]
 * The folder is outside the repository (the meshes are downloaded by hand, see README.md); its files are read as data only (obj.ts).
 */
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { measureLandmarks } from './landmarks.ts'
import { readObj } from './obj.ts'
import type { ObjMesh } from './obj.ts'
import { packAsset } from './pack.ts'
import { BONES, SKIN } from './parts.ts'

const argument = (name: string): string | undefined => {
  const at = process.argv.indexOf(name)
  return at >= 0 ? process.argv[at + 1] : undefined
}

const main = async (): Promise<void> => {
  const source = argument('--source')
  if (!source) throw new Error('usage: node tools/anatomy-asset/src/cli.ts --source <folder of partof_BP3D_4.0_obj_99> [--report <file>]')
  const repo = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const read = (file: string, name: string): ObjMesh => {
    const mesh = readObj(join(source, `${file}.obj`), file)
    if (mesh.name.toLowerCase() !== name.toLowerCase()) throw new Error(`${file}: the file names itself "${mesh.name}", the selection "${name}"`)
    return mesh
  }
  const pieces = new Map(BONES.map((part) => [part.id, read(part.file, part.name)]))
  const skin = read(SKIN.file, SKIN.name)
  const landmarks = measureLandmarks(BONES, pieces, skin)
  const { report } = await packAsset({ parts: BONES, pieces, landmarks, out: join(repo, 'packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts') })
  const reportPath = argument('--report')
  if (reportPath) writeFileSync(reportPath, JSON.stringify({ points: landmarks.points, frames: landmarks.frames, ...report }, null, 1))
  console.log(`anatomy asset: ${report.pieces} pieces, ${report.triangles} triangles (${report.drawnTriangles} drawn with the mirrored side), ${report.bytes} bytes`)
}

await main()

import type { THREE_NS } from '../../three'

/**
 * The skin of the mannequin as it stands at rest, in the root's frame: one closed surface per skin piece (the limbs' and the trunk's skin, the joints' pieces, the head's). The muscle
 * level settles its layer under it once per body (`settleUnderSkin`); it is read before the first pose, when every joint's node stands at its reference centre.
 */
export type RestSkin = { readonly names: readonly string[]; /** The joint whose node each piece hangs from (its parent's name; the head's pieces: `head`). */ readonly owners: readonly string[]; readonly positions: readonly Float32Array[]; readonly indices: readonly Uint32Array[] }

const isSkin = (mesh: THREE_NS.Mesh): boolean => !mesh.userData.anatomy && (/^(skin|joint):/.test(mesh.name) || /^(cranium|jaw)$/.test(mesh.name))

export const restSkinOf = (root: THREE_NS.Object3D): RestSkin => {
  root.updateMatrixWorld(true)
  const names: string[] = []
  const owners: string[] = []
  const positions: Float32Array[] = []
  const indices: Uint32Array[] = []
  const headPositions: Float32Array[] = []
  const headIndices: Uint32Array[] = []
  root.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh || !isSkin(mesh)) return
    const source = mesh.geometry.getAttribute('position')
    const m = mesh.matrixWorld.elements
    const out = new Float32Array(source.count * 3)
    for (let v = 0; v < source.count; v++) {
      const x = source.getX(v)
      const y = source.getY(v)
      const z = source.getZ(v)
      out[v * 3] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!
      out[v * 3 + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!
      out[v * 3 + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!
    }
    const index = mesh.geometry.index
    const tris = index ? Uint32Array.from(index.array as ArrayLike<number>) : Uint32Array.from({ length: source.count }, (_, k) => k)
    if (/^(cranium|jaw)$/.test(mesh.name)) {
      // the cranium and the jaw are one surface cut at the jaw line (open apart): they close each other
      const base = headPositions.reduce((n, part) => n + part.length / 3, 0)
      headPositions.push(out)
      headIndices.push(tris.map((k) => k + base))
      return
    }
    names.push(mesh.name)
    owners.push(mesh.parent?.name ?? '')
    positions.push(out)
    indices.push(tris)
  })
  if (headPositions.length > 0) {
    names.push('head')
    owners.push('head')
    positions.push(Float32Array.from(headPositions.flatMap((part) => [...part])))
    indices.push(Uint32Array.from(headIndices.flatMap((part) => [...part])))
  }
  return { names, owners, positions, indices }
}

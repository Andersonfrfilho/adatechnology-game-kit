import type * as THREE_NS from 'three'

import { breachShellMaterial, breachUnitsMaterial } from '../destruction/breach.js'

type Lit = THREE_NS.MeshLambertMaterial | THREE_NS.MeshPhongMaterial | THREE_NS.MeshStandardMaterial
type Params = {
  readonly THREE: typeof THREE_NS
  /** The groups of the built houses: the wall materials they draw are the ones a breach will clone. */
  readonly groups: readonly THREE_NS.Object3D[]
  /** The house renderer's room-light mask (`roomLightMask`): the variant a lit house breaches with. Absent, only the plain variant is made. */
  readonly mask?: <TMaterial extends THREE_NS.Material>(material: TMaterial) => TMaterial
}

const isLit = (material: THREE_NS.Material): material is Lit => 'isMeshLambertMaterial' in material || 'isMeshPhongMaterial' in material || 'isMeshStandardMaterial' in material

/** What decides the program of a wall material, enough to draw each distinct one once. */
const signatureOf = (material: Lit): string => [material.type, material.customProgramCacheKey?.() ?? '', material.map ? 'map' : '', material.normalMap ? 'normal' : '', material.vertexColors ? 'vc' : '', material.side, material.transparent ? 't' : ''].join('|')

/**
 * Off-screen probes that carry the materials a breach makes later: for each distinct wall material of the built houses, its breach-shell clone, plain and with the room-light mask on, each as a shadow caster
 * (so the depth program links too). The host draws them once at load (`world.prewarm`), so the first blast in a house links nothing.
 */
export function prewarmProbes({ THREE, groups, mask }: Params): THREE_NS.Mesh[] {
  if (groups.length === 0) return []
  const bases = new Map<string, Lit>()
  for (const group of groups) {
    group.traverse((node) => {
      const mesh = node as THREE_NS.Mesh
      if (!mesh.isMesh || mesh.name === 'breach-shell') return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material && isLit(material)) bases.set(signatureOf(material), material)
    })
  }
  const placeholder = { texture: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), rect: new THREE.Vector4(0, 0, 1, 1), alongU: true }
  placeholder.texture.needsUpdate = true
  const geometry = new THREE.BoxGeometry(0.01, 0.01, 0.01)
  const probes: THREE_NS.Mesh[] = []
  for (const base of bases.values()) {
    for (const variant of mask ? [base, mask(base.clone())] : [base]) {
      const probe = new THREE.Mesh(geometry, breachShellMaterial(THREE, variant, placeholder))
      probe.name = 'prewarm-breach-shell'
      probe.castShadow = true
      probe.frustumCulled = false
      probes.push(probe)
    }
  }
  // the bricks and stones a breach lays bare: an instanced, shadow-casting mesh with a colour per instance
  const units = new THREE.InstancedMesh(geometry, breachUnitsMaterial(THREE, placeholder), 1)
  units.setColorAt(0, new THREE.Color(0xffffff))
  units.name = 'prewarm-breach-units'
  units.castShadow = true
  units.frustumCulled = false
  probes.push(units)
  // the stones stuck on the bars (`breach-lumps`): the same material on a mesh whose geometry has no uvs
  const lumpGeometry = new THREE.IcosahedronGeometry(0.01, 0)
  lumpGeometry.deleteAttribute('uv')
  const lumps = new THREE.InstancedMesh(lumpGeometry, units.material, 1)
  lumps.setColorAt(0, new THREE.Color(0xffffff))
  lumps.name = 'prewarm-breach-lumps'
  lumps.castShadow = true
  lumps.receiveShadow = true
  lumps.frustumCulled = false
  probes.push(lumps)
  // the same material on a mesh with no colour per instance (a different program)
  const plain = new THREE.InstancedMesh(geometry, units.material, 1)
  plain.name = 'prewarm-breach-units-plain'
  plain.castShadow = true
  plain.frustumCulled = false
  probes.push(plain)
  return probes
}

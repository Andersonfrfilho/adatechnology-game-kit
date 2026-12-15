import type { THREE_NS, Three } from '../three'
import { loftGeometry } from './loft'
import type { Ring } from './loft'

export type MannequinColors = {
  readonly body: number
  readonly joint: number
  readonly lid: number
  readonly hair: number
  readonly dark: number
  readonly eye: number
  readonly pupil: number
  /** The bones of the skeleton levels. */
  readonly bone: number
}
/** One skin colour (`body`) for every piece of skin; the joints in a contrasting tone; `lid` is the slightly darker feature tone of the eyelids and lips, not a skin piece. */
export const MANNEQUIN_COLORS: MannequinColors = { body: 0xb8afa2, joint: 0x2d6e8e, lid: 0xa59c8f, hair: 0x5b4632, dark: 0x1c1c1c, eye: 0xf2f2f2, pupil: 0x101010, bone: 0xe6dcc4 }

export type ColorKey = keyof MannequinColors
export type V3 = readonly [number, number, number]

export type SkinOptions = {
  /** A cap at the first and the last ring: `false` leaves it open, `true` the colour of the side, a key another colour. */
  readonly start?: boolean | ColorKey
  readonly end?: boolean | ColorKey
  readonly name?: string
  /** Vertices around each ring (a multiple of 4; default the loft's). */
  readonly segments?: number
}

/** The mesh helpers of the mannequin: one material per colour key, shared by every piece, and the primitives that put a piece under a joint node. */
export const createKit = (THREE: Three, colors: MannequinColors) => {
  const materials = new Map<ColorKey, THREE_NS.MeshStandardMaterial>()
  const material = (key: ColorKey): THREE_NS.MeshStandardMaterial => {
    let found = materials.get(key)
    if (!found) {
      found = new THREE.MeshStandardMaterial({ color: colors[key], roughness: 0.7, metalness: 0 })
      materials.set(key, found)
    }
    return found
  }
  const linings = new Map<string, THREE_NS.MeshStandardMaterial>()
  /** The material of `key` seen from outside and of `inside` from within (both faces drawn): a surface with an opening shows its inner side dark through it, not hollow. */
  const lined = (key: ColorKey, inside: ColorKey): THREE_NS.MeshStandardMaterial => {
    const id = `${key}/${inside}`
    let found = linings.get(id)
    if (!found) {
      found = material(key).clone()
      found.side = THREE.DoubleSide
      const within = new THREE.Color(colors[inside])
      found.onBeforeCompile = (shader) => {
        shader.uniforms.insideColor = { value: within }
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', 'uniform vec3 insideColor;\nvoid main() {')
          .replace('#include <color_fragment>', '#include <color_fragment>\n\tif (!gl_FrontFacing) diffuseColor.rgb = insideColor;')
      }
      found.customProgramCacheKey = () => `lined:${id}`
      linings.set(id, found)
    }
    return found
  }
  const mesh = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, key: ColorKey, position: V3 = [0, 0, 0], name?: string): THREE_NS.Mesh => {
    const made = new THREE.Mesh(geometry, material(key))
    made.position.set(...position)
    if (name) made.name = name
    parent.add(made)
    return made
  }
  /** A lofted piece through `rings` (joint-local, any order along y). The rings that carry a `station` are recorded in `userData.stations` for the checks. */
  const skin = (parent: THREE_NS.Object3D, rings: readonly Ring[], key: ColorKey, options: SkinOptions = {}): THREE_NS.Mesh => {
    const start = options.start ?? true
    const end = options.end ?? true
    const geometry = loftGeometry(THREE, rings, { start: start !== false, end: end !== false }, options.segments)
    const capKey = (cap: boolean | ColorKey): ColorKey => (typeof cap === 'string' ? cap : key)
    const keys = [key, capKey(start), capKey(end)]
    const made = new THREE.Mesh(geometry, keys.every((k) => k === key) ? material(key) : keys.map(material))
    if (options.name) made.name = options.name
    made.userData.rings = rings
    made.userData.stations = rings.filter((ring) => ring.station).map((ring) => ({ id: ring.station!, y: ring.y }))
    parent.add(made)
    return made
  }
  const ball = (parent: THREE_NS.Object3D, diameter: number, name: string, position: V3 = [0, 0, 0]): THREE_NS.Mesh => {
    const made = mesh(parent, new THREE.SphereGeometry(diameter / 2, 16, 12), 'joint', position, name)
    made.userData.joint = { kind: 'ball', diameter }
    return made
  }
  const Y = new THREE.Vector3(0, 1, 0)
  /** A cylinder across the joint, along the hinge `axis`. */
  const hingePin = (parent: THREE_NS.Object3D, axis: V3, diameter: number, length: number, name: string, position: V3 = [0, 0, 0]): THREE_NS.Mesh => {
    const made = mesh(parent, new THREE.CylinderGeometry(diameter / 2, diameter / 2, length, 20, 1), 'joint', position, name)
    made.quaternion.setFromUnitVectors(Y, new THREE.Vector3(...axis).normalize())
    made.userData.joint = { kind: 'hinge', diameter, length }
    return made
  }
  const ellipsoid = (parent: THREE_NS.Object3D, center: V3, semi: V3, key: ColorKey, name?: string): THREE_NS.Mesh => {
    const made = mesh(parent, new THREE.SphereGeometry(1, 20, 14), key, center, name)
    made.scale.set(...semi)
    return made
  }
  return { material, materials, lined, mesh, skin, ball, hingePin, ellipsoid }
}
export type MannequinKit = ReturnType<typeof createKit>

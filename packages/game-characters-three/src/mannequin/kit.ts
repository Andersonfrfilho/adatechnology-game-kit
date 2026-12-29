import type { THREE_NS, Three } from '../three'
import { loftGeometry } from './loft'
import type { Ring } from './loft'

export type MannequinColors = {
  readonly body: number
  readonly joint: number
  readonly lid: number
  /** The lips. Default the eyelids' tone. */
  readonly lip?: number
  readonly tooth: number
  /** The gums and the tongue. */
  readonly gum: number
  readonly hair: number
  readonly dark: number
  readonly eye: number
  readonly pupil: number
  /**
   * The bones of the skeleton levels: dry cleaned bone, the Munsell 10YR hue at value 7 to 8 and chroma 2 to 4 that anthropological and museum descriptions of bone give ("very pale
   * brown", 10YR 7/3, near 0xcdbb9a; 10YR 8/2, near 0xe1d6c6, is the bleached end), taken here a little lighter than 10YR 7/3 for the vertex cavity colour (anatomy/shading.ts) to
   * darken the hollows from it. Fresh, wet bone is more yellow and darker; a flat ivory-white with no depth reads as plastic.
   */
  readonly bone: number
  /** The cartilages of the skeleton levels (intervertebral discs, costal cartilages): hyaline cartilage is bluish white beside the bone. */
  readonly cartilage: number
  /** The muscles of the muscle level: the red-brown of skeletal muscle (a drawing colour). */
  readonly muscle: number
  /** The organs of the organ level: white, each organ's tissue colour is its vertex colour (anatomy/organs.ts). */
  readonly organ: number
}
/** One skin colour (`body`) for every piece of skin; the joints in a contrasting tone; `lid` is the slightly darker feature tone of the eyelids and lips, not a skin piece. */
export const MANNEQUIN_COLORS: MannequinColors = { body: 0xb8afa2, joint: 0x2d6e8e, lid: 0xa59c8f, tooth: 0xcfc6ae, gum: 0x8c4a48, hair: 0x5b4632, dark: 0x1c1c1c, eye: 0xf2f2f2, pupil: 0x101010, bone: 0xd2c4a4, cartilage: 0xc4d3d8, muscle: 0x9c4a3c, organ: 0xffffff }

export type ColorKey = keyof MannequinColors

/**
 * Per colour key, a material that is not the default matte (roughness 0.7): dry bone is a matte mineral (0.85, with the grain the cavity colour gives), hyaline cartilage is wet and
 * glossier (0.45). The bones and cartilages carry a baked cavity colour per vertex (`color` attribute, anatomy/shading.ts), so the one material of each still draws them all.
 */
const SURFACE: Partial<Record<ColorKey, { readonly roughness: number; readonly vertexColors: boolean }>> = {
  bone: { roughness: 0.85, vertexColors: true },
  cartilage: { roughness: 0.45, vertexColors: true },
}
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
      // the dark is drawn from both sides: it is the mouth's cavity, whose front folds as the jaw opens (a face turned over would be a hole into the head), and the
      // spine joints' cores, closed and inside the trunk (their back faces are hidden behind their front ones)
      // the organs: wet tissue (a thin clear coat over a rough surface) with a soft sheen at the rims for the light that scatters under it, one material for every organ, the
      // tissue's colour per vertex (a drawing choice within one draw call; a true subsurface pass would cost a second one)
      found =
        key === 'organ'
          ? new THREE.MeshPhysicalMaterial({ color: colors[key], vertexColors: true, roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.5, sheenRoughness: 0.6, sheenColor: 0xffa898 })
          : new THREE.MeshStandardMaterial({ color: colors[key] ?? colors.lid, roughness: 0.7, metalness: 0, side: key === 'dark' ? THREE.DoubleSide : THREE.FrontSide, ...SURFACE[key] })
      materials.set(key, found)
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
  return { material, materials, mesh, skin, ball, hingePin, ellipsoid }
}
export type MannequinKit = ReturnType<typeof createKit>

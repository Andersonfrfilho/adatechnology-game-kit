import { markShared, shapeGeometries } from '@adatechnology/game-shapes-three'
import type * as THREE_NS from 'three'
import { createRoundedBoxGeometry } from './rounded-box'

type Three = typeof THREE_NS
type Material = THREE_NS.Material
export type Parent = THREE_NS.Object3D

const PI = Math.PI
/** How thick an open tube's wall is (`tubeX`), metres: an optic's body, a few millimetres of metal around the glass. */
const TUBE_WALL = 0.0015
/** How far from each end (metres, at most) an open tube's walls turn into its rims: the strip where the shading rounds the edge. */
const TUBE_EDGE = 0.0003

/** The glass of an optic (the kit's `lens` and the tinted ones of the night and thermal sights): what the eye looks through when a gun is aimed with one (`sightLineOf`). */
export const LENS_MATERIALS = new WeakSet<Material>()
/** What the eye looks through the hole of: the rings of rear apertures (peeps, `peep` of details), a rear drum, the ring round a front post. They stand round the line of sight, not under it. */
export const APERTURE_GEOMETRIES = new WeakSet<THREE_NS.BufferGeometry>()

const createMaterials = (THREE: Three) => {
  const standard = (color: number, roughness = 0.7, metalness = 0.2, extra: THREE_NS.MeshStandardMaterialParameters = {}): THREE_NS.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const basic = (color: number, extra: THREE_NS.MeshBasicMaterialParameters = {}): THREE_NS.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, ...extra })
  const additive = { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }
  const materials = {
    metal: standard(0x34373a, 0.42, 0.75),
    steel: standard(0x6c6f72, 0.32, 0.85),
    /** A pistol's blued slide and its moulded frame, apart enough in tone to read as two parts in a hand (`metal` and `poly` run together). */
    pistolSteel: standard(0x4a4f55, 0.4, 0.7),
    pistolPolymer: standard(0x2f3230, 0.82, 0.04),
    /** A stainless pistol: its polished slide and its matt frame, bright without an environment to mirror; and a blued one's alloy frame. */
    inox: standard(0xc6cacd, 0.3, 0.45),
    inoxMatte: standard(0xb2b6b9, 0.55, 0.3),
    blackAlloy: standard(0x33373b, 0.55, 0.5),
    /** Nickel plate (warmer than steel), titanium gold and the grey moulded frame. */
    nickel: standard(0xcfc9bb, 0.2, 0.5),
    gold: standard(0xd9a93c, 0.24, 0.6),
    greyPolymer: standard(0x70757a, 0.8, 0.05),
    /** The dot a safety lever uncovers when the gun is ready to fire. */
    safetyRed: standard(0xe0201a, 0.45, 0, { emissive: 0x5a0806 }),
    steelL: standard(0x8a8d90, 0.28, 0.9),
    // polished steel: bright and glossy under plain lights too (the rooms have no environment map for a fully metallic surface to mirror)
    chrome: standard(0xd4d8dc, 0.16, 0.5),
    dark: standard(0x1a1c1d, 0.55, 0.5),
    poly: standard(0x242622, 0.8, 0.05),
    olive: standard(0x4b5231, 0.8, 0.05),
    tan: standard(0x9c8a63, 0.8, 0.05),
    wood: standard(0x4a2c17, 0.55, 0),
    beech: standard(0xb98650, 0.6, 0),
    woodL: standard(0x5e3a1f, 0.55, 0),
    /** A gunstock's finishes: high-gloss American walnut (its grooves darker) and the satin stain of the hardwood. */
    walnut: standard(0x6e2c12, 0.24, 0.05),
    walnutDark: standard(0x431a0a, 0.4, 0.05),
    hardwood: standard(0x8b5a33, 0.62, 0),
    brass: standard(0xc39a45, 0.28, 0.9),
    // a flat face looking back at the player: fully metallic it mirrors nothing and reads as an empty hole (as `chrome`)
    brassFace: standard(0xc39a45, 0.45, 0.5),
    copper: standard(0xb06a3b, 0.3, 0.85),
    lead: standard(0x6d6f73, 0.5, 0.5),
    shell: standard(0xa3271c, 0.5, 0.05),
    glass: standard(0x7fa3a8, 0.05, 0.1, { transparent: true, opacity: 0.42 }),
    // coated glass: tinted, but the eye aimed through an optic sees the target through it
    lens: standard(0x23465a, 0.05, 0.3, { transparent: true, opacity: 0.35, emissive: 0x061820 }),
    rubber: standard(0x151515, 0.85, 0),
    white: standard(0xcfc8b4, 0.8, 0),
    /** The paint of an iron sight's dots, and the lit ends of fibre-optic ones: they stay bright against a dark slide in the shade. */
    sightDot: standard(0xf4f2ea, 0.6, 0, { emissive: 0x6a6964 }),
    fiberRed: standard(0xff3b22, 0.35, 0, { emissive: 0xb01c0c }),
    fiberGreen: standard(0x59ff3c, 0.35, 0, { emissive: 0x1f9c12 }),
    hole: standard(0x080807, 1, 0),
    /** The inside of a barrel and of a chamber, and a cartridge seen in one: the colour is in the vertices (`bore.ts`, `revolver-holes.ts`). */
    bore: standard(0xffffff, 0.9, 0, { vertexColors: true }),
    cartridge: standard(0xffffff, 0.45, 0.5, { vertexColors: true }),
    bake: standard(0x5a3220, 0.55, 0),
    rust: standard(0x6b3a1e, 0.95, 0.3),
    rustD: standard(0x4a2a18, 0.95, 0.25),
    worn: standard(0x55585a, 0.6, 0.6),
    fire: basic(0xff7a22),
    fire2: basic(0xffcf5a),
    flashA: basic(0xffb347, additive),
    flashB: basic(0xfff1c0, additive),
    smokeP: standard(0x8a8a86, 1, 0, { transparent: true, opacity: 0.35, depthWrite: false }),
    /** Launcher paints. */
    yellow: standard(0xb08f22, 0.6, 0),
    red: standard(0x8e1c14, 0.45, 0.1),
    redPaint: standard(0xa3231a, 0.35, 0.2),
    tape: standard(0x8a8c88, 0.9, 0),
    pipe: standard(0x9a5a32, 0.35, 0.8),
    green: standard(0x3a4428, 0.75, 0.05),
    /** Explosive finishes: the molotov's bottle, the dynamite's paper, the C4's putty and the detonator's wire. */
    bottle: standard(0x2f5a34, 0.1, 0.1, { transparent: true, opacity: 0.4 }),
    dynamite: standard(0x9e2a1f, 0.7, 0),
    c4: standard(0x6d6a4c, 0.95, 0),
    wire: standard(0xb02020, 0.5, 0),
    /** The Semtex putty and the green band of an M18 smoke canister. */
    semtex: standard(0xd98a2b, 0.75, 0),
    smokeBand: standard(0x3fbf4a, 0.6, 0),
    cellophane: standard(0xe8e2cf, 0.2, 0, { transparent: true, opacity: 0.35, depthWrite: false }),
    /** Magazine finishes named by the options. */
    bakelite: standard(0x6a2e1c, 0.6, 0),
    polyMag: standard(0x2a2a26, 0.85, 0),
    smoke: standard(0x3a3b36, 0.35, 0, { transparent: true, opacity: 0.72 }),
  }
  // shared by every model of this kit: a model put away (discardObject3D of game-shapes-three) must not free them, or the next one uploads them again
  markShared(...Object.values(materials))
  LENS_MATERIALS.add(materials.lens)
  return materials
}
export type ModelMaterials = ReturnType<typeof createMaterials>

/**
 * The gallery's primitives on the host's three.js. Each takes the parent first and the position last as the page does (`box(parent, w, h, d, material, x, y, z, rz, ry, rx)`),
 * so that the builders read like the originals. `roundness` is the page's `RF`: how round the next boxes are, `null` for the default.
 */
export interface ModelKit {
  /** Every handgun built with it has these sights instead of its own (fibre-optic ones put on later). */
  ironSights?: 'fiber' | undefined
  readonly THREE: Three
  readonly M: ModelMaterials
  roundness: number | null
  group(): THREE_NS.Group
  box(parent: Parent, w: number, h: number, d: number, material: Material, x: number, y: number, z: number, rz?: number, ry?: number, rx?: number): THREE_NS.Mesh
  /** Cylinders along x, y and z. `radiusEnd` makes a cone. */
  cylinderX(parent: Parent, radius: number, length: number, material: Material, x: number, y: number, z: number, segments?: number, radiusEnd?: number): THREE_NS.Mesh
  cylinderY(parent: Parent, radius: number, height: number, material: Material, x: number, y: number, z: number, segments?: number, radiusEnd?: number): THREE_NS.Mesh
  cylinderZ(parent: Parent, radius: number, length: number, material: Material, x: number, y: number, z: number, segments?: number): THREE_NS.Mesh
  /**
   * An open tube along x, as `cylinderX` (`radiusEnd` at its +x end) with a `TUBE_WALL` wall and no ends: the body of an optic or an eyepiece, which the eye looks through to
   * the glass inside (`LENS_MATERIALS`), not at a solid end.
   */
  tubeX(parent: Parent, radius: number, length: number, material: Material, x: number, y: number, z: number, segments?: number, radiusEnd?: number): THREE_NS.Mesh
  sphere(parent: Parent, radius: number, material: Material, x: number, y: number, z: number, detail?: number): THREE_NS.Mesh
  torus(parent: Parent, geometry: THREE_NS.TorusGeometry, material: Material, x: number, y: number, z: number): THREE_NS.Mesh
  mark(parent: Parent, x: number, y: number, z: number): THREE_NS.Object3D
  pivot(parent: Parent, x?: number, y?: number, z?: number): THREE_NS.Group
}

const kits = new WeakMap<Three, ModelKit>()

/**
 * One kit per three.js namespace: the materials and the geometry cache are shared by every model built with it. The kit's `THREE` is
 * `shapeGeometries(host)`: box, cylinder, cone, sphere and torus come from game-shapes (the same bytes, the same classes); the rest is the host's.
 */
export function modelKit(host: Three): ModelKit {
  const cached = kits.get(host)
  if (cached) return cached
  const THREE = shapeGeometries(host)
  const geometries = new Map<string, THREE_NS.BufferGeometry>()
  const shadowed = <TObject extends THREE_NS.Mesh>(mesh: TObject): TObject => {
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
  /** The upright cylinder of these measures, made once and shared by every model, as a box is. */
  const cylinder = (radiusTop: number, radiusBottom: number, height: number, segments: number): THREE_NS.BufferGeometry => {
    const key = `cylinder:${radiusTop},${radiusBottom},${height},${segments}`
    let geometry = geometries.get(key)
    if (!geometry) {
      geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments)
      markShared(geometry)
      geometries.set(key, geometry)
    }
    return geometry
  }
  const place = (parent: Parent, mesh: THREE_NS.Mesh, x: number, y: number, z: number): THREE_NS.Mesh => {
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const kit: ModelKit = {
    THREE,
    M: createMaterials(THREE),
    roundness: null,
    group: () => new THREE.Group(),
    box(parent, w, h, d, material, x, y, z, rz = 0, ry = 0, rx = 0) {
      const radius = Math.min(w, h, d) * (kit.roundness ?? 0.2)
      const key = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${radius.toFixed(5)}`
      let geometry = geometries.get(key)
      if (!geometry) {
        geometry = radius > 0.00025 ? createRoundedBoxGeometry(THREE, w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d)
        markShared(geometry)
        geometries.set(key, geometry)
      }
      const mesh = place(parent, shadowed(new THREE.Mesh(geometry, material)), x, y, z)
      mesh.rotation.set(rx, ry, rz)
      return mesh
    },
    cylinderX(parent, radius, length, material, x, y, z, segments = 16, radiusEnd) {
      const mesh = shadowed(new THREE.Mesh(cylinder(radiusEnd ?? radius, radius, length, segments), material))
      mesh.rotation.z = -PI / 2
      return place(parent, mesh, x, y, z)
    },
    cylinderY(parent, radius, height, material, x, y, z, segments = 16, radiusEnd) {
      return place(parent, shadowed(new THREE.Mesh(cylinder(radiusEnd ?? radius, radius, height, segments), material)), x, y, z)
    },
    cylinderZ(parent, radius, length, material, x, y, z, segments = 16) {
      const mesh = shadowed(new THREE.Mesh(cylinder(radius, radius, length, segments), material))
      mesh.rotation.x = PI / 2
      return place(parent, mesh, x, y, z)
    },
    tubeX(parent, radius, length, material, x, y, z, segments = 16, radiusEnd = radius) {
      const half = length / 2
      const edge = Math.min(TUBE_EDGE, length / 4)
      const lean = (radiusEnd - radius) * (edge / length)
      // the section turned about the axis: bottom rim outward, outer wall up, top rim inward, inner wall down; the short steps keep the walls' shading apart from the rims'
      const section = [
        [radius - TUBE_WALL, -half],
        [radius, -half],
        [radius + lean, edge - half],
        [radiusEnd - lean, half - edge],
        [radiusEnd, half],
        [radiusEnd - TUBE_WALL, half],
        [radiusEnd - TUBE_WALL - lean, half - edge],
        [radius - TUBE_WALL + lean, edge - half],
        [radius - TUBE_WALL, -half],
      ].map(([across, along]) => new THREE.Vector2(across, along))
      const mesh = shadowed(new THREE.Mesh(new THREE.LatheGeometry(section, segments), material))
      mesh.rotation.z = -PI / 2
      return place(parent, mesh, x, y, z)
    },
    sphere(parent, radius, material, x, y, z, detail = 1) {
      const key = `sphere:${radius},${detail}`
      let geometry = geometries.get(key)
      if (!geometry) {
        geometry = new THREE.IcosahedronGeometry(radius, detail)
        markShared(geometry)
        geometries.set(key, geometry)
      }
      return place(parent, shadowed(new THREE.Mesh(geometry, material)), x, y, z)
    },
    torus: (parent, geometry, material, x, y, z) => place(parent, shadowed(new THREE.Mesh(geometry, material)), x, y, z),
    mark(parent, x, y, z) {
      const object = new THREE.Object3D()
      object.position.set(x, y, z)
      parent.add(object)
      return object
    },
    pivot(parent, x = 0, y = 0, z = 0) {
      const group = new THREE.Group()
      group.position.set(x, y, z)
      parent.add(group)
      return group
    },
  }
  kits.set(host, kit)
  return kit
}

/** Gives the mesh its own copy of the material, and lists it among the parts that glow with heat. */
export function heatify<TMesh extends THREE_NS.Mesh>(glow: THREE_NS.Mesh[], mesh: TMesh): TMesh {
  mesh.material = (mesh.material as Material).clone()
  glow.push(mesh)
  return mesh
}

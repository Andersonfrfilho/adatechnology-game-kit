// The bench's set: an abandoned hall at night. Walls are the kit's `wallPiece` (the houses' walls) and the furniture is the household catalogue through its one
// assembly (CLAUDE.md §17); only the floor, the carpet and the light are the bench's own.
import { wallPiece } from '@adatechnology/game-floorplan-three'
import { createHouseholdAssemblies } from '@adatechnology/game-interactables-household'
import { createThreeAdapter } from '@adatechnology/game-interactables-three'
import { DOOR_HEIGHT, DOOR_WIDTH, HALF, PASSAGE_DEPTH, SIDES, WALL_HEIGHT, stretchesOf } from './zombies-entrances.js'

const WALL_COLOR = 0x5a3530
const PANEL_COLOR = 0x2f1d13
const PANEL_HEIGHT = 1.15
const INSET = 0.6
const HANGING = new Set(['curtain'])

// `back` is how far the piece stands off its wall, `along` where it stands on it
const FURNITURE = [
  { type: 'fireplace', side: 0, along: 0, back: 0.45 },
  { type: 'armchair', side: 0, along: -2.2, back: 0.9 },
  { type: 'armchair', side: 0, along: 2.2, back: 0.9 },
  { type: 'wardrobe', side: 0, along: -6.3, back: 0.4 },
  { type: 'dresser', side: 0, along: 6.3, back: 0.4 },
  { type: 'sofa', side: 1, along: 0, back: 0.7 },
  { type: 'curtain', side: 1, along: -4, back: 0.15 },
  { type: 'curtain', side: 1, along: 4, back: 0.15 },
  { type: 'pantry', side: 3, along: -4.5, back: 0.4 },
  { type: 'dresser', side: 3, along: 0, back: 0.4 },
  { type: 'bench', side: 3, along: 5, back: 0.5 },
  { type: 'bench', side: 2, along: -4, back: 0.5 },
  { type: 'wardrobe', side: 2, along: 4.5, back: 0.4 },
]

// what the player and the dead have to go round, by its place in the hall
const OBSTACLES = [
  { type: 'fountain', x: -4, z: 1.2, yaw: 0 },
  { type: 'sofa', x: 3, z: -2.4, yaw: Math.PI },
  { type: 'gourmet_counter_small', x: 3.6, z: 3.2, yaw: Math.PI / 2 },
  { type: 'dining_chair', x: 2.4, z: 3.9, yaw: 0.6 },
  { type: 'dining_chair', x: 2.5, z: 2.4, yaw: 2.1 },
  { type: 'bench', x: -3.4, z: -3.2, yaw: Math.PI / 2 },
  { type: 'pouf', x: -1.8, z: -5.2, yaw: 0 },
]

// the host's copy of three.js, set by `createScenery` before anything is built with it
/** @type {typeof import('three')} */
let THREE

function floorTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 2; column++) {
      context.fillStyle = (row + column) % 2 ? '#2a2622' : '#8f8776'
      context.fillRect(column * 128, row * 128, 128, 128)
    }
  }
  // grime, from a fixed sequence so every load is the same
  for (let i = 0; i < 900; i++) {
    context.fillStyle = `rgba(20,14,8,${0.05 + (i % 7) * 0.02})`
    context.fillRect((i * 97) % 256, (i * 57 + i * i) % 256, 1 + (i % 5), 1 + (i % 3))
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(8, 8)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * @param {number} width
 * @param {number} depth
 * @param {import('three').Material} material
 * @param {number} height
 */
function flat(width, depth, material, height) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = height
  mesh.receiveShadow = true
  return mesh
}

// dark boards up to the hip and a rail over them, along a stretch of wall
function panelling(/** @type {number} */ from, /** @type {number} */ to) {
  const group = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: PANEL_COLOR, roughness: 0.6 })
  const boards = new THREE.Mesh(new THREE.BoxGeometry(to - from, PANEL_HEIGHT, 0.04), wood)
  boards.position.set((from + to) / 2, PANEL_HEIGHT / 2, 0.14)
  const rail = new THREE.Mesh(new THREE.BoxGeometry(to - from, 0.08, 0.09), wood)
  rail.position.set((from + to) / 2, PANEL_HEIGHT + 0.04, 0.14)
  const crown = new THREE.Mesh(new THREE.BoxGeometry(to - from, 0.16, 0.14), wood)
  crown.position.set((from + to) / 2, WALL_HEIGHT - 0.09, 0.14)
  group.add(boards, rail, crown)
  return group
}

// the lintel over a doorway and the unlit passage behind it, hidden together with their wall
function doorway(/** @type {number} */ along) {
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH, 0.22, 0.24), new THREE.MeshStandardMaterial({ color: 0x3a281b, roughness: 0.8 }))
  lintel.position.set(along, DOOR_HEIGHT + 0.11, 0)
  const passage = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH + 0.5, DOOR_HEIGHT, PASSAGE_DEPTH), new THREE.MeshBasicMaterial({ color: 0x030304, side: THREE.BackSide, fog: false }))
  passage.position.set(along, DOOR_HEIGHT / 2 + 0.002, -PASSAGE_DEPTH / 2 - 0.1)
  // `wallPiece` has no openings: the wall over the doorway is the bench's own panel
  const header = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH, WALL_HEIGHT - DOOR_HEIGHT - 0.22, 0.15), new THREE.MeshStandardMaterial({ color: WALL_COLOR, roughness: 0.95 }))
  header.position.set(along, (WALL_HEIGHT + DOOR_HEIGHT + 0.22) / 2, 0)
  return [lintel, passage, header]
}

/**
 * @param {ReturnType<typeof createHouseholdAssemblies>} assemblies
 * @param {ReturnType<typeof createThreeAdapter>} adapter
 * @param {string} type
 */
function furniturePiece(assemblies, adapter, type) {
  const mesh = adapter.createMeshApi({ quality: 'game', shadows: false })
  const result = mesh.finish(assemblies.draw('pt-BR', type, mesh.api))
  for (const light of result.lights) light.removeFromParent()
  return result.group
}

/** The floor a piece stands on and how tall it is: what neither the player nor the dead walk through. */
function footprintOf(/** @type {import('three').Object3D} */ piece) {
  piece.updateWorldMatrix(true, true)
  const box = new THREE.Box3().setFromObject(piece)
  return { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, height: box.max.y }
}

/** Builds the hall into `scene`; `update` hides the walls between the camera and the hall and flickers the fire. */
/**
 * @param {typeof import('three')} three
 * @param {import('three').Object3D} scene
 */
export function createScenery(three, scene, { hasLights = true, floorHeight = 0 } = {}) {
  THREE = three
  const root = new THREE.Group()
  scene.add(root)
  root.add(flat(HALF * 2, HALF * 2, new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.55 }), floorHeight))
  root.add(flat(2.4, HALF * 2 - 2, new THREE.MeshStandardMaterial({ color: 0x4a0d10, roughness: 0.95 }), floorHeight + 0.004))

  // seen only from below: the bench's own camera looks down into the hall
  const ceiling = flat(HALF * 2, HALF * 2, new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 1 }), WALL_HEIGHT)
  ceiling.rotation.x = Math.PI / 2
  root.add(ceiling)

  const assemblies = createHouseholdAssemblies()
  const adapter = createThreeAdapter(THREE, { document })
  const sides = SIDES.map((side) => {
    const group = new THREE.Group()
    group.position.set(side.x, 0, side.z)
    group.rotation.y = side.yaw
    for (const [from, to] of stretchesOf(side)) {
      const wall = wallPiece(THREE, { w: to - from, h: WALL_HEIGHT, color: WALL_COLOR }).build(THREE)
      wall.position.x = (from + to) / 2
      group.add(wall, panelling(from, to))
    }
    for (const along of side.doors) group.add(...doorway(along))
    root.add(group)
    return group
  })
  root.updateMatrixWorld(true)
  /** @type {string[]} */
  const missing = []
  /** @type {ReturnType<typeof footprintOf>[]} */
  const footprints = []
  for (const entry of FURNITURE) {
    try {
      const piece = furniturePiece(assemblies, adapter, entry.type)
      piece.position.set(entry.along, 0, Math.max(entry.back, INSET / 4))
      sides[entry.side].add(piece)
      if (!HANGING.has(entry.type)) footprints.push(footprintOf(piece))
    } catch (error) {
      missing.push(`${entry.type}: ${/** @type {Error} */ (error).message}`)
    }
  }
  for (const { type, x, z, yaw } of OBSTACLES) {
    try {
      const piece = furniturePiece(assemblies, adapter, type)
      piece.position.set(x, floorHeight, z)
      piece.rotation.y = yaw
      root.add(piece)
      footprints.push(footprintOf(piece))
    } catch (error) {
      missing.push(`${type}: ${/** @type {Error} */ (error).message}`)
    }
  }
  if (missing.length) console.error('scenery pieces not drawn', missing.join(' | '))

  const fire = new THREE.PointLight(0xff8a3c, 14, 11, 1.6)
  fire.position.set(0, 0.8, -HALF + 1.2)
  const lamp = new THREE.PointLight(0xffc98a, 9, 10, 1.6)
  lamp.position.set(-HALF + 1.5, 2.4, 2)
  const moon = new THREE.DirectionalLight(0xa9c2ff, 2)
  moon.position.set(6, 7, 2)
  root.add(fire)
  // a second flame across the hall, or the far half is only silhouettes
  const lantern = new THREE.PointLight(0xffb066, 10, 9, 1.6)
  lantern.position.set(HALF - 0.9, 1.7, 0)
  if (!hasLights) root.add(lantern)
  if (hasLights) root.add(lamp, moon, new THREE.HemisphereLight(0x9aa6c4, 0x3a2a1e, 1.7))

  // the falloff of a flame on a dark wall shows as rings without it
  root.traverse((node) => { for (const material of [/** @type {import('three').Mesh} */ (node).material].flat()) if (material) material.dithering = true })

  let seconds = 0
  return {
    footprints,
    update(/** @type {number} */ delta, /** @type {import('three').Camera} */ camera) {
      seconds += delta
      lantern.intensity = 10 + Math.sin(seconds * 7) * 0.8
      fire.intensity = 14 + Math.sin(seconds * 11) * 2 + Math.sin(seconds * 23) * 1.4
      sides.forEach((group, index) => {
        const side = SIDES[index]
        // the wall's inner face looks along (sin yaw, cos yaw): seen from behind it, it would hide the hall
        group.visible = (camera.position.x - side.x) * Math.sin(side.yaw) + (camera.position.z - side.z) * Math.cos(side.yaw) > 0
      })
    },
  }
}

import { BLOOD, BLOOD_GLOSS } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'
import { SCRAPE_LIMIT } from '@adatechnology/game-vfx'
import type { BloodMark, DirtMark, GroundField, Mark, MarkEvent, RockMark, ScorchMark, ScrapeMark } from '@adatechnology/game-vfx'
import { createMarkTextures } from './canvas'
import type { MarkTextures } from './canvas'
import type { CanvasLike, ThreeLib } from './types'

/** Grid lines per metre of mark radius on flat ground (the team's Explosion Lab density). */
const FLAT_STEPS_PER_METRE = 8
const MAX_FLAT_STEPS = 48
/** On ground that dips under the mark (a crater the host's terrain dug): a grenade's bowl (about 0.4 m) needs cells of ten centimetres or the mark cuts across it. */
const DUG_STEPS_PER_METRE = 20
const MAX_DUG_STEPS = 64
/** Height spread under a mark, in metres, past which the ground counts as dug. */
const FLAT_TOLERANCE = 0.002
const MIN_CONFORM_STEPS = 16
const BLOOD_GROW_RATE = 1.2
const BLOOD_START_GROWTH = 0.05

const DEFAULT_MAX_GROUND_MARKS = 64
const DEFAULT_MAX_ROCKS = 512
const DEFAULT_MAX_BLOOD = 256
/** Geometries of evicted ground marks kept to be refilled; past this the extra ones are freed. */
const MAX_SPARE_GROUND_GEOMETRIES = 16

interface GroundDrawn {
  readonly mesh: THREE_NS.Mesh
  steps: number
}

interface BloodDrawn {
  readonly position: readonly [number, number, number]
  readonly rotation: number
  readonly scaleX: number
  readonly scaleZ: number
  age: number
}

export interface MarkLayer {
  readonly group: THREE_NS.Group
  /** The shared rock and plate shapes, so the debris and the rim rocks use the same geometry. */
  handle(event: MarkEvent): void
  update(dt: number): void
  /** Puts the instanced meshes in the scene now, so their shader programs link while loading instead of at the first mark. */
  prepare(): void
  /** One throwaway mesh per ground-mark material (scorch variants, dirt), so a host's warm-up draws them in every fog state: they are made on demand, a program of theirs is not linked by the instanced meshes. */
  probes(): THREE_NS.Mesh[]
  /** The draw calls the marks cost right now. */
  count(): number
  dispose(): void
}

export interface MarkLayerOptions {
  readonly ground: GroundField | undefined
  /** Height of the host's own ground a scorch or dirt mark is laid on; default the `ground` field, else flat at 0. A host with its own terrain passes it here so a mark lines the crater instead of lying flat over it (with a finer grid where the ground dips under the mark). */
  readonly heightAt?: (x: number, z: number) => number
  readonly createCanvas: (() => CanvasLike) | undefined
  readonly rockGeometry: THREE_NS.BufferGeometry
  readonly plateGeometry: THREE_NS.BufferGeometry
  /** Scorch and dirt meshes alive at once; the oldest is reused for the next. Default 64. */
  readonly maxGroundMarks?: number
  /** Rim rocks and plates alive at once (each shape has its own instanced mesh of this size); the oldest is overwritten. Default 512. */
  readonly maxRocks?: number
  /** Blood pools alive at once; the oldest is overwritten. Default 256. */
  readonly maxBlood?: number
}

/**
 * The scorch, dirt, rim rocks and blood of the Lab as meshes (L443-476). A scorch or dirt mesh follows the ground as it was the moment the mark was
 * made (`conform`), so the renderer builds it from the mark event, not later.
 */
export function createMarkLayer(THREE: ThreeLib, options: MarkLayerOptions): MarkLayer {
  const group = new THREE.Group()
  const textures: MarkTextures = createMarkTextures(THREE, options.createCanvas)
  const owned: { dispose(): void }[] = [...textures.scorch, textures.dirt]
  const scorchMaterials = textures.scorch.map((map) => {
    const material = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    owned.push(material)
    return material
  })
  const dirtMaterial = new THREE.MeshStandardMaterial({
    map: textures.dirt, transparent: true, depthWrite: false, roughness: 1, flatShading: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  owned.push(dirtMaterial)
  const bloodMaterial = new THREE.MeshStandardMaterial({ color: BLOOD.fresh.thin, roughness: 1 - BLOOD_GLOSS, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const bloodGeometry = new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2)
  owned.push(bloodMaterial, bloodGeometry)
  // the scratches of dragged furniture: a unit strip along x, each instance its own length, width, turn and colour (lighter or darker than the floor)
  const scrapeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  const scrapeGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  owned.push(scrapeMaterial, scrapeGeometry)
  const maxGroundMarks = options.maxGroundMarks ?? DEFAULT_MAX_GROUND_MARKS
  /* the instanced meshes join the scene with the first mark of their kind, so a world that drew no marks has the same scene it always had */
  const instanced: { blood?: THREE_NS.InstancedMesh; rock?: THREE_NS.InstancedMesh; plate?: THREE_NS.InstancedMesh; scrape?: THREE_NS.InstancedMesh; rockMaterial?: THREE_NS.MeshStandardMaterial } = {}
  function rockMaterial(): THREE_NS.MeshStandardMaterial {
    if (!instanced.rockMaterial) {
      instanced.rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, flatShading: true })
      owned.push(instanced.rockMaterial)
    }
    return instanced.rockMaterial
  }
  function bloodMesh(): THREE_NS.InstancedMesh {
    return (instanced.blood ??= attach(createInstanced(bloodGeometry, bloodMaterial, options.maxBlood ?? DEFAULT_MAX_BLOOD)))
  }
  function scrapeMesh(): THREE_NS.InstancedMesh {
    return (instanced.scrape ??= attach(createInstanced(scrapeGeometry, scrapeMaterial, SCRAPE_LIMIT, true)))
  }
  function rockMesh(): THREE_NS.InstancedMesh {
    return (instanced.rock ??= attach(createInstanced(options.rockGeometry, rockMaterial(), options.maxRocks ?? DEFAULT_MAX_ROCKS, true), true))
  }
  function plateMesh(): THREE_NS.InstancedMesh {
    return (instanced.plate ??= attach(createInstanced(options.plateGeometry, rockMaterial(), options.maxRocks ?? DEFAULT_MAX_ROCKS, true), true))
  }
  function attach(mesh: THREE_NS.InstancedMesh, castShadow = false): THREE_NS.InstancedMesh {
    mesh.castShadow = castShadow
    group.add(mesh)
    return mesh
  }
  let probeGeometry: THREE_NS.BufferGeometry | undefined
  const groundMarks: GroundDrawn[] = []
  const spareGeometries: THREE_NS.BufferGeometry[] = []
  const blood: BloodDrawn[] = []
  const placed = { blood: 0, rock: 0, plate: 0, scrape: 0 }
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const scale = new THREE.Vector3()
  const color = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)

  /** `coloured`: the per-instance colour exists from the start (three adds it on the first `setColorAt`, and the program of a mesh with it is another one: made in the first mark, in play). */
  function createInstanced(geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, capacity: number, coloured = false): THREE_NS.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity)
    if (coloured) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    return mesh
  }

  function takeSpare(vertexCount: number): THREE_NS.BufferGeometry | undefined {
    const found = spareGeometries.findIndex((geometry) => geometry.getAttribute('position').count === vertexCount)
    return found < 0 ? undefined : spareGeometries.splice(found, 1)[0]
  }

  function evictOldestGroundMark(): void {
    const oldest = groundMarks.shift()!
    group.remove(oldest.mesh)
    spareGeometries.push(oldest.mesh.geometry)
    if (spareGeometries.length > MAX_SPARE_GROUND_GEOMETRIES) spareGeometries.shift()!.dispose()
  }

  const heightAt = options.heightAt ?? ((x: number, z: number): number => options.ground?.heightAt(x, z) ?? 0)
  /** Samples the ground across the mark: flat ground keeps the light grid, a bowl gets the fine one. */
  function groundDipsUnder(x: number, z: number, radius: number): boolean {
    const centre = heightAt(x, z)
    for (const share of [0.25, 0.5, 0.75]) {
      for (let ray = 0; ray < 8; ray++) {
        const angle = (ray / 8) * Math.PI * 2
        if (Math.abs(heightAt(x + Math.cos(angle) * radius * share, z + Math.sin(angle) * radius * share) - centre) > FLAT_TOLERANCE) return true
      }
    }
    return false
  }
  function conform(mark: ScorchMark | DirtMark, material: THREE_NS.Material): void {
    const radius = mark.radius
    const dug = options.heightAt !== undefined && groundDipsUnder(mark.x, mark.z, radius)
    const steps = Math.max(MIN_CONFORM_STEPS, Math.min(dug ? MAX_DUG_STEPS : MAX_FLAT_STEPS, Math.round(radius * (dug ? DUG_STEPS_PER_METRE : FLAT_STEPS_PER_METRE))))
    if (groundMarks.length >= maxGroundMarks) evictOldestGroundMark()
    const geometry = takeSpare((steps + 1) * (steps + 1)) ?? new THREE.PlaneGeometry(2, 2, steps, steps).rotateX(-Math.PI / 2)
    const grid = geometry.attributes.position!
    const cell = 2 / steps
    const cos = Math.cos(mark.rotation)
    const sin = Math.sin(mark.rotation)
    for (let index = 0; index < grid.count; index++) {
      // the unit grid of `PlaneGeometry(2, 2)` turned flat, in float32 like the buffer it would be read back from, so a reused geometry lands where a fresh one does
      const localX = Math.fround((index % (steps + 1)) * cell - 1) * radius
      const localZ = Math.fround(Math.floor(index / (steps + 1)) * cell - 1) * radius
      const worldX = mark.x + localX * cos - localZ * sin
      const worldZ = mark.z + localX * sin + localZ * cos
      grid.setXYZ(index, worldX, heightAt(worldX, worldZ) + mark.lift, worldZ)
    }
    grid.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.attributes.normal!.needsUpdate = true
    geometry.boundingSphere = null
    geometry.boundingBox = null
    const mesh = new THREE.Mesh(geometry, material as THREE_NS.MeshStandardMaterial)
    mesh.receiveShadow = true
    group.add(mesh)
    groundMarks.push({ mesh, steps })
  }

  function addRock(mark: RockMark): void {
    const mesh = mark.plate ? plateMesh() : rockMesh()
    const slot = mark.plate ? 'plate' : 'rock'
    const index = placed[slot]++ % mesh.instanceMatrix.count
    quaternion.setFromEuler(euler.set(mark.rotation[0], mark.rotation[1], mark.rotation[2]))
    mesh.setMatrixAt(index, matrix.compose(position.set(mark.x, mark.y, mark.z), quaternion, scale.set(mark.scale[0], mark.scale[1], mark.scale[2])))
    // a piece of the host's ground: linear, as the ground's own pieces and the chunks are drawn
    mesh.setColorAt(index, mark.rgb ? color.setRGB(mark.rgb[0], mark.rgb[1], mark.rgb[2], THREE.LinearSRGBColorSpace) : color.set(mark.color))
    mesh.count = Math.min(placed[slot], mesh.instanceMatrix.count)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  function writeBlood(index: number, drawn: BloodDrawn, growth: number): void {
    quaternion.setFromAxisAngle(up, drawn.rotation)
    const mesh = bloodMesh()
    mesh.setMatrixAt(index, matrix.compose(position.set(drawn.position[0], drawn.position[1], drawn.position[2]), quaternion, scale.set(drawn.scaleX * growth, 1, drawn.scaleZ * growth)))
    mesh.instanceMatrix.needsUpdate = true
  }

  function addBlood(mark: BloodMark): void {
    const index = placed.blood++ % bloodMesh().instanceMatrix.count
    const drawn: BloodDrawn = { position: [mark.x, mark.y, mark.z], rotation: mark.rotation, scaleX: mark.scaleX, scaleZ: mark.scaleZ, age: 0 }
    blood[index] = drawn
    writeBlood(index, drawn, BLOOD_START_GROWTH)
    bloodMesh().count = Math.min(placed.blood, bloodMesh().instanceMatrix.count)
  }

  /** The scratches go round in the order they came, like the store keeps them: past `SCRAPE_LIMIT` the oldest slot takes the new one. */
  function addScrape(mark: ScrapeMark): void {
    const mesh = scrapeMesh()
    const index = placed.scrape++ % mesh.instanceMatrix.count
    quaternion.setFromAxisAngle(up, -mark.rotation)
    mesh.setMatrixAt(index, matrix.compose(position.set(mark.x, mark.y, mark.z), quaternion, scale.set(mark.length, 1, mark.width)))
    mesh.setColorAt(index, color.set(mark.color))
    mesh.count = Math.min(placed.scrape, mesh.instanceMatrix.count)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  function build(mark: Mark): void {
    if (mark.kind === 'scorch') conform(mark, scorchMaterials[mark.variant]!)
    else if (mark.kind === 'dirt') conform(mark, dirtMaterial)
    else if (mark.kind === 'rock') addRock(mark)
    else if (mark.kind === 'scrape') addScrape(mark)
    else addBlood(mark)
  }

  function clearMarks(): void {
    for (const drawn of groundMarks) group.remove(drawn.mesh)
    for (const drawn of groundMarks) drawn.mesh.geometry.dispose()
    groundMarks.length = 0
    for (const geometry of spareGeometries) geometry.dispose()
    spareGeometries.length = 0
    blood.length = 0
    placed.blood = placed.rock = placed.plate = placed.scrape = 0
    for (const mesh of [instanced.blood, instanced.rock, instanced.plate, instanced.scrape]) if (mesh) mesh.count = 0
  }

  return {
    group,
    handle(event) {
      if (event.type === 'clear') clearMarks()
      else build(event.mark)
    },
    prepare() {
      bloodMesh()
      rockMesh()
      plateMesh()
      scrapeMesh()
    },
    probes() {
      probeGeometry ??= new THREE.PlaneGeometry(0.001, 0.001).rotateX(-Math.PI / 2)
      return [...scorchMaterials, dirtMaterial].map((material) => {
        const mesh = new THREE.Mesh(probeGeometry, material)
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        return mesh
      })
    },
    update(dt) {
      for (let index = 0; index < blood.length; index++) {
        const drawn = blood[index]
        if (!drawn || drawn.age > 1) continue
        drawn.age += dt * BLOOD_GROW_RATE
        writeBlood(index, drawn, Math.max(BLOOD_START_GROWTH, 1 - Math.pow(1 - Math.min(1, drawn.age), 2.5)))
      }
    },
    count: () => groundMarks.length + [instanced.blood, instanced.rock, instanced.plate, instanced.scrape].filter((mesh) => mesh && mesh.count > 0).length,
    dispose() {
      clearMarks()
      for (const mesh of [instanced.blood, instanced.rock, instanced.plate, instanced.scrape]) mesh?.dispose()
      probeGeometry?.dispose()
      for (const item of owned) item.dispose()
    },
  }
}

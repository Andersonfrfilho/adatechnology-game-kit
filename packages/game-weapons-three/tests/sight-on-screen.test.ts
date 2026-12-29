import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost } from '@adatechnology/game-contracts'
import { WEAPONS } from '@adatechnology/game-weapons'

import { buildWeaponModelById, createWeaponsTestModule, hasWeaponModel } from '../src'
import { APERTURE_GEOMETRIES, LENS_MATERIALS } from '../src/models/kit'
import { RETICLES } from '../src/test-area/optic-view'
import type { Reticle } from '../src/test-area/optic-view'
import { arsenal, stubRenderer } from './support/reload-room'
import { roomPhysics } from './support/room-physics'

// Through a telescopic optic the view is its reticle and the gun is not drawn (src/test-area/optic-view.ts): there the reticle is asked for, and no part of the gun over it.
// Aimed with the right button in first person, every gun of the Galeria brings its sights to the eye: the front sight (or the optic's glass) at the middle of the screen, in
// front of the near plane, and seen (no other part of the gun, nor a hand, in front of it). Owner, 2026-12-03: "não se vê a mira da arma", pistols, revolvers and every other gun.

const VIEW = { width: 1280, height: 720 }
/** How far (pixels of a 720-line view) the front sight may be from the middle of the screen: a post's own height at arm's length. */
const MAX_OFF_CENTRE = 9
/** How near (m) to the front sight the first thing the eye's ray meets must be: the sight's own top. */
const SEEN_WITHIN = 0.01
/** How far off the middle (m) an optic's glass still is on the line of the sights. */
const OPTIC_ON_CENTRE = 0.006
/** How far over the middle of the view (pixels) the highest of the iron-sighted gun may stand: none of it covers the front sight. */
const MAX_OVER_CENTRE = 1
/** Points of the gun nearer the eye than this (m) are behind it or at its cheek. */
const NEAREST = 0.02

const only = (process.env.SIGHT_WEAPONS ?? '').split(',').filter(Boolean)
// the guns aimed with their sights: a gun carried at the hip or on its tripod and a bow have none to bring to the eye
const AIMED = WEAPONS.filter((def) => (def.action.kind === 'firearm' || def.action.kind === 'launcher') && hasWeaponModel(def.id) && (only.length === 0 || only.includes(def.id)))
  .map((def) => def.id)
  .filter((id) => {
    const parts = buildWeaponModelById(THREE, id)?.parts
    return parts !== undefined && parts.carry === undefined && parts.family !== 'bow'
  })

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})


const isGlass = (mesh: THREE.Object3D): boolean => ((mesh as THREE.Mesh).material ? (Array.isArray((mesh as THREE.Mesh).material) ? ((mesh as THREE.Mesh).material as THREE.Material[]) : [(mesh as THREE.Mesh).material as THREE.Material]).some((material) => LENS_MATERIALS.has(material)) : false)

/** The view through a telescopic optic, which takes the place of the gun: its reticle on the screen, and how far ahead of the eye (m) the farthest of the gun and the arms stands. */
type ScopeView = { readonly drawn: boolean; readonly centred: boolean; readonly farthest: number }

type Aimed = { readonly off: number; readonly over: number; readonly hiddenBy: number; readonly depth: number; readonly near: number; readonly optic: boolean; readonly throughGlass: boolean; readonly scope: ScopeView | null }

/** The meshes drawn on the first-person layer: the gun and the arms. */
const viewMeshes = (room: TestRoom, arms: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  for (const root of [room.scene.getObjectByName('weapon-viewmodel'), arms]) root?.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
  return meshes
}

/** What the eye sees of the drawn gun along its middle line, in camera space: the optic's front glass if it wears one, the top of its far half, and the highest point of all of it. */
type Seen = { readonly glass: THREE.Vector3 | null; readonly farTop: THREE.Vector3 | null; readonly anyTop: THREE.Vector3 | null }

/** The angle (radians) above the middle of the view at which the eye sees a point in camera space. */
const rise = (point: THREE.Vector3): number => Math.atan2(point.y, -point.z)

/**
 * The gun on the eye's middle plane (x = 0, where the eye's line runs): where its triangles cross that plane, the point that stands highest in the view in its far half (the front sight,
 * the bead, the front of a handle's sight) and in the whole of it; and the middle of an optic's foremost glass.
 */
function seenOf(gun: THREE.Mesh[], camera: THREE.Camera): Seen {
  const toEye = camera.matrixWorldInverse
  const glass: THREE.Vector3[] = []
  const middle: THREE.Vector3[] = []
  let far = Infinity
  let near = -Infinity
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const cut = (a: THREE.Vector3, b: THREE.Vector3): void => {
    if (Math.abs(a.x) <= 1e-4) middle.push(a.clone())
    if (a.x === b.x || a.x * b.x > 0) return
    middle.push(a.clone().lerp(b, a.x / (a.x - b.x)))
  }
  for (const mesh of gun) {
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const box = new THREE.Box3()
    const lens = isGlass(mesh)
    // a rear aperture's ring stands round the line, not over it: the eye looks through its hole
    const aperture = APERTURE_GEOMETRIES.has(mesh.geometry)
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        corner[k]!.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld).applyMatrix4(toEye)
        box.expandByPoint(corner[k]!)
        far = Math.min(far, corner[k]!.z)
        near = Math.max(near, corner[k]!.z)
      }
      if (lens || aperture) continue
      cut(corner[0]!, corner[1]!)
      cut(corner[1]!, corner[2]!)
      cut(corner[2]!, corner[0]!)
    }
    const centre = box.getCenter(new THREE.Vector3())
    if (lens && Math.abs(centre.x) < OPTIC_ON_CENTRE) glass.push(centre)
  }
  const ahead = middle.filter((p) => p.z < -NEAREST)
  const highest = (points: THREE.Vector3[]): THREE.Vector3 | null => (points.length > 0 ? points.reduce((best, p) => (rise(p) > rise(best) ? p : best)) : null)
  return {
    // the eye looks down -z: the glass farthest from it is the optic's front lens
    glass: glass.length > 0 ? glass.reduce((best, centre) => (centre.z < best.z ? centre : best)) : null,
    farTop: highest(ahead.filter((p) => p.z <= (far + near) / 2)),
    anyTop: highest(ahead),
  }
}

/** The telescopic view on the screen, null with open sights or a dot. */
const scopeOf = (meshes: readonly THREE.Mesh[], camera: THREE.Camera): ScopeView | null => {
  const root = document.querySelector<HTMLElement>('[data-testid="optic-view"]')
  if (!root || !RETICLES[root.dataset['reticle'] as Reticle].telescopic) return null
  const svg = root.querySelector('svg')
  const point = new THREE.Vector3()
  let farthest = 0
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) farthest = Math.max(farthest, -mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z)
  }
  const { left, top, transform } = svg?.style ?? { left: '', top: '', transform: '' }
  return { drawn: (svg?.childElementCount ?? 0) > 0, centred: left === '50%' && top === '50%' && transform === 'translate(-50%,-50%)' && svg?.getAttribute('viewBox') === '-50 -50 100 100', farthest }
}

function aim(id: string): Aimed {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const renderer = stubRenderer()
  container.appendChild(renderer.domElement)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer, ui: false, arsenal, firstPersonArms: arms })
  rooms.push(room)
  let lensFov: number | null = null
  const module = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const attach = module.attach?.bind(module)
  if (!attach) throw new Error('the weapons module attaches to the room')
  module.attach = (host: ModuleHost) => {
    const own = host.setViewmodelFov?.bind(host)
    ;(host as { setViewmodelFov?: (fov: number | null) => void }).setViewmodelFov = (fov) => {
      lensFov = fov
      own?.(fov)
    }
    return attach(host)
  }
  expect(room.loadModule(module).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.camera.aspect = VIEW.width / VIEW.height
  room.camera.updateProjectionMatrix()
  room.setCameraMode('first')
  room.look([0, 1.7, 5], [0, 1.7, -11])
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true }))
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const restore = room.applyCamera()
  // the lens the first-person layer is drawn with
  const camera = room.camera.clone()
  camera.aspect = VIEW.width / VIEW.height
  if (lensFov !== null) camera.fov = lensFov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  restore()
  arms.root.updateMatrixWorld(true)
  const gun: THREE.Mesh[] = []
  room.scene.getObjectByName('weapon-viewmodel')?.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && gun.push(node as THREE.Mesh)))
  const seen = seenOf(gun, camera)
  const optic = seen.glass !== null
  const front = seen.glass ?? seen.farTop
  if (!front || !seen.anyTop) return { off: Infinity, over: Infinity, hiddenBy: Infinity, depth: 0, near: camera.near, optic, throughGlass: false, scope: null }
  const focal = VIEW.height / 2 / Math.tan((camera.fov * Math.PI) / 360)
  const world = front.clone().applyMatrix4(camera.matrixWorld)
  const screen = world.clone().project(camera)
  const off = Math.hypot((screen.x * VIEW.width) / 2, (screen.y * VIEW.height) / 2)
  const over = Math.tan(rise(seen.anyTop)) * focal
  // what the eye meets first on its way to the sight: a hand, an arm, or the optic it looks into
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
  const ray = new THREE.Raycaster(eye, world.clone().sub(eye).normalize())
  ray.layers.enableAll()
  const meshes = viewMeshes(room, arms.root)
  const scope = scopeOf(meshes, camera)
  // through a telescopic optic the camera draws from past the muzzle on: whether the eye is on its glass is still asked of the gun as it is held
  const hits = ray.intersectObjects(meshes, false).filter((hit) => scope || hit.distance > camera.near)
  const first = hits[0]
  const hiddenBy = first ? Math.max(0, world.distanceTo(eye) - first.distance - SEEN_WITHIN) : 0
  return { off, over, hiddenBy, depth: -front.z, near: camera.near, optic, throughGlass: hits.some((hit) => isGlass(hit.object)), scope }
}

describe('aimed in first person, the sights come to the eye: the front sight at the middle of the screen, in front of the near plane and seen', () => {
  it.skipIf(only.length > 0)('measures the guns that are aimed', () => expect(AIMED.length).toBeGreaterThan(60))
  it.each(AIMED)('%s', (id) => {
    const aimed = aim(id)
    expect(aimed.off, `${id}: the front sight is ${aimed.off.toFixed(1)} px off the middle of the screen`).toBeLessThan(MAX_OFF_CENTRE)
    if (!aimed.optic) expect(aimed.over, `${id}: the gun stands ${aimed.over.toFixed(1)} px over the line of its sights`).toBeLessThan(MAX_OVER_CENTRE)
    if (aimed.scope) {
      expect(aimed.scope.drawn, `${id}: the reticle is not on the screen`).toBe(true)
      expect(aimed.scope.centred, `${id}: the reticle is off the middle of the screen`).toBe(true)
      expect(aimed.scope.farthest, `${id}: a part of the gun or of the arms is drawn over the view through the optic`).toBeLessThan(aimed.near)
    } else expect(aimed.depth, `${id}: the front sight is behind the near plane`).toBeGreaterThan(aimed.near)
    // an optic is looked into (its open tube, through the glass): the eye's line goes through its glass; iron sights are seen over everything between them and the eye
    if (aimed.optic) expect(aimed.throughGlass, `${id}: the eye's line misses the optic's glass`).toBe(true)
    else expect(aimed.hiddenBy, `${id}: something is ${(aimed.hiddenBy * 100).toFixed(1)} cm in front of the front sight`).toBe(0)
  }, 120_000)
})

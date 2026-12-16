/**
 * A bladed tool is carried and swung edge first (owner, 2026-12-08, armas-brancas-pegada/repouso-lado.jpg: the axe was carried with its edge toward the body, in one hand and in two).
 * A person carries an axe, a machete or a knife with the edge facing away from the body, ahead, and a blow lands with the edge leading. The edge is the one the item model draws
 * (`WeaponItemModel.edge`, in the model's own frame), followed into the world through the drawn model: nothing here takes the kit's +z on trust.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { itemModels } from '@adatechnology/game-items-three'
import { MELEE_FAMILIES, MELEE_GRIPS, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { buildItemWeaponModel, defaultWeaponProps } from '../src/weapon-item-model'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** The melee weapons with an edge, and those without one (a club, a hammer, a pan, a pickaxe's two points): every weapon of a family of blows is one or the other. */
const EDGED = ['knife', 'tactical_knife', 'kabar', 'meat_cleaver', 'machete', 'hatchet', 'sickle', 'axe', 'katana']
const BLUNT = ['hammer', 'police_baton', 'cast_iron_skillet', 'baseball_bat', 'nail_bat', 'iron_pipe', 'crowbar', 'sledgehammer', 'pickaxe']
/** Ahead of the body at least this much: the cosine of 60 degrees. */
const AHEAD = 0.5

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The model of the tool in the hand that draws it. */
const toolInHand = (room: TestRoom, id: string): THREE.Object3D => {
  const found: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand' || !node.visible) return
    const model = node.getObjectByName(id)
    if (model) found.push(model)
  })
  expect(found.length, `${id} is in a hand`).toBe(1)
  return found[0]!
}

/**
 * The way the edge faces in the world: the item model's own edge (`WeaponItemModel.edge`), through the item's root as drawn; a curved blade's, the side of its curve it is drawn to
 * (+z of the drawn weapon, which `the side of a curved blade` checks against the model's own curve).
 */
const edgeWay = (model: THREE.Object3D, id: string): THREE.Vector3 => {
  const edge = defaultWeaponProps().get(id)?.edge
  expect(edge, `${id} says where its edge is`).toBeDefined()
  if (typeof edge === 'string') return new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion())).normalize()
  const root = model.children[0]!
  root.updateWorldMatrix(true, false)
  return new THREE.Vector3(...edge!).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).normalize()
}

/** The outline of the head half of a drawn weapon, slice by slice along its length: the farthest out each slice reaches toward +z and toward -z. */
const outlineOf = (model: THREE.Object3D, slices: number): { high: number[]; low: number[] } => {
  model.updateMatrixWorld(true)
  const toModel = model.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  const points: THREE.Vector3[] = []
  model.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    const matrix = toModel.clone().multiply(mesh.matrixWorld)
    const index = mesh.geometry.getIndex()
    const corners = index ? index.count : position.count
    const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(corner) : corner).applyMatrix4(matrix)
    // along the edges of the triangles: a blade cut from a few corners has none in most slices
    for (let face = 0; face + 2 < corners; face += 3) {
      for (let side = 0; side < 3; side++) {
        const [from, to] = [at(face + side), at(face + ((side + 1) % 3))]
        for (let step = 0; step <= 12; step++) {
          const point = from.clone().lerp(to, step / 12)
          box.expandByPoint(point)
          points.push(point)
        }
      }
    }
  })
  const from = (box.min.x + box.max.x) / 2
  const high = new Array<number>(slices).fill(-Infinity)
  const low = new Array<number>(slices).fill(Infinity)
  for (const point of points) {
    const slice = Math.min(slices - 1, Math.floor(((point.x - from) / (box.max.x - from)) * slices))
    if (slice < 0) continue
    high[slice] = Math.max(high[slice]!, point.z)
    low[slice] = Math.min(low[slice]!, point.z)
  }
  return { high, low }
}

/** How far the middle of an outline stands out past the straight line between its ends (toward +z). */
const sagitta = (line: number[]): number => {
  const filled = line.map((z, slice) => [slice, z] as const).filter(([, z]) => Number.isFinite(z))
  const [first, firstZ] = filled[0]!
  const [last, lastZ] = filled[filled.length - 1]!
  const inner = filled.slice(1, -1)
  return inner.reduce((sum, [slice, z]) => sum + z - firstZ - ((lastZ - firstZ) * (slice - first)) / (last - first), 0) / inner.length
}

const roomFor = (camera: 'first' | 'third', hand: 'R' | 'L'): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  // the body looks down -z
  room.look([0, 1.7, 5], [0, 1.7, -11])
  return room
}

/** The ways a weapon can be held: one made for one hand only in it, any other in one or two by the player's choice (`canChangeMeleeHands`). */
const handsOf = (id: string): Array<1 | 2> => ((MELEE_GRIPS[id]?.hands ?? 'one') === 'one' ? [1] : [1, 2])

const fmt = (v: THREE.Vector3): string => v.toArray().map((value) => value.toFixed(2)).join(', ')

describe('every melee weapon is edged or blunt', () => {
  it('the families of blows have no weapon left out', () => {
    const all = MELEE_FAMILIES.flatMap((family) => family.weapons)
    for (const id of all) expect(EDGED.includes(id) || BLUNT.includes(id), `${id}: edged or blunt`).toBe(true)
  })
  it.each(EDGED)('%s: its item model says where the edge is', (id) => {
    expect(defaultWeaponProps().get(id)?.edge, id).toBeDefined()
  })
})

describe('an edge drawn across the haft is the side of the head farthest from it', () => {
  // an axe's bit, a cleaver's blade, a hatchet's bit stand out to one side of the haft: the edge is on that side, and the weapon is drawn with it toward +z
  for (const id of ['axe', 'meat_cleaver', 'hatchet']) {
    it(id, () => {
      const model = buildItemWeaponModel(THREE, { id }, itemModels)!
      model.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(model)
      const middle = (box.min.x + box.max.x) / 2
      const handle = model.getObjectByName('handle')!.position
      let far = 0
      const point = new THREE.Vector3()
      model.traverse((node) => {
        const mesh = node as THREE.Mesh
        const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
        if (!position) return
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
          if (point.x > middle && Math.abs(point.z - handle.z) > Math.abs(far)) far = point.z - handle.z
        }
      })
      expect(far, `${id}: the far side of the head from the haft`).toBeGreaterThan(0)
      const edge = edgeWay(model, id)
      expect(edge.z, `${id}: the declared edge, drawn ${fmt(edge)}`).toBeGreaterThan(0.99)
    })
  }
})

describe('a bladed tool at rest faces its edge ahead, away from the body', () => {
  for (const camera of ['third', 'first'] as const) {
    for (const hand of ['R', 'L'] as const) {
      for (const id of EDGED) {
        for (const hands of handsOf(id)) {
          it(`${camera} person, ${hand === 'R' ? 'right' : 'left'}-handed, ${id} in ${hands} hand${hands === 2 ? 's' : ''}`, () => {
            const room = roomFor(camera, hand)
            room.setTool(id)
            expect(room.tool.setHands(hands)).toBe(hands)
            for (let frame = 0; frame < 90; frame++) room.update(1 / 60)
            const edge = edgeWay(toolInHand(room, id), id)
            // ahead: the body's -z in the third person, the eye's forward in the first
            const ahead = camera === 'third' ? new THREE.Vector3(0, 0, -1) : room.camera.getWorldDirection(new THREE.Vector3())
            if (process.env.EDGE_REPORT) console.log(`EDGE rest ${camera} ${hand} ${id} ${hands} ${edge.dot(ahead).toFixed(2)} ${fmt(edge)}`)
            expect(edge.dot(ahead), `${id}: the edge faces ${fmt(edge)}`).toBeGreaterThan(AHEAD)
          }, 60000)
        }
      }
    }
  }
})

describe('a blow lands edge first', () => {
  for (const camera of ['third', 'first'] as const) {
    for (const hand of ['R', 'L'] as const) {
      for (const id of EDGED) {
        for (const hands of handsOf(id)) {
          it(`${camera} person, ${hand === 'R' ? 'right' : 'left'}-handed, ${id} in ${hands} hand${hands === 2 ? 's' : ''}: through the strike the edge leads`, () => {
            const room = roomFor(camera, hand)
            room.setTool(id)
            expect(room.tool.setHands(hands)).toBe(hands)
            for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
            // the middle of the head (the outer quarter of the length), in the world, frame after frame of the first blow (a cut; a knife's second is a thrust, point first)
            const model = toolInHand(room, id)
            const local = new THREE.Box3()
            model.updateWorldMatrix(true, true)
            const toLocal = model.matrixWorld.clone().invert()
            model.traverse((node) => {
              const mesh = node as THREE.Mesh
              if (!mesh.isMesh) return
              mesh.geometry.computeBoundingBox()
              local.union(mesh.geometry.boundingBox!.clone().applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld)))
            })
            local.min.x = local.max.x - (local.max.x - local.min.x) * 0.25
            const headLocal = local.getCenter(new THREE.Vector3())
            const head = (): THREE.Vector3 => {
              model.updateWorldMatrix(true, false)
              return headLocal.clone().applyMatrix4(model.matrixWorld)
            }
            // the strike of the first blow, from the clip's strike phase to its impact (`ATTACK_CLIPS` events): the way the head goes as it meets what it cuts
            const blow = meleeFamilyOf(id)!.blows[0]!
            const events = ATTACK_CLIPS.find((clip) => clip.id === blow.clip)!.events ?? []
            const strikeAt = events.find((event) => event.type === 'phase' && (event.data as { label?: string } | undefined)?.label === 'attack_clip.phase.strike')!.t
            const impactAt = events.find((event) => event.type === 'impact')!.t
            room.use()
            let from: THREE.Vector3 | null = null
            let to: THREE.Vector3 | null = null
            let edge = new THREE.Vector3()
            for (let frame = 1; frame <= Math.ceil(impactAt * 60); frame++) {
              room.update(1 / 60)
              if (!from && frame >= Math.round(strikeAt * 60)) from = head()
              if (frame === Math.ceil(impactAt * 60)) {
                to = head()
                edge = edgeWay(model, id)
              }
            }
            const way = to!.clone().sub(from!)
            const speed = way.length() / (Math.ceil(impactAt * 60) / 60 - Math.round(strikeAt * 60) / 60)
            way.normalize()
            const lead = edge.dot(way)
            if (process.env.EDGE_REPORT) console.log(`EDGE blow ${camera} ${hand} ${id} ${hands} ${lead.toFixed(2)} speed ${speed.toFixed(1)} m/s edge ${fmt(edge)} way ${fmt(way)}`)
            expect(speed, `${id}: the head moves`).toBeGreaterThan(1)
            expect(lead, `${id}: the edge ${fmt(edge)} against the way the head goes ${fmt(way)}`).toBeGreaterThan(AHEAD)
          }, 60000)
        }
      }
    }
  }
})

describe('the side of a curved blade', () => {
  // a katana's edge is on the outside of its curve, its spine on the inside, the point turning toward the spine; a machete's belly bulges on the edge side past a nearly straight spine
  for (const id of ['katana', 'machete']) {
    it(`${id}: the edge is drawn on the outside of the curve`, () => {
      const { high, low } = outlineOf(buildItemWeaponModel(THREE, { id }, itemModels)!, 10)
      // the edge side (+z) bulges out past its chord more than the other side does past its own
      expect(sagitta(high), `${id}: the edge side's outline bulges out ${sagitta(high).toFixed(3)}, the spine side's ${(-sagitta(low)).toFixed(3)}`).toBeGreaterThan(-sagitta(low))
    })
  }
  // a sickle's edge is on the inside of its hook: from the line of its handle the hook curls toward the edge side
  it('sickle: the edge is drawn on the inside of the hook', () => {
    const model = buildItemWeaponModel(THREE, { id: 'sickle' }, itemModels)!
    model.updateMatrixWorld(true)
    // where the hand closes on the handle (`holdOfProp`'s mark)
    const handle = model.getObjectByName('handle')!.getWorldPosition(new THREE.Vector3())
    const { high, low } = outlineOf(model, 8)
    const middle = high.map((z, slice) => (z + low[slice]!) / 2).filter((z) => Number.isFinite(z))
    const hook = middle.reduce((sum, z) => sum + z, 0) / middle.length
    expect(hook, `the hook's middle ${hook.toFixed(3)} past the handle's ${handle.z.toFixed(3)}`).toBeGreaterThan(handle.z)
  })
})

// the weapon models are built once here only to check every edged tool has one
describe('the edged tools have item models', () => {
  it.each(EDGED)('%s', (id) => expect(buildItemWeaponModel(THREE, { id }, itemModels), id).toBeDefined())
})

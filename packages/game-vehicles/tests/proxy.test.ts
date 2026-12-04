import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible, MAX_PROXY_BOXES, vehicleProxy } from '../src'
import type { LocalBox, PartRole } from '../src'
import { makeKit } from './helpers/kit'

const part = (role: PartRole, center: [number, number, number], size: [number, number, number]): { role: PartRole; box: LocalBox } => ({ role, box: { center, size } })

const range = (box: LocalBox, k: number): [number, number] => [box.center[k]! - box.size[k]! / 2, box.center[k]! + box.size[k]! / 2]

/** Points over every part box, 0.2 m apart and on its faces, as drawn vertices: the boxes of the proxy then are the boxes of the parts gathered. */
function drawBoxes(builder: ReturnType<typeof vehicleProxy>, parts: ReadonlyArray<{ box: LocalBox }>): void {
  const along = (box: LocalBox, k: number): number[] => {
    const [from, to] = range(box, k)
    const steps = Math.max(1, Math.ceil((to - from) / 0.2))
    return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
  }
  for (const { box } of parts) for (const x of along(box, 0)) for (const y of along(box, 1)) for (const z of along(box, 2)) builder.add(x, y, z)
}

describe('vehicleProxy', () => {
  // a sedan: nose, cabin, tail; four wheels
  const sedan = [
    part('frame', [0, 0.35, 0], [4.4, 0.2, 1.7]),
    part('hood', [1.6, 0.75, 0], [1.2, 0.1, 1.6]),
    part('lid', [-1.8, 0.8, 0], [0.8, 0.1, 1.6]),
    part('panel', [0, 0.6, 0], [4.4, 0.6, 1.8]),
    part('roof', [0, 1.4, 0], [1.2, 0.05, 1.4]),
    part('glass', [0.8, 1.15, 0], [0.4, 0.5, 1.4]),
    part('glass', [-0.8, 1.15, 0], [0.4, 0.5, 1.4]),
    part('tyre', [1.4, 0.32, 0.8], [0.64, 0.64, 0.22]),
    part('tyre', [1.4, 0.32, -0.8], [0.64, 0.64, 0.22]),
    part('tyre', [-1.4, 0.32, 0.8], [0.64, 0.64, 0.22]),
    part('tyre', [-1.4, 0.32, -0.8], [0.64, 0.64, 0.22]),
  ]

  it('cuts the body at the ends of the cabin and keeps each wheel apart: the nose is low, the cabin high', () => {
    const builder = vehicleProxy(sedan)
    drawBoxes(builder, sedan)
    const boxes = builder.boxes()
    expect(boxes).toHaveLength(7)
    const [nose, cabin, tail] = [...boxes.slice(0, 3)].sort((a, b) => b.center[0] - a.center[0])
    // the cuts are at the cabin's ends: what is drawn on a cut goes to the slab behind it
    expect(range(cabin!, 0)[0]).toBeGreaterThan(-1)
    expect(range(cabin!, 0)[1]).toBeCloseTo(1, 9)
    expect(range(nose!, 0)[0]).toBeGreaterThan(1)
    expect(range(tail!, 0)[1]).toBeCloseTo(-1, 9)
    expect(range(cabin!, 1)[1]).toBeCloseTo(1.425, 9)
    expect(range(nose!, 1)[1]).toBeCloseTo(0.9, 9)
    // the wheels: from the ground, under the body's lowest part too
    for (const wheel of boxes.slice(3)) expect(range(wheel, 1)[0]).toBeCloseTo(0, 9)
  })

  it('a vertex past the body (a gun barrel) goes to the slab at that end, and only drawn space makes a box', () => {
    const builder = vehicleProxy(sedan.slice(0, 7))
    drawBoxes(builder, sedan.slice(0, 7))
    builder.add(4, 1, 0)
    const boxes = builder.boxes()
    expect(boxes).toHaveLength(3)
    const nose = boxes.reduce((a, b) => (a.center[0] > b.center[0] ? a : b))
    expect(range(nose, 0)[1]).toBe(4)
  })

  it('wheels close on one side are one box (a tandem axle); a long body is cut every 2 m; never more than the cap', () => {
    const truck = [part('frame', [0, 0.8, 0], [9, 1.2, 2.4]), part('glass', [3.9, 1.8, 0], [0.4, 0.8, 2])]
    for (const x of [3.5, -2.2, -3.4]) for (const z of [1.1, -1.1]) truck.push(part('tyre', [x, 0.5, z], [1, 1, 0.3]))
    const builder = vehicleProxy(truck)
    drawBoxes(builder, truck)
    const boxes = builder.boxes()
    // 8.2 m from the tail to the cabin glass, 0.4 m of cabin and 0.4 m of nose: 5 + 1 + 1 slabs; the front wheels 2 boxes and the tandem 2
    expect(boxes.filter((box) => box.size[1] > 1.1)).toHaveLength(7)
    expect(boxes).toHaveLength(11)
    for (const box of boxes) expect(box.size[0]).toBeLessThanOrEqual(2.4)

    const bus = [part('frame', [0, 1.5, 0], [30, 3, 2.5]), part('roof', [0, 3, 0], [30, 0.1, 2.5])]
    const long = vehicleProxy(bus)
    drawBoxes(long, bus)
    expect(long.boxes()).toHaveLength(MAX_PROXY_BOXES)
  })
})

describe('the proxy of a built vehicle (`DestructibleImpl.proxy`)', () => {
  /** How far (m) the drawn vertex furthest out of the boxes stands out of them, every box turned into `frame` and the vertices read now. */
  function worstOut(d: ReturnType<typeof createVehicleDestructible>, frame: THREE.Object3D): number {
    const boxes = d.proxy!()!
    frame.updateMatrixWorld(true)
    const toFrame = frame.matrixWorld.clone().invert()
    const v = new THREE.Vector3()
    const local = new THREE.Vector3()
    let worst = -Infinity
    d.vehicle.vehicle.traverse((o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || o.userData.noSurfaceRay) return
      for (let q: THREE.Object3D | null = o; q && q !== d.vehicle.vehicle; q = q.parent) if (!q.visible || q.userData.decal || q.userData.ghost) return
      const position = mesh.geometry.attributes.position!
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(toFrame)
        let inside = -Infinity
        for (const box of boxes) {
          local.set(v.x - box.center[0], v.y - box.center[1], v.z - box.center[2]).applyQuaternion(new THREE.Quaternion(...box.rotation).invert())
          inside = Math.max(inside, Math.min(box.half[0] - Math.abs(local.x), box.half[1] - Math.abs(local.y), box.half[2] - Math.abs(local.z)))
        }
        worst = Math.max(worst, -inside)
      }
    })
    return worst
  }

  it('is the same array while the vehicle stands still in its frame, and follows it when it turns over or sinks in it', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    item.root.position.set(3, 0, -2)
    item.root.rotation.y = 0.7
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_1', frame: item.root })
    const built = d.proxy!()
    expect(built?.length).toBeGreaterThan(0)
    expect(d.proxy!()).toBe(built)
    expect(worstOut(d, item.root)).toBeLessThanOrEqual(1e-4)
    // on its roof and a little lower, as a rollover leaves it; and tilted on a lost wheel
    d.vehicle.vehicle.rotation.x = Math.PI
    d.vehicle.vehicle.position.y += 1.4
    const rolled = d.proxy!()
    expect(rolled).not.toBe(built)
    expect(d.proxy!()).toBe(rolled)
    expect(worstOut(d, item.root)).toBeLessThanOrEqual(1e-4)
    d.vehicle.vehicle.rotation.set(0.25, 0, -0.2)
    expect(worstOut(d, item.root)).toBeLessThanOrEqual(1e-4)
    // the frame moving with it changes nothing in the frame
    item.root.position.x += 5
    expect(d.proxy!()).toBe(d.proxy!())
  })
})

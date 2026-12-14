/**
 * A door has edges: a band that follows the skin all round closes it to its card and hides where the cut followed the triangles of the shell; the
 * same band, in the same paint as on a real car, lines the opening. Made in pieces (`startDoorEdges`): the scan of the car one mesh at a time, the
 * rays one side of the door at a time, then the band; `doorEdges` makes them all at once.
 */
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial, Object3D, Vector3 } from '../three-types'
import type { BuildContext, SceneNode, Three } from '../types'
import type { DamageZone } from '../api'
import { buildEdgeProbe } from './edge-probe'

type Obj = Mesh<BufferGeometry, MeshStandardMaterial> & SceneNode

/** The inside of a door: how deep the card sits behind its skin, metres. */
export const DOOR_DEPTH = 0.07
/** How far from the door's own plane a hit still counts as its skin, metres. */
export const DOOR_EDGE_REACH = 0.08
/** Pieces per side of the loop the band follows. */
export const DOOR_EDGE_PIECES = 8
/** How far up a point of the edge over no skin climbs a try, metres. */
export const DOOR_EDGE_CLIMB = 0.01
/** The card's grey, and the lightness under which a surface is the dark liner of an arch. */
export const DOOR_CARD_COLOR = '#3b3e42'
export const DOOR_LINER_DARK = 0.15

/** What the edges need of the car's visuals. */
export interface DoorEdgeHost {
  readonly THREE: Three
  readonly c: BuildContext
  paint(): MeshStandardMaterial
  makeMaterial(color: string, opts: { roughness: number }): Material
}

/** The pieces of one door's edges, run in order: every `scan`, every `rays(side)` (0 to 3), then `finish`. */
export interface DoorEdgeJob {
  /** The meshes to scan, as they stood when the job started. */
  readonly targets: readonly Object3D[]
  /** Scans a target, or its triangles `from`..`to` (the pieces of a target in order). */
  scan(target: Object3D, from?: number, to?: number): void
  rays(side: number): void
  finish(): void
}

export const DOOR_EDGE_SIDES = 4

export function doorEdges(host: DoorEdgeHost, piv: Object3D, z: DamageZone, y1: number, closed: boolean): void {
  const job = startDoorEdges(host, piv, z, y1, closed)
  for (const target of job.targets) job.scan(target)
  for (let side = 0; side < DOOR_EDGE_SIDES; side++) job.rays(side)
  job.finish()
}

export function startDoorEdges(host: DoorEdgeHost, piv: Object3D, z: DamageZone, y1: number, closed: boolean): DoorEdgeJob {
  const { THREE, c } = host
  const B = z.box
  const side = z.side < 0 ? -1 : 1
  const flat = piv.position.z - side * 0.016
  const x0 = B.x0 + 0.03
  const x1 = B.x1 - 0.03
  const y0 = B.y0 + Math.min(0.08, (B.y1 - B.y0) * 0.1)
  const loop: Array<[number, number]> = []
  const run = (ax: number, ay: number, bx: number, by: number): void => {
    for (let i = 0; i < DOOR_EDGE_PIECES; i++) loop.push([ax + ((bx - ax) * i) / DOOR_EDGE_PIECES, ay + ((by - ay) * i) / DOOR_EDGE_PIECES])
  }
  run(x0, y0, x1, y0)
  run(x1, y0, x1, y1)
  run(x1, y1, x0, y1)
  run(x0, y1, x0, y0)
  // a point of the edge over no skin (the wheel opening a rear door wraps: the probe finds the tyre or the arch's liner) climbs to where the
  // skin starts above it, so the band follows the arch instead of standing across the wheel
  const wheels = new Set<unknown>(c.wheels)
  const onWheel = (o: Obj | null): boolean => {
    for (let q = o; q && q !== c.vehicle; q = q.parent as Obj | null) if (wheels.has(q)) return true
    return false
  }
  // the probe of the impact kit (`probe`), hit for hit, with the car walked once for the whole edge instead of once per point: the meshes a probe
  // may stop on (shown, no mark, no ghost) are the car's as the job starts; one thrown off since is left out of the rays
  c.root.updateMatrixWorld(true)
  const targets: Object3D[] = [c.vehicle]
  const gather = (o: Object3D): void => {
    if (!o.visible || o.userData.decal || o.userData.ghost) return
    targets.push(o)
    for (const child of o.children) gather(child)
  }
  for (const child of c.vehicle.children) gather(child)
  const downOf = (): Vector3 => new THREE.Vector3(0, 0, -side).transformDirection(c.vehicle.matrixWorld)
  const rect = { x0, x1, y0, y1, start: side * (Math.max(Math.abs(B.z0), Math.abs(B.z1)) + 1), far: 3 }
  const built = buildEdgeProbe(THREE, c.vehicle.matrixWorld.clone(), downOf(), rect)
  const onCar = (o: Object3D): boolean => {
    for (let q: Object3D | null = o; q; q = q.parent) if (q === c.vehicle) return true
    return false
  }
  const heights: number[] = new Array<number>(loop.length).fill(flat)
  const job: DoorEdgeJob = {
    targets,
    scan: (target, from, to) => built.add(target, from, to),
    rays(part) {
      c.root.updateMatrixWorld(true)
      const toWorld = c.vehicle.matrixWorld
      const toVehicle = new THREE.Matrix4().copy(toWorld).invert()
      const probe = built.probe(targets.filter(onCar), toWorld, downOf())
      // the skin's height at a point: null where the probe finds no skin near the door's plane, NaN where it finds the wheel or the arch's dark liner
      const skinAt = (x: number, y: number): number | null => {
        const hit = probe(x, y)
        if (!hit) return null
        const obj = hit.object as Obj
        const at = hit.point.clone().applyMatrix4(toVehicle).z
        // a ray through an opening reaches the other side of the car: what stands there (its skin, cut by a door torn off it or not yet, burnt dark or not) is no skin of this door
        if (side * at < 0) return null
        const dark = (obj.material?.color?.getHSL({ h: 0, s: 0, l: 0 }).l ?? 1) < DOOR_LINER_DARK
        if (onWheel(obj) || (dark && !obj.userData.doorShell)) return Number.NaN
        return Math.abs(at - flat) < DOOR_EDGE_REACH ? at : null
      }
      const per = loop.length / DOOR_EDGE_SIDES
      for (let i = part * per; i < (part + 1) * per; i++) {
        const point = loop[i]!
        const [x, y] = point
        heights[i] = flat
        for (let up = y; up <= y1; up += DOOR_EDGE_CLIMB) {
          const at = skinAt(x, up)
          if (at != null && Number.isNaN(at)) continue
          point[1] = up
          // a probe that misses the door (it found a fender or the hull behind a strongly curved side) keeps the edge on the door's own plane
          heights[i] = at ?? flat
          break
        }
      }
    },
    finish() {
      const band = (lift: number, path: number[], closedLoop: boolean): BufferGeometry => {
        const position: number[] = []
        const index: number[] = []
        path.forEach((at, i) => {
          const [x, y] = loop[at]!
          position.push(x, y, heights[at]! + side * lift, x, y, heights[at]! + side * (lift - DOOR_DEPTH))
          if (!closedLoop && i === path.length - 1) return
          const a = i * 2
          const b = ((i + 1) % path.length) * 2
          index.push(a, a + 1, b, b, a + 1, b + 1)
        })
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setIndex(index)
        g.computeVertexNormals()
        return g
      }
      const paint = host.paint().clone()
      paint.side = THREE.DoubleSide
      // the inside of the door: one smooth panel inside the band, in the trim's grey, instead of a copy of the skin whose cut edge shows as teeth
      const cardPosition: number[] = []
      const mid = loop.reduce((acc, [x, y], i) => [acc[0]! + x, acc[1]! + y, acc[2]! + heights[i]!], [0, 0, 0]).map((v) => v / loop.length)
      const cardZ = (at: number): number => at - side * DOOR_DEPTH
      loop.forEach(([x, y], i) => {
        const j = (i + 1) % loop.length
        cardPosition.push(mid[0]!, mid[1]!, cardZ(mid[2]!), x, y, cardZ(heights[i]!), loop[j]![0], loop[j]![1], cardZ(heights[j]!))
      })
      const cardGeometry = new THREE.BufferGeometry()
      cardGeometry.setAttribute('position', new THREE.Float32BufferAttribute(cardPosition, 3))
      cardGeometry.computeVertexNormals()
      const cardMaterial = host.makeMaterial(DOOR_CARD_COLOR, { roughness: 0.85 }).clone()
      cardMaterial.side = THREE.DoubleSide
      const card = new THREE.Mesh(cardGeometry, cardMaterial)
      const all = loop.map((_, i) => i)
      // the opening is lined up its sides and along its sill; over the door's top it goes on up to the roof, so a band there would be a bar across it
      const top = 2 * DOOR_EDGE_PIECES
      const sides = [...all.slice(3 * DOOR_EDGE_PIECES), ...all.slice(0, top + 1)]
      const edges = new THREE.Mesh(band(0.002, all, true), paint)
      const lining = new THREE.Mesh(band(0.002, sides, false), paint)
      // a skin already closed into a door with depth (shellOf) needs no card or band of its own: they would stand inside it, short of its edge
      const onDoor = closed ? [] : [card, edges]
      c.root.updateMatrixWorld(true)
      for (const m of [...onDoor, lining]) {
        m.userData.noFollow = true
        m.castShadow = false
        c.vehicle.add(m)
      }
      for (const m of onDoor) piv.attach(m)
    },
  }
  return job
}

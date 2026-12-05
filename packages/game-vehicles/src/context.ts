import type { BufferGeometry, ColorRepresentation, Group, Material, Mesh, MeshStandardMaterial, Object3D, Vector3 } from './three-types'

import { markKitOrigin } from '@adatechnology/game-contracts'
import type { DoorOpening, SeatSpace, SustainedFires } from '@adatechnology/game-contracts'

import type { RawSeatEntry } from './cabin-space'
import type { WheelHousing } from './body'

import type { MaterialOptions, TextTextureOptions } from './materials'
import type { GlassQuad } from './glass'
import type { ZoneDef } from './zone-derive'
import type { FlyingPiece, RollState, VehicleEmitter, VehicleLamp, VehiclePart, VehicleSpin } from './api'
import type { Kit } from './types'
import type { StrayLamp } from './stray-lamps'
import type { ZoneBoxInput } from './zone-core'
import { clamp, rng } from './util'

/** A part's label: a text, or `{ key }` (the text of `parts.<key>`), or `{ key, label }` (the given text, keeping the key). */
export type LabelArgument = string | { key?: string; label?: string }

/** Where a builder puts a new mesh: its parent (default `c.vehicle`). */
interface ParentOption {
  parent?: Object3D | null
}

/** Tells one vehicle's lasting fires from another's in the host's effects world. */
let contextSeq = 0

export function installContext(kit: Kit) {
  const THREE = kit.THREE
  const V3 = THREE.Vector3
  const PI = Math.PI
  const I = kit._
  const { makeMaterial, DOUBLE_SIDE, MATERIALS, crease, mergeGeometries, paintColor, roundedBoxGeometry, subdivide, taper, textTexture } = I

  /**
   * Normalises a label argument. A plain string is used as given; `{ key }` takes the text from the locale (`parts.<key>`);
   * `{ key, label }` uses the given text but keeps the key, which the zone derivation uses to recognise the part.
   */
  function resolveLabel(l: LabelArgument): { label: string; key?: string } {
    if (l && typeof l === 'object') return { key: l.key, label: l.label != null ? l.label : kit.t('parts.' + l.key) }
    return { label: l }
  }
  kit.resolveLabel = resolveLabel
  I.resolveLabel = resolveLabel

  /* ================= build context ================= */
  /** The object every vehicle builder receives. Axes: +x front, +y up, +z right (driver at negative z), ground at y = 0, metres. */
  class BuildContext {
    [key: string]: any
    declare root: Group
    declare vehicle: Group
    declare effects: Group
    declare state: string
    declare glass: Mesh[]
    declare deform: Mesh[]
    declare wheels: Object3D[]
    declare parts: VehiclePart[]
    declare lights: VehicleLamp[]
    declare strayLamps: StrayLamp[] | undefined
    declare spin: VehicleSpin[]
    declare emitters: VehicleEmitter[]
    declare log: unknown[]
    declare paints: Set<Material>
    declare seatTops: { x: number; y: number; z: number; w: number; l: number }[]
    /** The wheel housings the body drew (`kit.shell`), in the vehicle's frame: what a seat drawn after must keep clear of. */
    declare wheelHousings: WheelHousing[]
    declare _seatsCache: SeatSpace[] | null
    declare _doorsCache: DoorOpening[] | null
    declare _rawSeats: RawSeatEntry[]
    declare _explicitSeats: SeatSpace[]
    declare _explicitDoors: DoorOpening[]
    declare _noCabinRayObjs: Set<Object3D>
    declare flipped: boolean
    /** The engine is running: the exhaust smokes only then. The kit builds a vehicle idling (its showcase, and what the teams' records hold); a vehicle placed in a world (`createVehicleDestructible`) is parked until who drives it says the engine runs. */
    declare engineRunning: boolean
    declare rollState: RollState | null
    declare quads: GlassQuad[]
    declare zoneDefs: ZoneDef[]
    declare flying?: FlyingPiece[]
    /** How far each wheel drops when the zones are applied (flat tyre, broken rim), to settle the body on them. */
    declare zoneDrops: { x: number; z: number; d: number }[]
    declare time: number
    declare rand: () => number
    /** One lasting SDK fire per burning emitter (`emitter-fires.ts`), and one per burning part that flew off. */
    declare emitterFires?: SustainedFires
    declare trailFires?: SustainedFires
    declare readonly fireId: number
    constructor(state: string, seed?: number) {
      this.fireId = ++contextSeq
      this.root = new THREE.Group()
      this.vehicle = new THREE.Group()
      this.effects = new THREE.Group()
      this.root.add(this.vehicle)
      this.root.add(this.effects)
      // the vehicle is a piece of the kit; its effects (smoke, fire, sparks) are drawn by it too
      markKitOrigin(this.root, { owner: 'game-vehicles', kind: 'vehicle' })
      this.state = state
      this.glass = []
      this.quads = []
      this.deform = []
      this.wheels = []
      this.parts = []
      this.spin = []
      this.lights = []
      this.fluids = []
      this.meta = {}
      this.log = []
      this.paints = new Set()
      this.zoneDefs = []
      this.particles = []
      this.emitters = []
      this.seatTops = []
      this.wheelHousings = []
      this._seatsCache = null
      this._doorsCache = null
      this._rawSeats = []
      this._explicitSeats = []
      this._explicitDoors = []
      this._noCabinRayObjs = new Set()
      this.hood = null
      this.rollState = null
      this.flipped = false
      this.engineRunning = true
      this.time = 0
      this.rand = rng(seed || 7)
    }
    add(geo: BufferGeometry, mat: Material | Material[], x?: number, y?: number, z?: number, parent?: Object3D | null): Mesh {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x || 0, y || 0, z || 0)
      m.castShadow = true
      m.receiveShadow = true
      ;(parent || this.vehicle).add(m)
      return m
    }
    /** Paint material; `meta.matte` (or `o.matte`) gives a matte finish to everything, including parts created later (damage, hood). */
    paint(hex: ColorRepresentation, o?: MaterialOptions & { matte?: boolean }): MeshStandardMaterial {
      o = Object.assign({}, o || {})
      const matte = o.matte != null ? o.matte : this.meta.matte
      delete o.matte
      const base = matte
        ? { roughness: this.state === 'damaged' ? 0.92 : 0.82, metalness: 0.08, side: DOUBLE_SIDE }
        : { roughness: this.state === 'damaged' ? 0.75 : 0.42, metalness: 0.3, side: DOUBLE_SIDE }
      const pm = makeMaterial(paintColor(hex, this.state), Object.assign(base, o))
      this.paints.add(pm)
      return pm
    }
    roundBox(w: number, h: number, d: number, r: number, mat: Material | Material[], x?: number, y?: number, z?: number, o?: ParentOption & { taper?: Parameters<typeof taper>[1]; sub?: number; def?: boolean; rot?: readonly number[] }): Mesh {
      o = o || {}
      let geo: BufferGeometry = roundedBoxGeometry(w, h, d, r)
      if (o.taper) taper(geo, o.taper)
      if (o.sub) geo = crease(subdivide(geo, o.sub), 40)
      else if (o.def) geo = crease(geo.toNonIndexed(), 50)
      const m = this.add(geo, mat, x, y, z, o.parent)
      if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2])
      if (o.def) this.deform.push(m)
      return m
    }
    cylinder(r1: number, r2: number, h: number, mat: Material | Material[], x?: number, y?: number, z?: number, axis?: string | null, o?: ParentOption & { seg?: number; open?: boolean }): Mesh {
      o = o || {}
      const m = this.add(new THREE.CylinderGeometry(r1, r2, h, o.seg || 20, 1, !!o.open), mat, x, y, z, o.parent)
      if (axis === 'x') m.rotation.z = -PI / 2
      else if (axis === 'z') m.rotation.x = PI / 2
      return m
    }
    sphere(r: number, mat: Material | Material[], x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number, o?: ParentOption & { ws?: number; hs?: number; tl?: number }): Mesh {
      o = o || {}
      const m = this.add(new THREE.SphereGeometry(r, o.ws || 18, o.hs || 12, 0, PI * 2, 0, o.tl || PI), mat, x, y, z, o.parent)
      m.scale.set(sx || 1, sy || 1, sz || 1)
      return m
    }
    rod(a: Vector3, b: Vector3, r: number, mat: Material | Material[], o?: ParentOption & { r2?: number; seg?: number }): Mesh {
      o = o || {}
      const len = a.distanceTo(b)
      const m = this.add(
        new THREE.CylinderGeometry(r, o.r2 == null ? r : o.r2, len, o.seg || 10),
        mat,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        (a.z + b.z) / 2,
        o.parent,
      )
      m.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3().subVectors(b, a).normalize())
      return m
    }
    tube(pts: readonly (Vector3 | readonly number[])[], r: number, mat: Material | Material[], o?: ParentOption & { closed?: boolean; seg?: number; rs?: number }): Mesh {
      o = o || {}
      const curve = new THREE.CatmullRomCurve3(
        pts.map(function (p) {
          return (p as Vector3).isVector3 ? (p as Vector3).clone() : new V3((p as readonly number[])[0], (p as readonly number[])[1], (p as readonly number[])[2] || 0)
        }),
        !!o.closed,
      )
      return this.add(new THREE.TubeGeometry(curve, o.seg || 40, r, o.rs || 8, !!o.closed), mat, 0, 0, 0, o.parent)
    }
    text(txt: string, w: number, h: number, x?: number, y?: number, z?: number, face?: string, o?: ParentOption & TextTextureOptions & { glow?: ColorRepresentation }): Mesh {
      o = o || {}
      const mat = new THREE.MeshStandardMaterial({ map: textTexture(txt, o), transparent: !o.bg, roughness: 0.6, alphaTest: o.bg ? 0 : 0.3 })
      if (o.glow) {
        mat.emissive = new THREE.Color(o.glow)
        mat.emissiveMap = mat.map
        mat.emissiveIntensity = 0.6
      }
      const m = this.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, o.parent)
      m.castShadow = false
      if (face === '+y' || face === '-y') m.rotation.x = face === '+y' ? -PI / 2 : PI / 2
      else m.rotation.y = ({ '+z': 0, '-z': PI, '+x': PI / 2, '-x': -PI / 2 } as Record<string, number>)[face as string] || 0
      return m
    }
    plate(x: number, y: number, z: number, face?: string, txt?: string): Mesh {
      /* the plate is rigid: soft body deformation (warp, sculpting) does not bend it; a dent carries it as a rigid body */
      const pl = this.text(txt || kit.config.plate, 0.4, 0.13, x, y, z, face, {
        w: 400,
        h: 130,
        bg: '#f2f2ee',
        band: '#1f4fa3',
        fg: '#151515',
        size: 0.5,
        font: "'IBM Plex Mono', monospace",
        weight: '500',
      })
      pl.userData.noWarp = true
      pl.userData.plate = true
      return pl
    }
    part(kind: string, label: LabelArgument, obj: Object3D | null, pos: Vector3 | readonly number[], reach?: number, o?: Record<string, unknown>): VehiclePart {
      const L = I.resolveLabel(label)
      const pt = Object.assign(
        { kind: kind, label: L.label, key: L.key, obj: obj, pos: (pos as Vector3).clone ? (pos as Vector3).clone() : new V3((pos as readonly number[])[0], (pos as readonly number[])[1], (pos as readonly number[])[2]), reach: reach || 1 },
        o || {},
      )
      this.parts.push(pt)
      return pt
    }
    wheel(x: number, z: number, r: number, w: number, o?: { y?: number; rimR?: number; lugs?: boolean; chevron?: boolean; rim?: Material; spokes?: number; spokeMat?: Material; noPart?: boolean; label?: LabelArgument }): Group {
      o = o || {}
      const s = z >= 0 ? 1 : -1
      const g = new THREE.Group()
      g.position.set(x, o.y == null ? r : o.y, z)
      this.vehicle.add(g)
      const rr = r * (o.rimR || 0.6)
      const prof = [
        [rr, -w / 2 + 0.01],
        [r - 0.06, -w / 2],
        [r - 0.015, -w / 2 + 0.035],
        [r, -w / 2 + 0.08],
        [r, w / 2 - 0.08],
        [r - 0.015, w / 2 - 0.035],
        [r - 0.06, w / 2],
        [rr, w / 2 - 0.01],
      ].map(function (p) {
        return new THREE.Vector2(p[0], p[1])
      })
      const tire = new THREE.Mesh(crease(new THREE.LatheGeometry(prof, 30).toNonIndexed(), 55), MATERIALS.rubber)
      tire.rotation.x = PI / 2
      tire.castShadow = true
      g.add(tire)
      if (o.lugs) {
        const nl = Math.round(r * 30)
        const lugs: BufferGeometry[] = []
        for (let i = 0; i < nl; i++) {
          const a = (i / nl) * PI * 2
          ;[-1, 1].forEach(function (sd) {
            const lk = clamp(r / 0.55, 0.45, 1)
            const lg = roundedBoxGeometry((0.07 + r * 0.04) * lk, (0.05 + r * 0.03) * lk, w * 0.42, 0.015 * lk)
            const M = new THREE.Matrix4().compose(
              new V3(Math.cos(a) * (r + 0.01 * clamp(r / 0.55, 0.45, 1)), Math.sin(a) * (r + 0.01 * clamp(r / 0.55, 0.45, 1)), sd * w * 0.24),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sd * (o.chevron ? 0.45 : 0), a)),
              new V3(1, 1, 1),
            )
            lg.applyMatrix4(M)
            lugs.push(lg)
          })
        }
        const lm = new THREE.Mesh(mergeGeometries(lugs), MATERIALS.rubber)
        lm.castShadow = true
        g.add(lm)
      }
      const rimMat = o.rim || MATERIALS.steel
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, w * 0.78, 24), rimMat)
      rim.rotation.x = PI / 2
      g.add(rim)
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.92, rr * 0.7, 0.05, 24), rimMat)
      dish.rotation.x = PI / 2
      dish.position.z = s * w * 0.36
      g.add(dish)
      const ns = o.spokes == null ? 5 : o.spokes
      for (let k = 0; k < ns; k++) {
        const sp = new THREE.Mesh(roundedBoxGeometry(rr * 0.85, rr * 0.2, 0.04, 0.015), o.spokeMat || rimMat)
        const a2 = (k / ns) * PI * 2
        sp.position.set(Math.cos(a2) * rr * 0.45, Math.sin(a2) * rr * 0.45, s * (w * 0.4))
        sp.rotation.z = a2
        g.add(sp)
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(rr * 0.22, 14, 8), MATERIALS.chrome)
      cap.scale.z = 0.5
      cap.position.z = s * w * 0.42
      g.add(cap)
      for (let n = 0; n < 5; n++) {
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6), MATERIALS.chrome)
        const an = (n / 5) * PI * 2 + 0.3
        nut.rotation.x = PI / 2
        nut.position.set(Math.cos(an) * rr * 0.33, Math.sin(an) * rr * 0.33, s * w * 0.43)
        g.add(nut)
      }
      g.userData.r = r
      this.wheels.push(g)
      if (!o.noPart)
        this.part(
          'wheel',
          o.label || kit.t(x >= 0 ? 'parts.tire_front' : 'parts.tire_rear', { s }),
          g,
          new V3(x, r, z + s * w * 0.4),
          0.9,
        )
      return g
    }
    /** Point in `c.vehicle` coordinates to effects-group coordinates (vehicle world, ground y = 0). */
    toEffects(p: Vector3): Vector3 {
      this.vehicle.updateMatrix()
      return p.clone().applyMatrix4(this.vehicle.matrix)
    }
    dirToEffects(d: Vector3): Vector3 {
      return d.clone().applyQuaternion(this.vehicle.quaternion)
    }


    /** Measured seat spaces in vehicle local coordinates (computed lazily on first read). */
    get seats(): SeatSpace[] {
      if (this._seatsCache === null) kit.finalizeCabinSpaces(this)
      return this._seatsCache!
    }
    set seats(value: SeatSpace[]) {
      this._seatsCache = value
    }
    /** Measured door and hatch openings in vehicle local coordinates (computed lazily on first read). */
    get doors(): DoorOpening[] {
      if (this._doorsCache === null) kit.finalizeCabinSpaces(this)
      return this._doorsCache!
    }
    set doors(value: DoorOpening[]) {
      this._doorsCache = value
    }
    /** Declares an explicit seat space (e.g. open motorcycle/quad saddle) preserved verbatim by cabin space finalisation. */
    addSeat(seat: SeatSpace): SeatSpace {
      this._explicitSeats.push(seat)
      return seat
    }
    /** Declares an explicit door or hatch opening preserved verbatim by cabin space finalisation. */
    addDoor(door: DoorOpening): DoorOpening {
      this._explicitDoors.push(door)
      return door
    }
    /** Declares or refines a damage zone: `c.zone(id, label, box, parts, options)`. Pass `label === false` to remove an auto-derived zone. */
    zone(id: string, label: string | false | null | undefined, box?: ZoneBoxInput | null, parts?: Object3D | VehicleLamp | readonly (Object3D | VehicleLamp)[] | null, o?: Record<string, unknown>) {
      const d = Object.assign({ id: id }, o || {}) as ZoneDef
      if (label === false) d.remove = true
      else if (label) d.name = label
      if (box) d.box = I.normalizeBox(box)!
      if (parts) d.objs = Array.isArray(parts) ? parts.slice() : [parts]
      this.zoneDefs.push(d)
      return d
    }
  }
  kit.BuildContext = BuildContext
  I.BuildContext = BuildContext
  return { resolveLabel, BuildContext }
}

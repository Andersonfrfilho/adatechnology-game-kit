/** Cabin interior: seats, steering wheel, dashboard and bus rows. */
import type { ColorRepresentation, Material, MeshStandardMaterial, Object3D } from './three-types'

import type { SeatRole } from '@adatechnology/game-contracts'

import type { BuildContext, Kit } from './types'
import type { WheelHousing } from './body'

/** A seat (`kit.seat`): width, seat height, length, backrest, lean, places on a bench, facing (+1 forward), material, headrest, sideways face and the parent it hangs from. */
export type SeatOptions = {
  w?: number
  h?: number
  len?: number
  back?: number
  lean?: number
  n?: number
  dir?: number
  mat?: Material
  headrest?: boolean
  face?: string
  parent?: Object3D | null
  id?: string
  role?: SeatRole
  open?: boolean
  doorId?: string
  headroomMetres?: number
  legroomMetres?: number
  widthMetres?: number
}
/** A dashboard (`kit.dashboard`): front edge x, top y, width, depth, height, driver z, material, top material and the screen. */
export type DashboardOptions = { x: number; y: number; w: number; d?: number; h?: number; drv?: number | null; mat?: Material; top?: Material; screen?: boolean }
/** A car cabin (`kit.interior`), see the comment above it. */
export type InteriorOptions = {
  x0: number
  ft: number
  rb: number
  rt: number
  roof: number
  /** The roof's height over the rear glass (`rt`) when it slopes down to it (a hatch's `roofR`): the headliner follows it, under the roof. */
  roofRear?: number
  /** How much the roof bows up between its two ends, over the line from `roofRear` to `roof` (a hatch's `crown`). */
  roofCrown?: number
  belt: number
  floor: number
  zIn: number
  zRoof?: number
  zSeat?: number
  seatH?: number
  rows?: number
  col?: ColorRepresentation
  trim?: ColorRepresentation
  drive?: number
  front?: string
  xFront?: number
  xRear?: number
  rowPitch?: number
  noConsole?: boolean
  dashD?: number
  dashH?: number
  visorUp?: boolean
}
/** Bus rows (`kit.busRows`), see the comment above it. */
export type BusRowsOptions = { x0: number; x1: number; pitch?: number; floor: number; floorFront?: number; zIn: number; aisle?: number; col?: ColorRepresentation; seatH?: number; ceil?: number; poles?: boolean; rails?: boolean; mat?: Material }
import { clamp } from './util'
import { markCabin } from './cabin-part'
import { HOUSING_GAP, PODIUM_SLAB, requestPodium } from './podium'
import type { PodiumRequest } from './podium'

/** Rim radius of a car's steering wheel, metres (360 mm across), when the model does not give its own. */
const STEERING_WHEEL_RADIUS = 0.18
/** The floor gear lever of a car's console: how far its top leans back from its foot and how tall it stands, metres; and its knob. */
const GEAR_LEVER = { lean: -0.05, length: 0.13 }
const GEAR_KNOB_RADIUS = 0.03

/** The side view of a box of a seat, in the vehicle's frame (x along the vehicle, y up). */
type SideRect = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** Between the top of a wheel housing and the foot of the seat standing on it, metres (the guard of the fleet counts an intrusion from 5 mm). */
const HOUSING_SEAT_CLEARANCE = 0.003
/** A seat cut back to keep out of a wheel housing keeps at least this share of its width; a narrower one stands on the housing instead. */
const KEEP_WIDTH = 0.6
/** A box of a seat: its side view and its stretch across the cabin. */
type SeatBox = { readonly rect: SideRect; readonly z0: number; readonly z1: number }

/** The housings the side view `rect` enters: the arch's circle above the body's bottom, on the sides only (`z0` > 0). */
function housingsUnder(c: BuildContext, rect: SideRect): WheelHousing[] {
  return c.wheelHousings.filter((h) => {
    if (rect.y1 <= h.bottom) return false
    const dx = Math.max(rect.x0, Math.min(h.x, rect.x1)) - h.x
    const dy = Math.max(rect.y0, Math.min(h.y, rect.y1)) - h.y
    return Math.hypot(dx, dy) < h.r
  })
}

/** A stretch of a floor along the vehicle and its half-width across. */
type FloorStretch = { readonly x0: number; readonly x1: number; readonly half: number }
/** A floor slab between `x0` and `x1`, `half` wide each side, with its top and bottom (`y0`, `y1`). */
type FloorSlab = FloorStretch & { readonly y0: number; readonly y1: number }

/** The stretches of a floor slab, narrowed to inside each wheel housing it would cross (with the gap), in order along the vehicle; none is empty. */
function floorStretchesOf(c: BuildContext, slab: FloorSlab): FloorStretch[] {
  const cuts = c.wheelHousings.flatMap((h) => {
    if (slab.y1 <= h.bottom) return []
    const dy = clamp(h.y, slab.y0, slab.y1) - h.y
    if (Math.abs(dy) >= h.r) return []
    const reach = Math.sqrt(h.r * h.r - dy * dy) + HOUSING_GAP
    const half = Math.max(0, h.z0 - HOUSING_GAP)
    return half < slab.half ? [{ x0: h.x - reach, x1: h.x + reach, half }] : []
  })
  const edges = [...new Set([slab.x0, slab.x1, ...cuts.flatMap((cut) => [cut.x0, cut.x1])])].filter((x) => x >= slab.x0 && x <= slab.x1).sort((a, b) => a - b)
  const stretches: FloorStretch[] = []
  for (let i = 0; i + 1 < edges.length; i++) {
    const x0 = edges[i]!
    const x1 = edges[i + 1]!
    const middle = (x0 + x1) / 2
    const half = cuts.reduce((least, cut) => (middle > cut.x0 && middle < cut.x1 ? Math.min(least, cut.half) : least), slab.half)
    const last = stretches[stretches.length - 1]
    if (last && last.half === half) stretches[stretches.length - 1] = { ...last, x1 }
    else stretches.push({ x0, x1, half })
  }
  return stretches.filter((stretch) => stretch.half > 0)
}

/** The z range `z0..z1` of a box of a seat whose side view is `rect`, cut back (to the gap) at each side that enters a housing it meets there; null when nothing is left. */
function clearOfHousings(c: BuildContext, { rect, z0, z1 }: SeatBox): [number, number] | null {
  let lo = z0
  let hi = z1
  for (const h of housingsUnder(c, rect)) {
    const inner = h.z0 - HOUSING_GAP
    if (inner <= 0) return null
    if (lo < -h.z0) lo = Math.max(lo, -inner)
    if (hi > h.z0) hi = Math.min(hi, inner)
  }
  return hi - lo > 0.02 ? [lo, hi] : null
}

/**
 * The floor a seat stands on when cutting it back would leave too little of it (a bus's seat pair over a wheel, a seat over the arch): the top of the
 * highest housing under it, which it stands on. 0 when the seat goes round the housings (or meets none).
 */
function liftOverHousings(c: BuildContext, seat: SeatBox): number {
  const { rect, z0, z1 } = seat
  const kept = clearOfHousings(c, seat)
  if (kept && kept[1] - kept[0] >= (z1 - z0) * KEEP_WIDTH - 1e-9) return 0
  let top = 0
  for (const h of housingsUnder(c, rect)) if (Math.max(Math.abs(z0), Math.abs(z1)) > h.z0 - HOUSING_GAP) top = Math.max(top, h.y + h.r + HOUSING_SEAT_CLEARANCE)
  return top
}

export function installInterior(kit: Kit) {
  const THREE = kit.THREE
  const V3 = THREE.Vector3
  const PI = Math.PI
  const I = kit._
  const { makeMaterial, MATERIALS } = I

  /* ================= interior ================= */
  /* Seat. x = seat centre, fl = floor height, z = lateral centre. o: { w, h (seat height), len, back, lean, n (places on a bench seat), dir (+1 faces forward), mat, headrest } */
  kit.seat = function (c: BuildContext, x: number, fl: number, z: number, o?: SeatOptions | null) {
    o = o || {}
    if (o.face === '+z' || o.face === '-z') {
      /* seat facing sideways (troop, ambulance): built facing +x in a group and rotated */
      const gp = new THREE.Group()
      gp.position.set(x, 0, z)
      gp.rotation.y = o.face === '+z' ? -PI / 2 : PI / 2
      gp.userData.rigid = true
      c.vehicle.add(gp)
      const n0 = c.seatTops.length
      const raw0 = c._rawSeats.length
      kit.seat(c, 0, fl, 0, Object.assign({}, o, { face: undefined, parent: gp, dir: 1 }))
      const st = c.seatTops[n0]
      if (st) {
        st.x = x
        st.z = z
        const t = st.w
        st.w = st.l
        st.l = t
      }
      const faceSign = o.face === '+z' ? 1 : -1
      for (let idx = raw0; idx < c._rawSeats.length; idx++) {
        const entry = c._rawSeats[idx]!
        const localZ = entry.hipPoint[2]
        c._rawSeats[idx] = {
          ...entry,
          hipPoint: [x - faceSign * localZ, entry.hipPoint[1], z],
          facing: [0, 0, faceSign],
          parent: null,
        }
      }
      return gp
    }
    const PR = o.parent
    let w = o.w || 0.5
    const h = o.h || 0.28
    const mat = o.mat || MATERIALS.seat
    const dir = o.dir || 1
    const n = o.n || 1
    const back = o.back || 0.6
    const lean = o.lean == null ? 0.22 : o.lean
    const cl = o.len || 0.48
    const sl = Math.sin(lean)
    const cs = Math.cos(lean)
    const bx = x - dir * (cl / 2 - 0.03)
    // a seat over a wheel housing it cannot go round stands on it, as the seats over the wheels of a bus do
    const seatRect = (): SideRect => ({ x0: Math.min(x - cl / 2, bx - dir * sl * (back + 0.25) - 0.08), x1: Math.max(x + cl / 2, bx + 0.08), y0: fl, y1: fl + h + cs * (back + 0.25) })
    let podium: Omit<PodiumRequest, 'base'> | undefined
    if (!PR) {
      const rect = seatRect()
      const top = liftOverHousings(c, { rect, z0: z - w / 2, z1: z + w / 2 })
      if (top > fl) {
        // the podium carries the seat and the feet, as the podium over the front wheels of a low-floor bus does
        podium = { x0: rect.x0, x1: rect.x1, dir, z0: z - w / 2, z1: z + w / 2, floor: fl, top, housings: housingsUnder(c, rect) }
        fl = top + PODIUM_SLAB
      }
    }
    const baseH = Math.max(0.04, h - 0.1)
    const backX = bx - (dir * sl * back) / 2
    const backY = fl + h + (cs * back) / 2 - 0.03
    const backHalf = { x: Math.abs(cs) * 0.06 + Math.abs(sl) * (back / 2), y: Math.abs(sl) * 0.06 + Math.abs(cs) * (back / 2) }
    const hx = bx - dir * sl * (back + 0.1)
    const hy = fl + h + cs * (back + 0.1) - 0.03
    const boxesOfSeat = (): SeatBox[] => {
      const pw = w / n
      const hw = Math.min(0.26, pw * 0.62)
      const across = (zc: number, zw: number): { z0: number; z1: number } => ({ z0: zc - zw / 2, z1: zc + zw / 2 })
      const boxes: SeatBox[] = [
        { rect: { x0: x - cl * 0.35, x1: x + cl * 0.35, y0: fl, y1: fl + baseH }, ...across(z, w * 0.85) },
        { rect: { x0: x - cl / 2 - 0.01, x1: x + cl / 2 + 0.01, y0: fl + h - 0.12, y1: fl + h + 0.02 }, ...across(z, w) },
      ]
      for (let j = 0; j < n; j++) {
        const zz = z + (j - (n - 1) / 2) * pw
        boxes.push({ rect: { x0: backX - backHalf.x, x1: backX + backHalf.x, y0: backY - backHalf.y, y1: backY + backHalf.y }, ...across(zz, pw - (n > 1 ? 0.02 : 0)) })
        if (o.headrest !== false) boxes.push({ rect: { x0: hx - 0.08, x1: hx + 0.08, y0: hy - 0.14, y1: hy + 0.08 }, ...across(zz, hw) })
      }
      return boxes
    }
    const entersHousing = (box: SeatBox): boolean => {
      const kept = clearOfHousings(c, box)
      return !kept || kept[0] !== box.z0 || kept[1] !== box.z1
    }
    // a seat one of whose boxes goes into a housing is narrowed whole, to what it keeps clear of the housings: the places by the housings lose what
    // went into them, the middle one keeps its width, and each place is drawn and seated from what it keeps, so nobody sits past the cushion
    const seatKept = !PR && boxesOfSeat().some(entersHousing) ? clearOfHousings(c, { rect: seatRect(), z0: z - w / 2, z1: z + w / 2 }) : null
    const places = Array.from({ length: n }, (_, j): { z: number; w: number } => {
      const place = { z: z + (j - (n - 1) / 2) * (w / n), w: w / n }
      if (!seatKept) return place
      const low = Math.max(place.z - place.w / 2, seatKept[0])
      const high = Math.min(place.z + place.w / 2, seatKept[1])
      return low === place.z - place.w / 2 && high === place.z + place.w / 2 ? place : { z: (low + high) / 2, w: high - low }
    })
    if (seatKept) {
      z = (seatKept[0] + seatKept[1]) / 2
      w = seatKept[1] - seatKept[0]
    }
    const base = c.roundBox(cl * 0.7, baseH, w * 0.85, 0.03, MATERIALS.plastic, x, fl + baseH / 2, z, { parent: PR })
    if (podium) requestPodium(c, { ...podium, base })
    c.roundBox(cl, 0.12, w, 0.05, mat, x, fl + h - 0.05, z, { rot: [0, 0, dir * 0.06], parent: PR })
    for (const { z: zz, w: pw } of places) {
      const hw = Math.min(0.26, pw * 0.62)
      c.roundBox(0.12, back, pw - (n > 1 ? 0.02 : 0), 0.05, mat, backX, backY, zz, {
        rot: [0, 0, dir * lean],
        parent: PR,
      })
      if (o.headrest !== false) {
        c.roundBox(0.09, 0.15, hw, 0.04, mat, hx, hy, zz, { rot: [0, 0, dir * lean], parent: PR })
        ;[-1, 1].forEach(function (q) {
          c.rod(
            new V3(hx, hy - 0.06, zz + q * hw * 0.25),
            new V3(bx - dir * sl * back, fl + h + cs * back - 0.06, zz + q * hw * 0.25),
            0.006,
            MATERIALS.chrome,
            { seg: 5, parent: PR },
          )
        })
      }
    }
    const hipY = fl + h + 0.01
    c.seatTops.push({ x: x, y: hipY, z: z, w: w, l: cl })
    places.forEach(({ z: zz, w: pw }, j) => {
      c._rawSeats.push({
        id: o.id ? (n > 1 ? `${o.id}_${j}` : o.id) : undefined,
        role: o.role,
        hipPoint: [x, hipY, zz],
        seatWidth: pw,
        seatLen: cl,
        facing: [dir >= 0 ? 1 : -1, 0, 0],
        recline: lean,
        isBench: n > 1,
        benchIndex: j,
        benchCount: n,
        open: o.open,
        doorId: o.doorId,
        headroomMetres: o.headroomMetres,
        legroomMetres: o.legroomMetres,
        widthMetres: o.widthMetres,
        parent: PR ?? null,
      })
    })
  }
  /* 3-spoke steering wheel with column. o: { r, tilt (rad), col (column length), mat } */
  kit.steeringWheel = function (c: BuildContext, x: number, y: number, z: number, o?: { r?: number; tilt?: number; col?: number; mat?: Material } | null) {
    o = o || {}
    const r = o.r || STEERING_WHEEL_RADIUS
    const mat = o.mat || MATERIALS.plastic
    const g = new THREE.Group()
    g.position.set(x, y, z)
    // the rake first, then the turn about the column: the rim spins about the group's own x (`rotation.x`), whatever the rake
    g.rotation.order = 'ZYX'
    g.rotation.z = -(o.tilt == null ? 0.42 : o.tilt)
    g.userData.rigid = true
    c.vehicle.add(g)
    const rim = c.add(new THREE.TorusGeometry(r, 0.018, 8, 30), mat, 0, 0, 0, g)
    rim.rotation.y = PI / 2
    c.cylinder(r * 0.3, r * 0.3, 0.06, mat, 0.015, 0, 0, 'x', { parent: g })
    c.cylinder(r * 0.12, r * 0.12, 0.01, MATERIALS.chrome, -0.018, 0, 0, 'x', { parent: g })
    ;[
      [0, 0, r],
      [0, 0, -r],
      [0, -r, 0],
    ].forEach(function (p) {
      c.rod(new V3(0.005, 0, 0), new V3(p[0], p[1] * 0.95, p[2] * 0.95), 0.016, mat, { parent: g, seg: 6 })
    })
    c.rod(new V3(0.03, 0, 0), new V3(o.col || 0.34, 0, 0), 0.032, mat, { parent: g, seg: 10 })
    g.traverse(function (node) {
      c._noCabinRayObjs.add(node)
    })
    return g
  }
  /* Aircraft control yoke. */
  kit.yoke = function (c: BuildContext, x: number, y: number, z: number, o?: { mat?: Material } | null) {
    o = o || {}
    const mat = o.mat || MATERIALS.plastic
    c.rod(new V3(x + 0.25, y, z), new V3(x, y, z), 0.018, MATERIALS.chrome)
    c.roundBox(0.04, 0.05, 0.3, 0.02, mat, x, y, z)
    ;[-1, 1].forEach(function (s) {
      c.roundBox(0.04, 0.14, 0.04, 0.018, mat, x - 0.01, y + 0.05, z + s * 0.14)
    })
  }
  /* Dashboard: body, faintly glowing instrument cluster, central infotainment, air vents, glove box.
     o: { x (front edge, next to the windshield), y (top), w, d, h, drv (driver z or null), mat, screen, gauges } */
  kit.dashboard = function (c: BuildContext, o: DashboardOptions) {
    const d = o.d || 0.5
    const h = o.h || 0.36
    const x = o.x
    const y = o.y
    const w = o.w
    const mat = o.mat || MATERIALS.plastic
    const xb = x - d
    c.roundBox(d, h, w, 0.06, mat, x - d / 2, y - h / 2, 0)
    c.roundBox(d * 0.85, 0.025, w - 0.04, 0.01, o.top || mat, x - d / 2 - 0.02, y + 0.005, 0)
    if (o.drv != null) {
      c.roundBox(0.14, 0.09, 0.4, 0.04, mat, xb + 0.06, y + 0.03, o.drv)
      ;[-0.09, 0.09].forEach(function (dz) {
        c.cylinder(0.055, 0.055, 0.012, MATERIALS.gauge, xb + 0.002, y - 0.005, o.drv! + dz, 'x', { seg: 18 })
        c.cylinder(0.06, 0.06, 0.008, MATERIALS.chrome, xb + 0.006, y - 0.005, o.drv! + dz, 'x', { seg: 18, open: true })
        c.roundBox(0.004, 0.045, 0.006, 0.002, MATERIALS.amber, xb - 0.006, y + 0.008, o.drv! + dz, { rot: [0.9, 0, 0] })
      })
    }
    if (o.screen !== false) {
      const sc = c.roundBox(0.016, 0.13, Math.min(0.24, w * 0.18), 0.012, MATERIALS.screen, xb + 0.12, y + 0.07, 0, { rot: [0, 0, -0.2] })
      sc.castShadow = false
    }
    const vz = [-w * 0.4, -0.08, 0.08, w * 0.4]
    vz.forEach(function (z) {
      c.roundBox(0.016, 0.05, 0.11, 0.01, MATERIALS.chrome, xb - 0.002, y - 0.09, z)
      c.roundBox(0.016, 0.038, 0.095, 0.008, MATERIALS.dark, xb - 0.006, y - 0.09, z)
    })
    if (o.drv != null) c.roundBox(0.006, 0.12, w * 0.3, 0.004, MATERIALS.dark, xb - 0.003, y - 0.2, -Math.sign(o.drv || -1) * w * 0.25)
  }
  function consoleBox(c: BuildContext, x: number, fl: number, h: number, mat: MeshStandardMaterial): void {
    markCabin(c.vehicle, 'trim', () => drawConsole(c, x, fl, h, mat))
  }
  function drawConsole(c: BuildContext, x: number, fl: number, h: number, mat: MeshStandardMaterial): void {
    c.roundBox(0.62, h, 0.2, 0.04, mat, x, fl + h / 2, 0)
    // the gear lever: the stick out of its boot and the knob the hand holds. They are told apart from the rest of the console (`gearLever` with the
    // foot the lever pivots at, in the vehicle's frame, and `gearKnob`), so who seats a driver leans the two about the foot by the gear
    const foot: [number, number, number] = [x + 0.18, fl + h, 0]
    const stick = c.rod(new V3(foot[0], foot[1], foot[2]), new V3(foot[0] + GEAR_LEVER.lean, foot[1] + GEAR_LEVER.length, 0), 0.011, MATERIALS.chrome, { seg: 6 })
    stick.userData.gearLever = { foot }
    const knob = c.sphere(GEAR_KNOB_RADIUS, MATERIALS.plastic, foot[0] + GEAR_LEVER.lean, foot[1] + GEAR_LEVER.length + GEAR_KNOB_RADIUS / 3, 0)
    knob.userData.gearKnob = true
    c.roundBox(0.1, 0.03, 0.1, 0.02, MATERIALS.dark, x + 0.18, fl + h + 0.01, 0)
    c.rod(new V3(x - 0.06, fl + h, 0.0), new V3(x - 0.26, fl + h + 0.08, 0), 0.016, MATERIALS.plastic, { seg: 8 })
  }
  /* Complete car interior. Measures in c.vehicle:
     o: { x0 (windshield base), ft (windshield top), rb/rt (rear glass base/top), roof, belt, floor, zIn (inner half width),
     zRoof, rows (1..3), col (fabric), trim (plastic), drive (-1 = driver on the left), front ('bench' for a 3-seat bench), xFront, xRear, noConsole } */
  kit.interior = function (c: BuildContext, o: InteriorOptions) {
    const fab = makeMaterial(o.col || '#2c2d30', { roughness: 0.88 })
    const trim = makeMaterial(o.trim || '#1b1c1f', { roughness: 0.7 })
    const x0 = o.x0
    const fl = o.floor
    const belt = o.belt
    const zi = o.zIn
    const rows = o.rows || 2
    const drv = o.drive || -1
    const zs = o.zSeat || Math.min(zi * 0.5, 0.42)
    const xf = o.xFront != null ? o.xFront : x0 - 1.0
    const seatH = o.seatH || Math.min(0.3, (belt - fl) * 0.5)
    const xr = o.xRear != null ? o.xRear : o.rb != null ? o.rb + 0.08 : xf - rows * 0.9
    c.roundBox(Math.max(0.2, x0 - 0.1 - xr), 0.04, zi * 2, 0.015, MATERIALS.carpet, (x0 - 0.1 + xr) / 2, fl, 0)
    c.meta.cabin = { x0: xr - 0.1, x1: x0 + 0.1, y0: fl - 0.05, y1: (o.roof != null ? o.roof : belt + 0.5) + 0.05, z: zi + 0.045 }
    kit.dashboard(c, {
      x: x0 - 0.07,
      y: belt + 0.04,
      w: zi * 2,
      d: o.dashD ?? 0.5,
      h: o.dashH ?? Math.min(0.42, belt + 0.04 - fl - 0.1),
      drv: drv * zs,
      mat: trim,
      top: fab,
    })
    kit.steeringWheel(c, x0 - 0.68, belt - 0.02, drv * zs, { mat: trim })
    const roof = o.roof != null ? o.roof : belt + 0.5
    function lim(y: number) {
      if (o.rb == null) return -1e9
      const t = clamp((y - belt) / (roof - belt), 0, 1)
      return o.rb + t * ((o.rt != null ? o.rt : o.rb) - o.rb) + 0.1
    }
    let x = xf
    for (let r = 0; r < rows; r++) {
      let back = r === 0 ? 0.6 : 0.56
      const lean = r === 0 ? 0.22 : 0.15
      let it
      if (r > 0)
        for (it = 0; it < 30; it++) {
          const ty = fl + seatH + back + 0.1
          const tx = x - 0.21 - Math.sin(lean) * (back + 0.1) - 0.05
          if (tx >= lim(ty)) break
          if (back > 0.44) back -= 0.02
          else x += 0.02
        }
      if (r === 0) {
        if (o.front === 'bench') {
          const wb = zi * 2 - 0.62
          kit.seat(c, x, fl, drv * zs, { w: 0.5, mat: fab, back: back, lean: lean, h: seatH, id: 'driver', role: 'driver' })
          kit.seat(c, x, fl, -drv * (zi - wb / 2 - 0.03), { w: wb, n: 2, mat: fab, back: back, lean: lean, h: seatH, role: 'front_passenger' })
        } else {
          ;[-1, 1].forEach(function (s) {
            const isDriver = s === drv
            kit.seat(c, x, fl, s * zs, {
              w: Math.min(0.52, zi - zs + 0.22),
              mat: fab,
              back: back,
              lean: lean,
              h: seatH,
              id: isDriver ? 'driver' : undefined,
              role: isDriver ? 'driver' : 'front_passenger',
            })
          })
          if (!o.noConsole) consoleBox(c, x + 0.16, fl, Math.min(0.26, seatH), trim)
        }
      } else kit.seat(c, x, fl, 0, { w: zi * 2 - 0.1, n: r === 2 ? 2 : 3, mat: fab, back: back, lean: lean, h: seatH * 0.95, role: 'rear' })
      const trimLen = Math.min(0.8, (o.rowPitch ?? 0.88) - 0.06)
      ;[-1, 1].forEach(function (s) {
        c.roundBox(trimLen, belt - fl - 0.08, 0.035, 0.015, trim, x + 0.12, (belt + fl) / 2 + 0.02, s * (zi + 0.02 + (r % 2) * 0.002)) // rows that overlap: every other trim 2 mm out
        c.roundBox(0.3, 0.05, 0.07, 0.02, fab, x + 0.16, fl + seatH + 0.16, s * (zi - 0.015))
        c.roundBox(0.08, 0.025, 0.02, 0.008, MATERIALS.chrome, x + 0.36, belt - 0.11, s * (zi - 0.005))
      })
      x -= r === 0 ? (o.rowPitch ?? 0.88) : 0.8
    }
    if (o.ft != null) {
      const hx1 = o.ft - 0.04
      const hx0 = (o.rt != null ? o.rt : xr) + 0.04
      const zr = o.zRoof || zi * 0.9
      if (hx1 > hx0) {
        // under the roof from end to end: a roof that slopes down to the rear glass (and bows up between, `roofCrown`) takes the headliner with it,
        // in two panels that meet under its middle, never through it
        const rear = o.roofRear ?? roof
        const x0 = o.rt != null ? o.rt : xr
        const y = (x: number): number => {
          const t = (x - x0) / (o.ft - x0)
          return rear + (roof - rear) * t + (rear !== roof ? (o.roofCrown ?? 0) * 4 * t * (1 - t) : 0) - 0.012
        }
        const panel = (a: number, b: number) => {
          const m = c.roundBox(Math.hypot(b - a, y(b) - y(a)), 0.02, zr * 2, 0.01, MATERIALS.headliner, (a + b) / 2, (y(a) + y(b)) / 2, 0, {
            rot: [0, 0, Math.atan2(y(b) - y(a), b - a)],
          })
          m.castShadow = false
          return m
        }
        if (rear === roof) panel(hx0, hx1)
        else {
          // one bent piece: the two panels' geometry in one mesh, as one part of the cabin
          const mid = (hx0 + hx1) / 2
          const front = panel(mid, hx1)
          const back = panel(hx0, mid)
          front.updateMatrix()
          back.updateMatrix()
          const bent = I.mergeGeometries([front.geometry.clone().applyMatrix4(front.matrix), back.geometry.clone().applyMatrix4(back.matrix)])
          front.geometry.dispose()
          back.geometry.dispose()
          back.removeFromParent()
          front.geometry = bent
          front.position.set(0, 0, 0)
          front.rotation.set(0, 0, 0)
          // bent under a sloping roof it is a lining, not a shell: what the car collides with there is the roof over it (`userData.liner`, colliders.ts)
          front.userData.liner = true
        }
      }
      c.rod(new V3(o.ft - 0.1, roof - 0.02, 0), new V3(o.ft - 0.12, roof - 0.08, 0), 0.008, MATERIALS.plastic, { seg: 5 })
      c.roundBox(0.03, 0.06, 0.22, 0.02, MATERIALS.plastic, o.ft - 0.12, roof - 0.11, 0)
      ;[-1, 1].forEach(function (s) {
        if (o.visorUp) {
          c.roundBox(0.02, 0.07, 0.34, 0.01, MATERIALS.headliner, o.ft - 0.08, roof - 0.03, s * zs, { rot: [0, 0, 1.35] })
        } else {
          c.roundBox(0.02, 0.15, 0.34, 0.01, MATERIALS.headliner, o.ft - 0.14, roof - 0.07, s * zs, { rot: [0, 0, 0.35] })
        }
      })
    }
  }
  /* Bus rows with a central aisle and grab poles.
     o: { x0 (front row), x1 (last), pitch, floor, floorFront (where the floor ends ahead, when it goes on past the front row), zIn, aisle, col, seatH, ceil, poles, rails, mat (pole) } */
  kit.busRows = function (c: BuildContext, o: BusRowsOptions) {
    const fab = makeMaterial(o.col || '#3b4a5a', { roughness: 0.85 })
    const pitch = o.pitch || 0.78
    const aisle = o.aisle || 0.48
    const zi = o.zIn
    const pw = zi - aisle / 2
    let n = 0
    const pm = o.mat || MATERIALS.chrome
    const ceil = o.ceil || o.floor + 2.0
    for (let x = o.x0; x >= o.x1 - 1e-6; x -= pitch) {
      ;[-1, 1].forEach(function (s) {
        kit.seat(c, x, o.floor, s * (aisle / 2 + pw / 2), {
          w: pw,
          n: 2,
          mat: fab,
          back: 0.52,
          lean: 0.12,
          h: o.seatH || 0.42,
          len: 0.42,
          headrest: false,
        })
      })
      if (o.poles !== false && n % 2 === 0)
        [-1, 1].forEach(function (s) {
          c.rod(new V3(x - 0.3, o.floor, (s * aisle) / 2), new V3(x - 0.3, ceil, (s * aisle) / 2), 0.016, pm, { seg: 8 })
        })
      n++
    }
    if (o.rails !== false)
      [-1, 1].forEach(function (s) {
        c.rod(new V3(o.x0 + 0.2, ceil - 0.12, s * (aisle / 2 + 0.05)), new V3(o.x1 - 0.4, ceil - 0.12, s * (aisle / 2 + 0.05)), 0.014, pm, {
          seg: 8,
        })
      })
    const floorRear = o.x1 - 0.5
    const floorFront = Math.max(o.x0 + 0.5, o.floorFront ?? -Infinity)
    // the floor keeps out of the wheel housings it reaches: over an arch it narrows to inside it
    const stretches = floorStretchesOf(c, { x0: floorRear, x1: floorFront, half: zi, y0: o.floor - 0.015, y1: o.floor + 0.015 })
    if (stretches.length === 1 && stretches[0]!.half === zi) c.roundBox(floorFront - floorRear, 0.03, zi * 2, 0.01, MATERIALS.carpet, (floorFront + floorRear) / 2, o.floor, 0)
    else {
      const middle = (floorFront + floorRear) / 2
      const pieces = stretches.map((s) => I.roundedBoxGeometry(s.x1 - s.x0, 0.03, s.half * 2, 0.01).translate((s.x0 + s.x1) / 2 - middle, 0, 0))
      c.add(I.mergeGeometries(pieces), MATERIALS.carpet, middle, o.floor, 0)
      for (const piece of pieces) piece.dispose()
    }
    return n
  }

  // what each of these draws is cabin furniture to a round (`cabin-part.ts`): the seat with its base and headrest, the wheel and its column, the dashboard
  type WheelOptions = { r?: number; tilt?: number; col?: number; mat?: Material } | null
  const drawSeat = kit.seat
  kit.seat = (c: BuildContext, x: number, fl: number, z: number, o?: SeatOptions | null) => markCabin(c.vehicle, 'seat', () => drawSeat(c, x, fl, z, o))
  const drawWheel = kit.steeringWheel
  kit.steeringWheel = (c: BuildContext, x: number, y: number, z: number, o?: WheelOptions) =>
    markCabin(c.vehicle, 'trim', () => {
      const wheel = drawWheel(c, x, y, z, o)
      // what a driver's hands hold and what the steering turns: the rim's radius, the rim turning about the group's own x (the column)
      wheel.userData.steeringWheel = { radius: o?.r || STEERING_WHEEL_RADIUS }
      return wheel
    })
  const drawYoke = kit.yoke
  kit.yoke = (c: BuildContext, x: number, y: number, z: number, o?: { mat?: Material } | null) => markCabin(c.vehicle, 'trim', () => drawYoke(c, x, y, z, o))
  const drawDashboard = kit.dashboard
  kit.dashboard = (c: BuildContext, o: DashboardOptions) => markCabin(c.vehicle, 'trim', () => drawDashboard(c, o))

  const shared = { consoleBox }

  Object.assign(I, shared)

  return shared
}

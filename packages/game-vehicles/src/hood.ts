/** Hoods, engine bays and hinge helpers. */
import type { BufferGeometry, ColorRepresentation, MeshStandardMaterial, Object3D, Vector3 } from './three-types'

import type { LabelArgument } from './context'
import type { CutTest } from './geometry'
import type { BuildContext, Kit } from './types'

/** The engine bay of `kit.engineBay`: firewall and front x, half width, floor and free height, motor, axle x, paint, and the labels and views of the bay. */
export type EngineBaySpec = {
  x0: number
  x1: number
  zw: number
  floor: number
  top: number
  motor?: string
  axle?: number
  col?: ColorRepresentation
  label?: LabelArgument
  turbo?: boolean
  view?: unknown
}

/** How far a hood drawn from the hull is raised over the hull, metres. */
const HOOD_LIFT = 0.008
/** How much narrower and shorter than its opening a hood is by default, metres (both gaps together). */
const HOOD_GAP = 0.022
/** The flange round a hood's opening: how far over the paint it rises (just under the raised hood) and how far it drops, metres. */
const FLANGE_UP = HOOD_LIFT - 0.001
const FLANGE_DOWN = 0.04
/** The flange's foot turns in under the hood this far, metres, so a look down the gap along the seam ends on it: wider than the gap. */
const FLANGE_FOOT = 0.03
/** A strut tower rises at least this over its wheel arch's crown (m): its foot is welded to the arch, its top carries the strut's three bolts. */
const STRUT_TOWER_LEAST = 0.04
/** Kept between a strut tower's bolts and the closed hood above them (m). */
const STRUT_TOWER_HOOD_GAP = 0.03

export function installHood(kit: Kit) {
  const THREE = kit.THREE
  const V3 = THREE.Vector3
  const PI = Math.PI
  const I = kit._
  const { makeMaterial, MATERIALS, crease, cutGeometry } = I

  const FLANGE = makeMaterial('#101112', { roughness: 0.9, side: THREE.DoubleSide })
  /* The hood is raised over its opening and stops short of it (HOOD_LIFT, the gap): a wall stands on the opening's edge, from just under
     the hood down into the body, and its foot turns in under the hood, so the gap shows a dark channel and not the world through the
     engine bay, also when looked down along the seam. */
  function flangeRound(c: BuildContext, skin: BufferGeometry) {
    const p = skin.attributes.position
    const index = skin.getIndex()
    const count = index ? index.count : p.count
    const key = (i: number) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`
    const edges = new Map<string, [number, number, number, number]>()
    for (let t = 0; t + 2 < count; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = index ? index.getX(t + e) : t + e
        const b = index ? index.getX(t + ((e + 1) % 3)) : t + ((e + 1) % 3)
        const inner = index ? index.getX(t + ((e + 2) % 3)) : t + ((e + 2) % 3)
        const ka = key(a)
        const kb = key(b)
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
        const seen = edges.get(k)
        if (seen) seen[2]++
        else edges.set(k, [a, b, 1, inner])
      }
    const pos: number[] = []
    const rim: [number, number, number, number][] = []
    for (const [a, b, n, inner] of edges.values()) {
      if (n !== 1) continue
      const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a)
      const bx = p.getX(b), by = p.getY(b), bz = p.getZ(b)
      pos.push(ax, ay + FLANGE_UP, az, ax, ay - FLANGE_DOWN, az, bx, by + FLANGE_UP, bz)
      pos.push(bx, by + FLANGE_UP, bz, ax, ay - FLANGE_DOWN, az, bx, by - FLANGE_DOWN, bz)
      /* across the edge, on the side of the skin (the third corner of its triangle), level */
      let ix = -(bz - az)
      let iz = bx - ax
      const length = Math.hypot(ix, iz)
      if (length < 1e-4) continue
      if (ix * (p.getX(inner) - ax) + iz * (p.getZ(inner) - az) < 0) {
        ix = -ix
        iz = -iz
      }
      rim.push([a, b, ix / length, iz / length])
    }
    /* the foot is mitred: each corner turns in along the mean of its two edges, so the feet of neighbouring edges meet and never overlap */
    const inward = new Map<string, [number, number]>()
    for (const [a, b, ix, iz] of rim)
      for (const v of [a, b]) {
        const sum = inward.get(key(v)) ?? [0, 0]
        inward.set(key(v), [sum[0] + ix, sum[1] + iz])
      }
    const footOf = (v: number, ix: number, iz: number): [number, number] => {
      const [sx, sz] = inward.get(key(v))!
      const along = sx * ix + sz * iz
      if (along < 1e-3) return [ix * FLANGE_FOOT, iz * FLANGE_FOOT]
      const scale = FLANGE_FOOT / Math.max(along / Math.hypot(sx, sz), 0.5) / Math.hypot(sx, sz)
      return [sx * scale, sz * scale]
    }
    for (const [a, b, ix, iz] of rim) {
      const ax = p.getX(a), ya = p.getY(a) - FLANGE_DOWN, az = p.getZ(a)
      const bx = p.getX(b), yb = p.getY(b) - FLANGE_DOWN, bz = p.getZ(b)
      const [fax, faz] = footOf(a, ix, iz)
      const [fbx, fbz] = footOf(b, ix, iz)
      pos.push(ax, ya, az, ax + fax, ya, az + faz, bx, yb, bz)
      pos.push(bx, yb, bz, ax + fax, ya, az + faz, bx + fbx, yb, bz + fbz)
    }
    if (!pos.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    const m = c.add(g, FLANGE)
    m.castShadow = false
    c.deform.push(m)
  }

  /* ================= hood and engine bay ================= */
  /* Hood made from the skin cut out of the hull (shell holes with a tag). o: { x0 (hinge), col, open (rad), hole (extra hole, e.g. blower) } */
  kit.makeHood = function (c: BuildContext, geo: BufferGeometry, o?: { x0?: number; col?: ColorRepresentation; open?: number; hole?: CutTest | null; label?: LabelArgument; noLatch?: boolean; gap?: number } | null) {
    o = o || {}
    if (!geo || !geo.attributes.position.count) return null
    flangeRound(c, geo)
    if (o.hole) geo = cutGeometry(geo, [o.hole]).geo
    geo.computeBoundingBox()
    const bb = geo.boundingBox!.clone()
    const p = geo.attributes.position
    const hx = o.x0 != null ? o.x0 : bb.min.x
    let hy = -1e9
    for (let i = 0; i < p.count; i++) if (p.getX(i) < bb.min.x + 0.08) hy = Math.max(hy, p.getY(i))
    const cx = (bb.min.x + bb.max.x) / 2
    // o.gap: how much narrower and shorter than its opening the hood is, metres (both gaps together; a carmaker's is 4 mm a side)
    const gap = o.gap ?? HOOD_GAP
    const sx = 1 - gap / Math.max(0.3, bb.max.x - bb.min.x)
    const sz = 1 - gap / Math.max(0.3, bb.max.z - bb.min.z)
    for (let i = 0; i < p.count; i++) {
      p.setX(i, cx + (p.getX(i) - cx) * sx)
      p.setZ(i, p.getZ(i) * sz)
      p.setY(i, p.getY(i) + HOOD_LIFT)
    }
    geo.translate(-hx, -hy, 0)
    const under = geo.clone()
    under.translate(0, -0.022, 0)
    crease(under, 42)
    crease(geo, 42)
    const piv = new THREE.Group()
    piv.position.set(hx, hy, 0)
    c.vehicle.add(piv)
    const top = new THREE.Mesh(geo, c.paint(o.col || c.meta.color || '#6a6a6a'))
    top.castShadow = true
    top.receiveShadow = true
    piv.add(top)
    const bot = new THREE.Mesh(under, MATERIALS.hoodLiner)
    piv.add(bot)
    c.deform.push(top, bot)
    c.hood = {
      piv: piv,
      ang: 0,
      target: 0,
      open: o.open || 1.05,
      latch: 0,
      x0: hx,
      x1: bb.max.x,
      y: hy,
      yMin: bb.min.y,
      zw: bb.max.z,
      label: o.label,
      noLatch: !!o.noLatch,
      lift: HOOD_LIFT,
    }
    c.part('hood', { key: 'hood' }, piv, new V3((hx + bb.max.x) / 2, hy, 0), 0.9)
    return c.hood
  }
  /* Turns any set of meshes into a hinged hood (tractor, truck). pivot in c.vehicle; axis "z" (front rises). */
  kit.hinge = function (c: BuildContext, objs: readonly Object3D[], pivot: Vector3, o?: { open?: number; len?: number; zw?: number; sign?: number; bayLabel?: LabelArgument; noLatch?: boolean; label?: LabelArgument } | null) {
    o = o || {}
    const piv = new THREE.Group()
    piv.position.copy(pivot)
    c.vehicle.add(piv)
    objs.forEach(function (m) {
      if (m.parent) m.parent.remove(m)
      m.position.sub(pivot)
      piv.add(m)
    })
    c.hood = {
      piv: piv,
      ang: 0,
      target: 0,
      open: o.open || 1.0,
      latch: 0,
      x0: pivot.x,
      x1: pivot.x + (o.len || 1),
      y: pivot.y,
      yMin: pivot.y,
      zw: o.zw || 0.5,
      sign: o.sign || 1,
      label: o.bayLabel,
      noLatch: !!o.noLatch,
    }
    c.part('hood', o.label || { key: 'hood' }, piv, pivot.clone().add(new V3((o.len || 1) / 2, 0, 0)), 0.9)
    return c.hood
  }
  /** The top of the body shell's wheel arch over an axle at x (the shell tags its arches), or undefined with no arch there. */
  function archCrownAt(c: BuildContext, x: number): number | undefined {
    let crown: number | undefined
    c.vehicle.traverse((o) => {
      const arches = o.userData.wheelArches as number[][] | undefined
      for (const a of arches ?? []) if (Math.abs(a[0]! - x) < a[2]! / 2) crown = Math.max(crown ?? -Infinity, a[1]! + a[2]!)
    })
    return crown
  }
  /* Engine bay. o: { x0 (firewall), x1 (front), zw (half width), floor, top (free height under the hood), motor: gasoline|diesel|electric|v8 (with blower)|v8_na (naturally aspirated V8), axle (axle x, strut towers), col, frunk } */
  kit.engineBay = function (c: BuildContext, o: EngineBaySpec) {
    const x0 = o.x0
    const x1 = o.x1
    const zw = o.zw
    const fl = o.floor
    const top = Math.max(o.top, fl + 0.22)
    const mot = o.motor || 'gasoline'
    const L = x1 - x0
    const H = top - fl
    const cx = (x0 + x1) / 2
    const paint = c.paint(o.col || c.meta.color || '#666')
    const out: Record<string, Vector3> = {}
    /* the floor and the side walls start at the firewall's face and the walls stop 4 mm short of the floor's front: no face on another's (CLAUDE.md §13) */
    c.roundBox(L - 0.03, 0.03, 2 * zw, 0.01, MATERIALS.bay, cx + 0.015, fl, 0)
    c.roundBox(0.03, H + 0.04, 2 * zw, 0.01, MATERIALS.bay, x0 + 0.015, fl + H / 2, 0)
    ;[1, -1].forEach(function (s) {
      c.roundBox(L - 0.034, H * 0.75, 0.03, 0.01, MATERIALS.bay, x0 + 0.03 + (L - 0.034) / 2, fl + H * 0.37, s * zw)
    })
    const rx = x1 - 0.06
    const rh = H * 0.82
    const rad = c.roundBox(0.05, rh, zw * 1.5, 0.012, MATERIALS.radiator, rx, fl + rh / 2 + 0.02, 0)
    for (let f = 0; f < 6; f++) c.roundBox(0.062, 0.006, zw * 1.46, 0.002, MATERIALS.steel, rx, fl + 0.06 + (f * (rh - 0.06)) / 6, 0)
    c.roundBox(0.07, 0.04, zw * 1.5, 0.015, MATERIALS.plastic, rx, fl + rh + 0.03, 0)
    out.rad = new V3(rx, fl + rh / 2, 0)
    const fanR = Math.min(rh * 0.42, zw * 0.45)
    const fg = new THREE.Group()
    fg.position.set(rx - 0.06, fl + rh / 2 + 0.02, 0)
    c.vehicle.add(fg)
    c.add(new THREE.TorusGeometry(fanR, 0.012, 6, 24), MATERIALS.plastic, 0, 0, 0, fg).rotation.y = PI / 2
    for (let b = 0; b < 7; b++) {
      const bl = c.roundBox(
        0.012,
        fanR * 0.85,
        0.06,
        0.006,
        MATERIALS.plastic,
        0,
        Math.cos((b / 7) * PI * 2) * fanR * 0.45,
        Math.sin((b / 7) * PI * 2) * fanR * 0.45,
        { parent: fg },
      )
      bl.rotation.x = (-b / 7) * PI * 2
      bl.rotation.y = 0.35
    }
    c.cylinder(fanR * 0.2, fanR * 0.2, 0.05, MATERIALS.steel, 0, 0, 0, 'x', { parent: fg })
    if (o.axle != null && o.axle > x0 && o.axle < x1)
      [1, -1].forEach(function (s) {
        // the painted tower stands on the wheel arch's crown: below it is the lined wheel well, where paint would show from outside
        // where the arch's crown stands high in the bay, the tower rises from it and its bolts stay on its top, under the hood
        const towerFoot = Math.max(fl, archCrownAt(c, o.axle!) ?? fl),
          towerTop = Math.min(fl + H - STRUT_TOWER_HOOD_GAP, Math.max(fl + H * 0.7, towerFoot + STRUT_TOWER_LEAST))
        c.cylinder(0.09, 0.12, towerTop - towerFoot, paint, o.axle, (towerTop + towerFoot) / 2, s * (zw - 0.12), null, { seg: 16 })
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * PI * 2
          c.cylinder(0.012, 0.012, 0.02, MATERIALS.steel, o.axle! + Math.cos(a) * 0.055, towerTop + 0.01, s * (zw - 0.12) + Math.sin(a) * 0.055)
        }
      })
    function reservoir(x: number, y: number, z: number, w: number, h: number, d: number, shell: MeshStandardMaterial, liq: MeshStandardMaterial, cap: MeshStandardMaterial) {
      c.roundBox(w, h, d, 0.02, shell, x, y, z).castShadow = false
      if (liq) c.roundBox(w * 0.85, h * 0.55, d * 0.85, 0.015, liq, x, y - h * 0.18, z)
      c.cylinder(0.026, 0.026, 0.025, cap, x, y + h / 2 + 0.012, z)
    }
    function battery(x: number, y: number, z: number, sc?: number | undefined) {
      sc = sc || 1
      x = Math.max(x, x0 + 0.034 + 0.1 * sc) // clear of the firewall (0.03 thick), never with a face on its front (CLAUDE.md §13)
      c.roundBox(0.2 * sc, 0.15 * sc, 0.15 * sc, 0.015, makeMaterial('#1a1b1c', { roughness: 0.5 }), x, y, z)
      c.roundBox(0.2 * sc + 0.008, 0.012, 0.15 * sc + 0.008, 0.005, makeMaterial('#2e3a6a', { roughness: 0.5 }), x, y + 0.04 * sc, z) // the label band 4 mm proud of the case's sides
      c.cylinder(0.016, 0.018, 0.03, MATERIALS.postRed, x + 0.06 * sc, y + 0.09 * sc, z + 0.045 * sc)
      c.cylinder(0.016, 0.018, 0.03, MATERIALS.postBlack, x + 0.06 * sc, y + 0.09 * sc, z - 0.045 * sc)
      c.tube(
        [
          [x + 0.06 * sc, y + 0.1 * sc, z + 0.045 * sc],
          [x + 0.1, y + 0.13, z + 0.1],
          [x + 0.2, y + 0.05, z + 0.12],
        ],
        0.01,
        MATERIALS.postRed,
        { seg: 12, rs: 5 },
      )
      return new V3(x, y, z)
    }
    const uy = Math.min(top - 0.03, fl + H * 0.75)
    reservoir(x0 + 0.12, uy - 0.04, -zw * 0.55, 0.07, 0.06, 0.07, MATERIALS.coolant, makeMaterial('#c9b26a', { roughness: 0.3 }), MATERIALS.yellow)
    reservoir(x1 - 0.2, fl + H * 0.45, zw * 0.72, 0.12, 0.13, 0.1, MATERIALS.washer, makeMaterial('#3f8fc0', { roughness: 0.3 }), MATERIALS.capBlue)
    c.roundBox(0.12, 0.07, 0.13, 0.015, MATERIALS.plastic, x0 + 0.18, uy - 0.02, -zw * 0.78)
    c.roundBox(0.116, 0.006, 0.126, 0.003, MATERIALS.dark, x0 + 0.18, uy + 0.017, -zw * 0.78) // the lid 2 mm inside the box's sides
    if (mot === 'electric') {
      const fx0 = x0 + L * 0.4
      const fx1 = x1 - 0.14
      const fw = zw * 1.5
      const fh = H * 0.65
      const fy = fl + 0.02
      c.roundBox(fx1 - fx0, 0.02, fw, 0.01, MATERIALS.carpet, (fx0 + fx1) / 2, fy + 0.02, 0)
      ;[
        [fx0, 0],
        [fx1, 0],
      ].forEach(function (p) {
        c.roundBox(0.025, fh, fw, 0.01, MATERIALS.plastic, p[0], fy + fh / 2, 0)
      })
      ;[1, -1].forEach(function (s) {
        c.roundBox(fx1 - fx0, fh, 0.025, 0.01, MATERIALS.plastic, (fx0 + fx1) / 2, fy + fh / 2, (s * fw) / 2)
      })
      const ix = x0 + L * 0.2
      const iy = fl + H * 0.35
      c.roundBox(L * 0.24, H * 0.42, zw * 0.9, 0.03, makeMaterial('#9aa1a6', { metalness: 0.7, roughness: 0.35 }), ix, iy, zw * 0.1)
      for (let fin = 0; fin < 5; fin++)
        c.roundBox(
          L * 0.22,
          0.03,
          0.012,
          0.004,
          makeMaterial('#b8bec2', { metalness: 0.7, roughness: 0.3 }),
          ix,
          iy + H * 0.21 + 0.012,
          zw * 0.1 - zw * 0.36 + fin * zw * 0.18,
        )
      c.text(kit.t('texts.high_voltage'), L * 0.2, 0.05, ix, iy + H * 0.215 + 0.008, zw * 0.1, '+y', {
        fg: '#121212',
        bg: '#f0a01e',
        w: 512,
        h: 128,
        size: 0.55,
      })
      ;[-0.12, 0.12].forEach(function (dz) {
        c.tube(
          [
            [ix - L * 0.1, iy - H * 0.1, zw * 0.1 + dz],
            [ix - L * 0.14, fl + 0.06, zw * 0.1 + dz * 1.5],
            [x0 + 0.04, fl + 0.03, dz * 2],
          ],
          0.022,
          MATERIALS.hv,
          { seg: 16, rs: 6 },
        )
      })
      c.tube(
        [
          [ix + L * 0.12, iy, zw * 0.5],
          [fx0 - 0.03, iy + 0.02, zw * 0.7],
          [rx - 0.1, fl + rh * 0.8, zw * 0.6],
        ],
        0.016,
        MATERIALS.hose,
        { seg: 16, rs: 6 },
      )
      battery(x0 + 0.14, fl + H * 0.25, -zw * 0.55, 0.65)
      reservoir(x0 + 0.13, fl + H * 0.62, zw * 0.72, 0.1, 0.1, 0.08, MATERIALS.coolant, MATERIALS.coolantLiq, MATERIALS.postBlack)
      out.motor = new V3(ix, iy, 0)
      out.inverter = new V3(ix, iy, 0)
      out.frunk = new V3((fx0 + fx1) / 2, fy, 0)
    } else if (mot === 'v8' || mot === 'v8_na') {
      const bx = cx - L * 0.05
      const by = fl + H * 0.3
      const bl = L * 0.55
      c.roundBox(bl, H * 0.45, zw * 0.7, 0.04, makeMaterial('#2f5a8a', { metalness: 0.5, roughness: 0.4 }), bx, by, 0)
      ;[1, -1].forEach(function (s) {
        c.roundBox(bl * 0.9, 0.07, zw * 0.32, 0.03, MATERIALS.chrome, bx, by + H * 0.25, s * zw * 0.3, { rot: [s * 0.5, 0, 0] })
        for (let h2 = 0; h2 < 4; h2++)
          c.tube(
            [
              [bx - bl * 0.35 + h2 * bl * 0.23, by, s * zw * 0.38],
              [bx - bl * 0.35 + h2 * bl * 0.23, by - 0.08, s * zw * 0.7],
              [bx - bl * 0.3, fl + 0.05, s * zw * 0.85],
            ],
            0.02,
            MATERIALS.chrome,
            { seg: 12, rs: 6 },
          )
      })
      let bly = top - 0.02
      if (mot === 'v8') {
        c.roundBox(bl * 0.75, 0.22, zw * 0.42, 0.04, MATERIALS.chrome, bx, bly, 0)
        for (let rb2 = 0; rb2 < 6; rb2++) c.roundBox(bl * 0.75, 0.012, 0.012, 0.004, MATERIALS.steel, bx, bly + 0.03, -zw * 0.18 + rb2 * zw * 0.072)
        c.roundBox(0.2, 0.16, 0.24, 0.03, MATERIALS.chrome, bx + 0.02, bly + 0.19, 0)
        ;[-0.06, 0.06].forEach(function (dz) {
          c.roundBox(0.07, 0.1, 0.09, 0.02, MATERIALS.dark, bx + 0.09, bly + 0.2, dz)
        })
      } else {
        /* modern naturally aspirated V8: low intake manifold with plastic cover, throttle body and duct to the air filter box */
        bly = Math.min(top - 0.06, by + H * 0.42)
        c.roundBox(bl * 0.62, 0.09, zw * 0.4, 0.035, MATERIALS.cover, bx, bly, 0)
        c.roundBox(bl * 0.5, 0.012, zw * 0.3, 0.005, MATERIALS.plastic, bx, bly + 0.05, 0)
        c.cylinder(0.055, 0.055, 0.06, MATERIALS.steel, bx + bl * 0.36, bly, 0, 'x')
        c.tube(
          [
            [bx + bl * 0.39, bly, 0],
            [bx + bl * 0.5, bly + 0.02, zw * 0.25],
            [x0 + L * 0.82, fl + H * 0.55, zw * 0.55],
          ],
          0.045,
          MATERIALS.hose,
          { seg: 14, rs: 8 },
        )
        c.roundBox(0.26, 0.14, 0.22, 0.03, MATERIALS.plastic, x0 + L * 0.82, fl + H * 0.5, zw * 0.62)
      }
      c.cylinder(0.07, 0.07, 0.04, MATERIALS.steel, bx + bl * 0.4, by + H * 0.2, 0, 'x')
      c.tube(
        [
          [bx + bl * 0.42, by + H * 0.2 + 0.07, 0],
          [bx + bl * 0.42, bly + 0.06, 0],
        ],
        0.012,
        MATERIALS.hose,
        { seg: 4, rs: 5 },
      )
      battery(x0 + 0.16, fl + 0.1, zw * 0.62)
      out.motor = new V3(bx, by, 0)
      if (mot === 'v8') out.blower = new V3(bx, bly, 0)
    } else {
      const ex = x0 + L * 0.48
      const bh = H * 0.5
      const bz = zw * 0.95
      const ey = fl + 0.04 + bh / 2
      const eb = Math.min(0.42, L * 0.36)
      c.roundBox(eb, bh, bz, 0.03, MATERIALS.block, ex, ey, -zw * 0.1)
      const cover = mot === 'diesel' ? makeMaterial('#2b2d30', { metalness: 0.3, roughness: 0.4 }) : MATERIALS.cover
      c.roundBox(eb * 0.82, 0.07, bz * 0.92, 0.03, cover, ex, ey + bh / 2 + 0.03, -zw * 0.1)
      for (let rib = 0; rib < 4; rib++)
        c.roundBox(eb * 0.7, 0.012, 0.014, 0.004, MATERIALS.steel, ex, ey + bh / 2 + 0.07, -zw * 0.1 - bz * 0.36 + rib * bz * 0.24)
      c.cylinder(0.03, 0.03, 0.028, MATERIALS.yellow, ex - eb * 0.2, ey + bh / 2 + 0.08, -zw * 0.1 + bz * 0.28)
      const plx = ex + eb / 2 + 0.07
      const ply = ey + bh * 0.1
      c.roundBox(0.07, bh * 0.4, bz * 0.7, 0.02, MATERIALS.block, plx, ply, -zw * 0.1)
      for (let rn = 0; rn < 4; rn++) {
        const rz = -zw * 0.1 - bz * 0.3 + rn * bz * 0.2
        c.tube(
          [
            [ex + eb * 0.3, ey + bh / 2 + 0.02, rz],
            [plx - 0.02, ey + bh / 2 + 0.03, rz],
            [plx, ply + bh * 0.15, rz],
          ],
          0.018,
          MATERIALS.block,
          { seg: 10, rs: 6 },
        )
      }
      const afx = x1 - L * 0.32
      const afy = Math.min(top - 0.07, fl + H * 0.7)
      c.roundBox(0.22, 0.1, 0.26, 0.03, MATERIALS.plastic, afx, afy, zw * 0.5)
      c.roundBox(0.224, 0.012, 0.264, 0.004, MATERIALS.dark, afx, afy + 0.01, zw * 0.5) // the seam band 2 mm proud of the box's sides
      c.tube(
        [
          [afx - 0.11, afy, zw * 0.4],
          [plx + 0.02, afy, zw * 0.15],
          [plx, ply + bh * 0.2, -zw * 0.1 + bz * 0.35],
        ],
        0.04,
        MATERIALS.hose,
        { seg: 16, rs: 8 },
      )
      out.batt = battery(x0 + L * 0.2, fl + 0.1, zw * 0.62)
      reservoir(x0 + L * 0.22, fl + H * 0.6, -zw * 0.65, 0.12, 0.12, 0.1, MATERIALS.coolant, MATERIALS.coolantLiq, MATERIALS.postBlack)
      c.tube(
        [
          [rx - 0.03, fl + rh * 0.85, -zw * 0.3],
          [ex + eb * 0.6, ey + bh * 0.3, -zw * 0.4],
          [ex + eb / 2, ey + bh * 0.2, -zw * 0.3],
        ],
        0.025,
        MATERIALS.hose,
        { seg: 14, rs: 6 },
      )
      c.tube(
        [
          [rx - 0.03, fl + 0.06, zw * 0.2],
          [ex + eb * 0.7, fl + 0.05, 0],
          [ex + eb / 2, ey - bh * 0.3, -zw * 0.2],
        ],
        0.025,
        MATERIALS.hose,
        { seg: 14, rs: 6 },
      )
      if (mot === 'diesel' && o.turbo !== false) {
        const tx = ex - eb * 0.1
        const ty = ey + bh * 0.1
        const tz = zw * 0.35
        const snail = c.add(new THREE.TorusGeometry(0.06, 0.035, 10, 20), makeMaterial('#8a8478', { metalness: 0.7, roughness: 0.5 }), tx, ty, tz)
        snail.rotation.x = PI / 2
        c.cylinder(0.045, 0.05, 0.08, makeMaterial('#7b756b', { metalness: 0.7, roughness: 0.5 }), tx, ty + 0.05, tz)
        const icx = ex + eb * 0.1
        const icy = ey + bh / 2 + 0.13
        c.roundBox(0.22, 0.05, bz * 0.6, 0.015, makeMaterial('#a7adb1', { metalness: 0.7, roughness: 0.35 }), icx, Math.min(icy, top - 0.04), -zw * 0.05)
        c.tube(
          [
            [tx, ty + 0.09, tz],
            [tx + 0.05, Math.min(icy, top - 0.04), tz],
            [icx - 0.08, Math.min(icy, top - 0.04), zw * 0.15],
          ],
          0.025,
          MATERIALS.steel,
          { seg: 10, rs: 6 },
        )
        out.turbo = new V3(tx, ty, tz)
      }
      out.motor = new V3(ex, ey, -zw * 0.1)
    }
    c.part('engine', { key: mot === 'electric' ? 'engine_electric' : 'engine' }, null, out.motor, 1.0)
    c.part('radiator', { key: 'radiator' }, rad, out.rad, 0.9)
    c.meta.bay = {
      x0: x0,
      x1: x1,
      zw: zw,
      floor: fl,
      top: top,
      motor: mot,
      center: new V3(cx, fl + H * 0.5, 0),
      label: o.label,
      turbo: o.turbo,
      view: o.view,
    }
    return out
  }

  const shared = {}

  Object.assign(I, shared)

  return shared
}

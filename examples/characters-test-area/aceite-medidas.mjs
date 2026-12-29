// What `aceite-golpes.mjs` reads off the page, frame by frame: the bodies as they are DRAWN (the triangles of their skins), never the shell the blows themselves are solved against, so the reading does
// not repeat a mistake of the solver. Serialised into the page: nothing outside `installMeasures` may be used.

/** Installs `window.__aceite`. @param {{ target: string }} options */
export function installMeasures({ target }) {
  const w = /** @type {any} */ (window)
  const play = w.__mannequin.play
  const room = w.__testRoom
  const joints = new Set(play.avatar.mannequin.nodes.keys())
  /** Points of a skin farther apart than this are filled in (metres), and nearer than this are one. */
  const FILL = 0.015
  const SAME = 0.008
  /** Pieces smaller than this are details of a face, not a body to be inside of. */
  const SMALL = 0.02
  /** @param {string} joint @param {any} mesh */
  const partOf = (joint, mesh) => {
    if (/^(wrist|index|middle|ring|little|thumb)/.test(joint)) return 'mao'
    if (/^elbow/.test(joint)) return mesh.userData.joint ? 'cotovelo' : 'antebraco'
    if (/^shoulder/.test(joint)) return mesh.userData.joint ? 'ombro' : 'braco'
    if (/^clavicle/.test(joint)) return 'ombro'
    if (/^(head|neck)/.test(joint)) return 'cabeca'
    return /^(pelvis|lumbar|thoracic)/.test(joint) ? 'tronco' : 'perna'
  }
  /** @typedef {{ mesh: any, joint: string, part: string, side: string, tris: Float32Array, points: Float32Array, box: any, radius: number, centre: any, limb: boolean, leg: boolean, version: number }} Piece */
  /** The skins of the body under `root` that are drawn; `legs`: its legs strike too (their points are read). @param {any} root @param {boolean} [legs] @returns {Piece[]} */
  const piecesOf = (root, legs = false) => {
    /** @type {Piece[]} */
    const pieces = []
    root.traverse((/** @type {any} */ mesh) => {
      if (!mesh.isMesh || !mesh.geometry?.attributes.position) return
      let joint = ''
      for (let at = mesh; at && at !== root; at = at.parent) {
        if (at.visible === false || at.name === 'hair') return
        if (!joint && joints.has(at.name)) joint = at.name
      }
      if (!joint) return
      const geometry = mesh.geometry
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const part = partOf(joint, mesh)
      const limb = !['cabeca', 'tronco', 'perna'].includes(part)
      if (!limb && geometry.boundingSphere.radius * mesh.scale.x < SMALL) return
      const position = geometry.attributes.position
      const index = geometry.index
      const count = index ? index.count : position.count
      const tris = new Float32Array(count * 3)
      for (let k = 0; k < count; k++) {
        const v = index ? index.getX(k) : k
        tris[k * 3] = position.getX(v)
        tris[k * 3 + 1] = position.getY(v)
        tris[k * 3 + 2] = position.getZ(v)
      }
      /** @type {number[]} */
      const points = []
      const leg = legs && part === 'perna'
      if (limb || leg) {
        const seen = new Set()
        /** @param {number} x @param {number} y @param {number} z */
        const add = (x, y, z) => {
          const key = `${Math.round(x / SAME)},${Math.round(y / SAME)},${Math.round(z / SAME)}`
          if (seen.has(key)) return
          seen.add(key)
          points.push(x, y, z)
        }
        for (let t = 0; t < tris.length; t += 9) {
          for (let e = 0; e < 3; e++) {
            const a = t + e * 3
            const b = t + ((e + 1) % 3) * 3
            const n = Math.max(1, Math.ceil(Math.hypot(tris[b] - tris[a], tris[b + 1] - tris[a + 1], tris[b + 2] - tris[a + 2]) / FILL))
            for (let s = 0; s < n; s++) add(tris[a] + ((tris[b] - tris[a]) * s) / n, tris[a + 1] + ((tris[b + 1] - tris[a + 1]) * s) / n, tris[a + 2] + ((tris[b + 2] - tris[a + 2]) * s) / n)
          }
        }
      }
      pieces.push({ mesh, joint, part, side: /[LR]$/.exec(joint)?.[0] ?? '', tris, points: Float32Array.from(points), box: geometry.boundingBox.clone(), radius: geometry.boundingSphere.radius, centre: geometry.boundingSphere.center.clone(), limb, leg, version: position.version })
    })
    return pieces
  }
  /** A skin the body bends as it moves (the lower trunk's vertices follow the legs) is read again when it did. @param {readonly Piece[]} pieces */
  const refresh = (pieces) => {
    for (const piece of pieces) {
      const { position } = piece.mesh.geometry.attributes
      if (piece.version === position.version) continue
      piece.version = position.version
      const { index } = piece.mesh.geometry
      piece.box.makeEmpty()
      for (let k = 0; k < piece.tris.length / 3; k++) {
        const v = index ? index.getX(k) : k
        piece.box.expandByPoint(vector.set(position.getX(v), position.getY(v), position.getZ(v)))
        vector.toArray(piece.tris, k * 3)
      }
      piece.box.getCenter(piece.centre)
      piece.radius = piece.box.max.distanceTo(piece.centre)
    }
  }
  /** Whether a point is inside the skin: the solid angle the triangles take of it (a skin open at a seam still answers). @param {Float32Array} t @param {number} x @param {number} y @param {number} z */
  const inside = (t, x, y, z) => {
    let sum = 0
    for (let k = 0; k < t.length; k += 9) {
      const ax = t[k] - x, ay = t[k + 1] - y, az = t[k + 2] - z
      const bx = t[k + 3] - x, by = t[k + 4] - y, bz = t[k + 5] - z
      const cx = t[k + 6] - x, cy = t[k + 7] - y, cz = t[k + 8] - z
      const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz)
      const det = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
      sum += Math.atan2(det, la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb)
    }
    return Math.abs(sum) > Math.PI
  }
  /** The square of the distance from a point to a triangle (Ericson). @param {Float32Array} t @param {number} k @param {number} px @param {number} py @param {number} pz */
  const toTriangle = (t, k, px, py, pz) => {
    const ax = t[k], ay = t[k + 1], az = t[k + 2]
    const abx = t[k + 3] - ax, aby = t[k + 4] - ay, abz = t[k + 5] - az
    const acx = t[k + 6] - ax, acy = t[k + 7] - ay, acz = t[k + 8] - az
    const apx = px - ax, apy = py - ay, apz = pz - az
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
    const aa = abx * abx + aby * aby + abz * abz, ab = abx * acx + aby * acy + abz * acz, cc = acx * acx + acy * acy + acz * acz
    const den = aa * cc - ab * ab
    /** @param {number} u @param {number} v */
    const at = (u, v) => {
      const x = apx - abx * u - acx * v, y = apy - aby * u - acy * v, z = apz - abz * u - acz * v
      return x * x + y * y + z * z
    }
    if (den > 1e-18) {
      const u = (d1 * cc - d2 * ab) / den, v = (d2 * aa - d1 * ab) / den
      if (u >= 0 && v >= 0 && u + v <= 1) return at(u, v)
    }
    /** @param {number} value */
    const clamp = (value) => Math.max(0, Math.min(1, value || 0))
    const e = clamp((aa - ab - d1 + d2) / (aa - 2 * ab + cc))
    return Math.min(at(clamp(d1 / aa), 0), at(0, clamp(d2 / cc)), at(1 - e, e))
  }
  /** @param {Float32Array} t @param {number} x @param {number} y @param {number} z */
  const distance = (t, x, y, z) => {
    let best = Infinity
    for (let k = 0; k < t.length; k += 9) best = Math.min(best, toTriangle(t, k, x, y, z))
    return Math.sqrt(best)
  }
  const matrix = room.camera.matrixWorld.clone()
  const vector = play.avatar.eye().clone()
  const other = vector.clone()
  /** The deepest point of `a` inside `b`, metres. @param {Piece} a @param {Piece} b */
  const depthOf = (a, b) => {
    vector.copy(a.centre).applyMatrix4(a.mesh.matrixWorld)
    other.copy(b.centre).applyMatrix4(b.mesh.matrixWorld)
    const scale = b.mesh.matrixWorld.getMaxScaleOnAxis()
    if (vector.distanceTo(other) > a.radius * a.mesh.matrixWorld.getMaxScaleOnAxis() + b.radius * scale) return 0
    matrix.copy(b.mesh.matrixWorld).invert().multiply(a.mesh.matrixWorld)
    let deepest = 0
    for (let k = 0; k < a.points.length; k += 3) {
      vector.set(a.points[k], a.points[k + 1], a.points[k + 2]).applyMatrix4(matrix)
      if (!b.box.containsPoint(vector)) continue
      const { min, max } = b.box
      // no deeper than the box lets it be: only a point that can beat the deepest is asked
      if (Math.min(vector.x - min.x, max.x - vector.x, vector.y - min.y, max.y - vector.y, vector.z - min.z, max.z - vector.z) * scale <= deepest) continue
      if (!inside(b.tris, vector.x, vector.y, vector.z)) continue
      deepest = Math.max(deepest, distance(b.tris, vector.x, vector.y, vector.z) * scale)
    }
    return deepest
  }
  const mm = (/** @type {number} */ metres) => Math.round(metres * 1000)
  const mine = piecesOf(play.avatar.root, true)
  /** @type {Piece[]} */
  let theirs = []
  /** @type {any} */
  let targetRoot = null
  let who = target
  /** @type {any} */
  let record = null
  const bodyOf = () => play.others.find((/** @type {any} */ body) => body.id === who && !body.pair)
  const nodeOf = (/** @type {string} */ joint) => targetRoot.getObjectByName(joint)
  const quaternion = room.camera.quaternion.clone()
  /** @param {any} node @returns {{ p: number[], q: number[] }} */
  const placeOf = (node) => {
    node.updateWorldMatrix(true, false)
    node.matrixWorld.decompose(vector, quaternion, other)
    return { p: vector.toArray(), q: quaternion.toArray() }
  }
  /** What strikes against the skin of the other body: how far (0 inside) and which piece. @param {(piece: Piece) => boolean} strikes */
  const limbOnSkin = (strikes) => {
    let best = Infinity
    let joint = ''
    let height = 0
    for (const a of mine) {
      if (!strikes(a)) continue
      for (const b of theirs) {
        vector.copy(a.centre).applyMatrix4(a.mesh.matrixWorld)
        other.copy(b.centre).applyMatrix4(b.mesh.matrixWorld)
        const scale = b.mesh.matrixWorld.getMaxScaleOnAxis()
        if (vector.distanceTo(other) - a.radius - b.radius * scale > best) continue
        matrix.copy(b.mesh.matrixWorld).invert().multiply(a.mesh.matrixWorld)
        for (let k = 0; k < a.points.length; k += 9) {
          vector.set(a.points[k], a.points[k + 1], a.points[k + 2]).applyMatrix4(matrix)
          const d = b.box.containsPoint(vector) && inside(b.tris, vector.x, vector.y, vector.z) ? 0 : distance(b.tris, vector.x, vector.y, vector.z) * scale
          if (d < best) {
            best = d
            joint = b.joint
            height = vector.applyMatrix4(b.mesh.matrixWorld).y
          }
        }
      }
    }
    return { mm: mm(best), joint, altura: Math.round(height * 100) / 100 }
  }
  /** The hand of a side past the wrist, and the leg of a side from the knee down. @param {string} side */
  const fistOnSkin = (side) => limbOnSkin((a) => a.part === 'mao' && a.side === side && !/^wrist/.test(a.joint))
  const footOnSkin = (/** @type {string} */ side) => limbOnSkin((a) => a.leg && a.side === side && !/^hip/.test(a.joint))
  /** Both palms: the farther one. */
  const palmsOnSkin = () => [fistOnSkin('L'), fistOnSkin('R')].reduce((a, b) => (a.mm > b.mm ? a : b))
  /** What the blow in flight is thrown at: a punch, a kick or the shove. */
  const lockOf = () => {
    const { fight } = play
    if (/^kick_/.test(fight.strike ?? '')) return fight.kick
    return fight.strike === 'shove_two_hands' ? fight.shove && { body: fight.shove.body, region: fight.shove.place } : fight.punch
  }
  /** What the line meets first on the other body. @param {number[]} from @param {number[]} along */
  const meets = (from, along) => hitBy(from, along).joint
  /** The same and how far along (shares of `along`). @param {number[]} from @param {number[]} along */
  const hitBy = (from, along) => {
    let best = Infinity
    let joint = null
    for (const b of theirs) {
      matrix.copy(b.mesh.matrixWorld).invert()
      const o = vector.fromArray(from).applyMatrix4(matrix).clone()
      const d = vector.set(from[0] + along[0], from[1] + along[1], from[2] + along[2]).applyMatrix4(matrix).sub(o)
      const t = b.tris
      for (let k = 0; k < t.length; k += 9) {
        const e1 = [t[k + 3] - t[k], t[k + 4] - t[k + 1], t[k + 5] - t[k + 2]], e2 = [t[k + 6] - t[k], t[k + 7] - t[k + 1], t[k + 8] - t[k + 2]]
        const px = d.y * e2[2] - d.z * e2[1], py = d.z * e2[0] - d.x * e2[2], pz = d.x * e2[1] - d.y * e2[0]
        const det = e1[0] * px + e1[1] * py + e1[2] * pz
        if (Math.abs(det) < 1e-14) continue
        const sx = o.x - t[k], sy = o.y - t[k + 1], sz = o.z - t[k + 2]
        const u = (sx * px + sy * py + sz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = sy * e1[2] - sz * e1[1], qy = sz * e1[0] - sx * e1[2], qz = sx * e1[1] - sy * e1[0]
        const v = (d.x * qx + d.y * qy + d.z * qz) / det
        if (v < 0 || u + v > 1) continue
        const along2 = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det
        if (along2 > 0 && along2 < best) {
          best = along2
          joint = b.joint
        }
      }
    }
    return { joint, far: best }
  }
  /** The camera that draws, its matrix (the shoulder view only moves the camera for the render). */
  const cameraNow = () => {
    const back = room.applyCamera()
    room.camera.updateMatrixWorld(true)
    const elements = [...room.camera.matrixWorld.elements]
    back()
    room.camera.updateMatrixWorld(true)
    return elements
  }
  /**
   * Where each region is aimed at (world): on the skin that faces the player, at the height of the region (a line down to a point inside the body crosses the skin a palm higher, on the region above).
   * @param {string} region
   */
  const pointOf = (region) => {
    const p = insideOf(region)
    // on the floor a level line crosses the legs before the trunk, and the eye is over the body: the skin on top of the region
    if (lying() && !upright()) {
      const { far: under } = hitBy([p[0], p[1] + 1, p[2]], [0, -1, 0])
      return under < 1 ? [p[0], p[1] + 1 - under, p[2]] : p
    }
    const me = room.playerPosition
    const l = Math.hypot(me[0] - p[0], me[2] - p[2]) || 1
    const way = [(me[0] - p[0]) / l, 0, (me[2] - p[2]) / l]
    const { far } = hitBy([p[0] + way[0], p[1], p[2] + way[2]], [-way[0], 0, -way[2]])
    return region === 'cabeca' || !(far < 1) ? p : [p[0] + way[0] * (1 - far), p[1], p[2] + way[2] * (1 - far)]
  }
  /** The blows that hit: the play mode counts the shoves apart from the fight's. */
  const hitsNow = () => play.fight.hits + play.shoves.landed
  /** The body is down: it falls, lies or gets up. */
  const lying = () => (play.npcOf(who)?.kick.down ?? null) !== null
  /** Its trunk stands (getting up, on a knee): from above the skin met would be the shoulders'. */
  const upright = () => {
    const low = placeOf(nodeOf('lumbar')).p, high = placeOf(nodeOf('neck')).p
    return high[1] - low[1] > 0.7 * Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2])
  }
  /** The middle of a region, by its joints (world): up is the body's own, along its trunk and its shin, once it is down. @param {string} region */
  const insideOf = (region) => {
    const at = (/** @type {string} */ joint) => placeOf(nodeOf(joint)).p
    const between = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.map((value, k) => (value + b[k]) / 2)
    const along = (/** @type {string} */ low, /** @type {string} */ high) => {
      if (!lying()) return [0, 1, 0]
      const from = at(low)
      const way = at(high).map((value, k) => value - from[k])
      const long = Math.hypot(...way) || 1
      return way.map((value) => value / long)
    }
    const raised = (/** @type {number[]} */ p, /** @type {number[]} */ up, /** @type {number} */ by) => p.map((value, k) => value + up[k] * by)
    const trunk = along('lumbar', 'neck')
    if (region === 'cabeca') return raised(at('head'), along('neck', 'head'), 0.05)
    if (region === 'peito') return raised(between(at('shoulderL'), at('shoulderR')), trunk, -0.1)
    if (region === 'barriga') return raised(at('lumbar'), trunk, 0.06)
    if (region === 'quadril') return at('pelvis')
    if (region === 'coxa') return between(at('hipL'), at('kneeL'))
    return raised(at('kneeL'), along('ankleL', 'kneeL'), -0.12)
  }
  const heights = () => ({ quadril: placeOf(play.avatar.mannequin.nodes.get('pelvis')).p[1], cabeca: placeOf(play.avatar.mannequin.nodes.get('head')).p[1] })

  /** One frame read into the record: the depths, where the other body's head, trunk and forearms are, the sounds. */
  const read = () => {
    const root = play.avatar.root
    root.updateWorldMatrix(true, true)
    targetRoot.updateWorldMatrix(true, true)
    refresh(mine)
    refresh(theirs)
    const frame = record.frames.length
    const own = heights()
    record.low.quadril = Math.min(record.low.quadril, own.quadril)
    record.low.cabeca = Math.min(record.low.cabeca, own.cabeca)
    /** @param {Record<string, any>} into @param {string} part @param {number} depth @param {string} joint */
    const keep = (into, part, depth, joint) => {
      if (frame === 0 && into === record.proprio) record.repouso[part] = Math.max(record.repouso[part] ?? 0, mm(depth))
      if (depth > 0 && mm(depth) > (into[part]?.mm ?? 0)) into[part] = { mm: mm(depth), em: joint, quadro: frame }
    }
    let worst = 0
    for (const a of mine) {
      if (!(a.limb || a.leg) || a.points.length === 0) continue
      for (const b of theirs) {
        const depth = depthOf(a, b)
        worst = Math.max(worst, depth)
        keep(record.alvo, a.part, depth, b.joint)
      }
      // its own body: the hands, the forearms and the elbows in the head, the trunk and the other arm (an upper arm always sits in its own shoulder)
      if (a.leg || a.part === 'braco' || a.part === 'ombro') continue
      for (const b of mine) if (b.part === 'cabeca' || b.part === 'tronco' || (b.limb && b.side !== a.side && b.part !== 'ombro')) keep(record.proprio, a.part, depthOf(a, b), b.joint)
    }
    const fight = play.fight
    record.frames.push({ head: placeOf(nodeOf('head')), trunk: placeOf(nodeOf('thoracic')), arms: [placeOf(nodeOf('wristL')), placeOf(nodeOf('wristR'))], mm: mm(worst) })
    if (fight.contacts > record.contacts) {
      record.contacts = fight.contacts
      const sides = { jab: 'L', hook: 'L', punch_right: 'R', uppercut: 'R' }
      // the blow that reached is the one of the frame before: the next one of a chain starts in the frame of the contact
      const golpe = record.golpe ?? fight.strike
      const punch = record.luta ?? lockOf()
      const side = /** @type {Record<string, string>} */ (sides)[golpe] ?? null
      const kicked = /^kick_[a-z]+_([LR])/.exec(golpe ?? '')?.[1]
      const pele = side ? fistOnSkin(side) : kicked ? footOnSkin(kicked) : golpe === 'shove_two_hands' ? palmsOnSkin() : null
      const pose = play.npcOf(who)
      record.touches.push({ quadro: frame, golpe, corpo: punch?.body ?? null, regiao: punch?.region ?? null, pegou: hitsNow() > record.hits, bloqueou: fight.blocked > record.blocked, pele, estado: pose?.state ?? null })
      record.hits = hitsNow()
      record.blocked = fight.blocked
      record.golpe = fight.strike
      record.luta = lockOf()
      return true
    }
    record.golpe = fight.strike
    record.luta = lockOf()
    return false
  }

  w.__aceite = {
    cameraNow,
    pointOf,
    pieces: () => ({ mine: mine.length, theirs: theirs.length, points: mine.reduce((sum, piece) => sum + piece.points.length / 3, 0) }),
    /** The body the next case is played against. @param {string} id */
    choose(id) {
      who = id
      targetRoot = room.scene.getObjectByName(`play-${id}`)
      targetRoot.updateWorldMatrix(true, true)
      theirs = piecesOf(targetRoot)
    },
    /** What the crosshair (the camera that draws) and the look from the eye meet. */
    aims() {
      const m = cameraNow()
      const eye = room.camera.position.toArray()
      const c = room.camera.matrixWorld.elements
      return { tela: meets([m[12], m[13], m[14]], [-m[8], -m[9], -m[10]]), olho: meets(eye, [-c[8], -c[9], -c[10]]) }
    },
    /** How much of the picture is the player's own trunk (%): what each of a grid of lines from the camera meets first, front faces only as they are drawn. */
    ownTrunk() {
      const m = cameraNow()
      refresh(mine)
      refresh(theirs)
      const shown = [...mine, ...theirs].filter((piece) => {
        for (let at = piece.mesh; at; at = at.parent) if (at.visible === false) return false
        return piece.mesh.layers.test(room.camera.layers)
      })
      const up = Math.tan((room.camera.fov * Math.PI) / 360)
      const wide = up * room.camera.aspect
      let trunk = 0
      const [across, down] = [24, 18]
      const boxes = shown.map((piece) => ({ piece, inverse: piece.mesh.matrixWorld.clone().invert() }))
      for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
        const x = (((i + 0.5) / across) * 2 - 1) * wide, y = (1 - ((j + 0.5) / down) * 2) * up
        let best = Infinity
        let own = false
        for (const { piece, inverse } of boxes) {
          const o = vector.set(m[12], m[13], m[14]).applyMatrix4(inverse).toArray()
          const e = vector.set(m[12] + m[0] * x + m[4] * y - m[8], m[13] + m[1] * x + m[5] * y - m[9], m[14] + m[2] * x + m[6] * y - m[10]).applyMatrix4(inverse).toArray()
          const d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]]
          const c = piece.centre
          const along = ((c.x - o[0]) * d[0] + (c.y - o[1]) * d[1] + (c.z - o[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
          if (Math.hypot(o[0] + d[0] * along - c.x, o[1] + d[1] * along - c.y, o[2] + d[2] * along - c.z) > piece.radius) continue
          const t = piece.tris
          for (let k = 0; k < t.length; k += 9) {
            const ax = t[k + 3] - t[k], ay = t[k + 4] - t[k + 1], az = t[k + 5] - t[k + 2], bx = t[k + 6] - t[k], by = t[k + 7] - t[k + 1], bz = t[k + 8] - t[k + 2]
            const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx
            const det = ax * px + ay * py + az * pz
            if (det < 1e-14) continue
            const sx = o[0] - t[k], sy = o[1] - t[k + 1], sz = o[2] - t[k + 2]
            const u = (sx * px + sy * py + sz * pz) / det
            if (u < 0 || u > 1) continue
            const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax
            const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
            if (v < 0 || u + v > 1) continue
            const far = (bx * qx + by * qy + bz * qz) / det
            if (far > room.camera.near && far < best) {
              best = far
              own = piece.part === 'tronco' && mine.includes(piece)
            }
          }
        }
        if (own) trunk++
      }
      return Math.round((trunk / (across * down)) * 100)
    },
    /** Steps with nothing recorded, everybody fresh. @param {number} count */
    idle(count) {
      room.resume()
      for (let k = 0; k < count; k++) {
        play.fightVitals(who)?.reset()
        play.fightVitals('player')?.reset()
        room.update(1 / 60)
      }
      room.pause()
    },
    start() {
      const fight = play.fight
      record = { frames: [], alvo: {}, proprio: {}, repouso: {}, golpe: null, luta: null, touches: [], contacts: fight.contacts, hits: hitsNow(), blocked: fight.blocked, before: heights(), low: { quadril: Infinity, cabeca: Infinity }, sounds: [...room.bodySoundsPlayed] }
      read()
    },
    /** Steps `count` frames reading each, or until a contact. @param {number} count @param {boolean} untilContact */
    step(count, untilContact) {
      room.resume()
      let touched = false
      for (let k = 0; k < count && !(untilContact && touched); k++) {
        play.fightVitals(who)?.reset()
        play.fightVitals('player')?.reset()
        room.update(1 / 60)
        touched = read() || touched
      }
      room.pause()
      return touched
    },
    finish() {
      const { frames, touches } = record
      /** @param {number[]} a @param {number[]} b */
      const turn = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI
      /** @param {number[]} a @param {number[]} b */
      const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100
      for (const [n, touch] of touches.entries()) {
        const from = frames[Math.max(0, touch.quadro - 1)]
        const until = Math.min(frames.length, touches[n + 1]?.quadro ?? Infinity, touch.quadro + 31)
        const most = { cabecaGraus: 0, troncoGraus: 0, troncoCm: 0, bracoCm: 0, comeca: /** @type {number | null} */ (null) }
        for (let k = touch.quadro; k < until; k++) {
          const now = frames[k]
          const head = turn(from.head.q, now.head.q), trunk = turn(from.trunk.q, now.trunk.q), moved = apart(from.trunk.p, now.trunk.p)
          if (most.comeca === null && (head > 3 || trunk > 2 || moved > 1)) most.comeca = k - touch.quadro
          most.cabecaGraus = Math.max(most.cabecaGraus, head)
          most.troncoGraus = Math.max(most.troncoGraus, trunk)
          most.troncoCm = Math.max(most.troncoCm, moved)
          // what the blow pushed, not what the arm was doing: against where it was going before the contact, and only until a hand could go somewhere by itself (the guard, the place hurt)
          if (k - touch.quadro > 8) continue
          const before = frames[Math.max(0, touch.quadro - 4)]
          for (const side of [0, 1]) {
            const going = from.arms[side].p.map((/** @type {number} */ value, /** @type {number} */ axis) => value + ((value - before.arms[side].p[axis]) / 3) * (k - touch.quadro + 1))
            most.bracoCm = Math.max(most.bracoCm, Math.min(apart(going, now.arms[side].p), apart(from.arms[side].p, now.arms[side].p)))
          }
        }
        touch.reacao = Object.fromEntries(Object.entries(most).map(([key, value]) => [key, value === null ? null : Math.round(value * 10) / 10]))
        touch.fundoNoContato = frames[touch.quadro].mm
      }
      // the list keeps the last 64: what was asked for in the case is what comes after the longest tail of the one before
      const after = [...room.bodySoundsPlayed]
      let kept = Math.min(record.sounds.length, after.length)
      while (kept > 0 && record.sounds.slice(-kept).join() !== after.slice(0, kept).join()) kept--
      return {
        contatos: touches,
        profundidade: { alvo: record.alvo, proprio: record.proprio, repouso: record.repouso, alvoPorQuadro: record.frames.map((/** @type {any} */ f) => f.mm) },
        sons: after.slice(kept),
        abaixou: { quadrilCm: Math.round((record.before.quadril - record.low.quadril) * 1000) / 10, cabecaCm: Math.round((record.before.cabeca - record.low.cabeca) * 1000) / 10 },
        quadros: frames.length,
      }
    },
    distance() {
      const body = bodyOf()
      const me = room.playerPosition
      return Math.round(Math.hypot(me[0] - body.x, me[2] - body.z) * 100) / 100
    },
  }
  return w.__aceite.pieces()
}

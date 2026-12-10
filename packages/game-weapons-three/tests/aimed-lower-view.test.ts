import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WEAPONS, createArsenal } from '@adatechnology/game-weapons'

import { holdOfModel } from '../src/fx/hand-hold'
import { VIEW_HOLD, placeInView, viewKindOf } from '../src/fx/view-hold'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { sightLineOf } from '../src/models/sight-line'

// Aimed in first person, a gun put to the shoulder is seen as a shooter sees it: the eye over the comb, the sights on the line of the eye and the gun below it, narrowing to the
// muzzle; nothing behind the sights (the butt plate, the receiver) fills the bottom of the view. A launcher's tube rests on the right shoulder: under the line of the sights it
// is allowed as a barrel is, and it stays on the shoulder's side of the view (a guard, not a regression test: before this check
// no launcher crossed the centre line past the m72's 0.021). Coordinator, 2026-12-06: the aimed CBC Pump showed a black block over the bottom third (its butt plate, the eye 4 cm behind
// it) and the Carl Gustaf a black wedge from the bottom right.

const ASPECT = 16 / 9
const FOV = 72
// the lens the first-person layer draws the gun and the arms with (game-test-room `first-person-layer.ts`: 72 degrees, near plane 1 cm)
const NEAR_PLANE = 0.01
const GRID = { columns: 128, rows: 72 }
/** The band around the sight line (the middle row of the view), half its height in normalized device units: the sights, the barrel's top and the muzzle are seen there. */
const BAND = 0.1
/**
 * Long guns: the most of the whole view the gun may cover below the band. Measured with the eye on the comb: the colt_m4a1, the reference rifle, 0.037; the long guns from 0.028
 * to 0.093 (svd_dragunov), and 0.097 for the fn_ps90, whose top magazine leaves no comb and keeps the eye behind it. The CBC Pump with the eye 4 cm behind its butt plate covered
 * 0.118 (the block of the owner's print). The limit sits between the two, 0.008 over the worst gun and 0.013 under the block.
 */
const MAX_LOWER = 0.105
/** Launchers: the left edge of the middle column of the view (normalized device units), past which is the side across the centre line from the right shoulder. */
const CENTRE_COLUMN = 0.1
/**
 * Launchers: the most of the whole view the gun may cover below the band left of the middle column. Measured (commit 3cefe8c96 / with the eye at the sight's relief): m72_law
 * 0.021 / 0.028 (its sights on top of the tube, the tube's left flank), at4, carl_gustaf_m4 and rpg_7 0 / 0. The limit is the worst after plus 0.012, a third of a column of the
 * grid's lower half.
 */
const MAX_OTHER_SIDE = 0.04

/** How near (m) to the line's front point a part reaches to be on the line of the sights. */
const ON_LINE = 1e-3

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const only = (process.env.LOWER_VIEW_WEAPONS ?? '').split(',').filter(Boolean)
const kindOf = (id: string): string | null => {
  const parts = buildWeaponModelById(THREE, id)?.parts
  return !parts || parts.family === 'bow' ? null : viewKindOf(parts, false)
}
const modelled = WEAPONS.filter((def) => (def.action.kind === 'firearm' || def.action.kind === 'launcher') && hasWeaponModel(def.id) && (only.length === 0 || only.includes(def.id)))
const isUnderbarrel = (def: (typeof WEAPONS)[number]): boolean => def.action.kind === 'launcher' && def.action.family === 'underbarrel'
/** The long gun an under-barrel launcher is mounted on (the first modelled one with a place its accessory fits): it is aimed with that gun's sights, at that gun's comb. */
const hostOf = (id: string): string => {
  const accessory = [...arsenal.attachments.values()].find((attachment) => attachment.launcher === id)
  const host = accessory && WEAPONS.find((def) => hasWeaponModel(def.id) && kindOf(def.id) === 'long' && !isUnderbarrel(def) && (def.mounts ?? []).some((mount) => mount.interfaces.some((name) => accessory.interfaces.includes(name))))
  if (!host) throw new Error(`no long gun takes the ${id}`)
  return host.id
}
// the guns put to the shoulder and aimed: a long gun (an under-barrel launcher on its host) or a launcher, not a bow nor a gun carried at the hip or on its tripod
const LONG = modelled.filter((def) => kindOf(def.id) === 'long').map((def) => [def.id, isUnderbarrel(def) ? hostOf(def.id) : def.id] as const)
const LAUNCHERS = modelled.filter((def) => kindOf(def.id) === 'launcher').map((def) => def.id)

/** The polygon of a triangle in front of the near plane (camera space, the view down -z). */
function clipToNear(points: readonly THREE.Vector3[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    const aIn = a.z <= -NEAR_PLANE
    const bIn = b.z <= -NEAR_PLANE
    if (aIn) out.push(a)
    if (aIn !== bIn) out.push(a.clone().lerp(b, (-NEAR_PLANE - a.z) / (b.z - a.z)))
  }
  return out
}

type Covered = { readonly lower: number; readonly otherSide: number }

/**
 * What the gun covers aimed, rasterized triangle by triangle through the world's lens, below the band around the sight line, its sights left out: the share of the whole view, and
 * of the whole view left of the middle column (across the centre line from the right shoulder).
 */
function coveredOf(id: string): Covered {
  const model = buildWeaponModelById(THREE, id, { worn: 'separate' })!
  const box = new THREE.Box3().setFromObject(model.root)
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, NEAR_PLANE, 100)
  camera.updateMatrixWorld(true)
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  hand.add(holder)
  holder.add(model.root)
  const hold = holdOfModel(THREE, model, 1)
  const kind = viewKindOf(model.parts, false)
  const sightLine = sightLineOf(THREE, model, VIEW_HOLD[kind].eye)
  // the sights themselves are what the eye looks along (a post, an optic's tube and eyecup): every part on the line at its front, and the sight blocks the model names
  const sights = new Set<THREE.Object3D>()
  for (const sight of model.parts.sights ?? []) sight.traverse((node) => void sights.add(node))
  model.root.updateMatrixWorld(true)
  const toRoot = new THREE.Matrix4().copy(model.root.matrixWorld).invert()
  model.root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const partBox = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld))
    const { y, z } = sightLine.front
    if (partBox.min.y - ON_LINE <= y && y <= partBox.max.y + ON_LINE && partBox.min.z - ON_LINE <= z && z <= partBox.max.z + ON_LINE) sights.add(mesh)
  })
  placeInView({ THREE, hand, holder, camera, right: hold.right, box, kind, aim: 1, offset: new THREE.Vector3(), sightLine })
  hand.updateMatrixWorld(true)
  const tall = Math.tan((FOV * Math.PI) / 360)
  const covered = new Uint8Array(GRID.columns * GRID.rows)
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const fill = (polygon: readonly THREE.Vector3[]): void => {
    const ndc = polygon.map((point) => [point.x / (-point.z * tall * ASPECT), point.y / (-point.z * tall)] as const)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [x, y] of ndc) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    if (maxX < -1 || minX > 1 || maxY < -1 || minY > 1) return
    const c0 = Math.max(0, Math.floor(((minX + 1) / 2) * GRID.columns))
    const c1 = Math.min(GRID.columns - 1, Math.floor(((maxX + 1) / 2) * GRID.columns))
    const r0 = Math.max(0, Math.floor(((minY + 1) / 2) * GRID.rows))
    const r1 = Math.min(GRID.rows - 1, Math.floor(((maxY + 1) / 2) * GRID.rows))
    for (let r = r0; r <= r1; r++) {
      const y = ((r + 0.5) / GRID.rows) * 2 - 1
      for (let c = c0; c <= c1; c++) {
        const x = ((c + 0.5) / GRID.columns) * 2 - 1
        // inside the convex polygon: on the same side of every edge
        let sign = 0
        let inside = true
        for (let i = 0; i < ndc.length && inside; i++) {
          const [ax, ay] = ndc[i]!
          const [bx, by] = ndc[(i + 1) % ndc.length]!
          const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
          if (cross === 0) continue
          if (sign === 0) sign = Math.sign(cross)
          else if (Math.sign(cross) !== sign) inside = false
        }
        if (inside) covered[r * GRID.columns + c] = 1
      }
    }
  }
  model.root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && !sights.has(mesh) ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld))
      const polygon = clipToNear(corners)
      if (polygon.length >= 3) fill(polygon)
    }
  })
  let lower = 0
  let otherSide = 0
  for (let r = 0; r < GRID.rows; r++) {
    if (((r + 0.5) / GRID.rows) * 2 - 1 >= -BAND) continue
    for (let c = 0; c < GRID.columns; c++) {
      const x = ((c + 0.5) / GRID.columns) * 2 - 1
      const cell = covered[r * GRID.columns + c]!
      lower += cell
      if (x <= -CENTRE_COLUMN) otherSide += cell
    }
  }
  const all = GRID.columns * GRID.rows
  return { lower: lower / all, otherSide: otherSide / all }
}

const log = (id: string, covered: Covered): void => {
  if (process.env.LOWER_VIEW_LOG) console.log('LOWER', id, covered.lower.toFixed(3), covered.otherSide.toFixed(3))
}

describe('aimed in first person, nothing behind the sights fills the bottom of the view', () => {
  it('the catalogue has shouldered guns and launchers to check', () => {
    expect(LONG.length + LAUNCHERS.length).toBeGreaterThan(only.length > 0 ? 0 : 80)
  })

  it.each(LONG)('%s (aimed as %s): the gun covers a small share of the view below the sight line', (id, aimed) => {
    const covered = coveredOf(aimed)
    log(id, covered)
    expect(covered.lower).toBeLessThanOrEqual(MAX_LOWER)
  })

  it.each(LAUNCHERS)('%s: the tube stays on the shoulder side of the view', (id) => {
    const covered = coveredOf(id)
    log(id, covered)
    expect(covered.otherSide).toBeLessThanOrEqual(MAX_OTHER_SIDE)
  })
})

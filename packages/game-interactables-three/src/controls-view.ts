/**
 * What an object's controls show on its drawing (`createObjectControls` of game-interactables): the picture of a screen that is on, on its channel; what is in each
 * bowl, to its level; what a body left in a basin. Everything is drawn from the spec's data (`DeviceSpec.display`, `BowlSpec`, `BasinSpec.soils`), as children of
 * the object's drawing, a few millimetres off the faces they stand on (CLAUDE.md §13), and released with `discardObject3D` when the object goes.
 */
import type { AudioSink } from '@adatechnology/game-contracts'
import type { BasinContent, BasinDrainState, BasinSpec, ObjectControlsState, ObjectSpec } from '@adatechnology/game-interactables'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { createDeviceRun } from './device-run'

import { createScreen } from './screen'
import type { Screen } from './screen'
import type { CanvasFactory, ThreeLib, ThreeNS } from './types'

export interface ControlsViewOptions {
  readonly spec: ObjectSpec
  /** The object's drawing (object-local frame). */
  readonly root: ThreeNS.Object3D
  /** Where the screens' canvases are made. */
  readonly document: CanvasFactory
  /** The node of a part of the drawing by its spec id (the drum a running device turns); default the node `finish` names for it (`part:<id>`) under `root`, else the node of that name. */
  readonly partNode?: (part: string) => ThreeNS.Object3D | undefined
  /** The host's sound, for the hum of a running device (`DeviceSpec.hum`); asked each frame, so a host lent later is heard. Left out, the devices run silent. */
  readonly audio?: () => AudioSink | null | undefined
}

export interface ControlsView {
  /** Brings the drawing in line with the controls' state and runs the pictures by `dt` seconds. */
  update(state: ObjectControlsState, dt: number): void
  dispose(): void
}

const FOOD = 0x7a5a30
const WATER = 0x5f8fb0
const URINE = 0xd8c040
const FECES = 0x5a3a1c
/** Metres a fill stands over the face it lies on, and how far over the basin's floor what a body leaves floats. */
const LIFT = 0.002
const SOIL_DEPTH = 0.03
const PAPER = 0xf2f0ea
/** What one basin with a trap can show of what is in it at once (the rest waits for the next to go). */
const MAX_CONTENTS = 12
/** Streaks of the swirl on the water, turning with it (`BasinDrainState.turned`): their count and the arc each covers. */
const SWIRL_STREAKS = 3
const SWIRL_ARC = Math.PI * 0.9

/** How far (m) round the point a drawing lies on the face of its carrier may be from the carrier's box and still lie on it. */
const ON_FACE = 0.01
/** How far (m) behind a screen's lit face its carrier (the glass, the panel) is looked for. */
const BEHIND_FACE = 0.005

interface Drawn {
  readonly object: ThreeNS.Object3D
  /** The point (object-local) of the face the drawing lies on: the drawing is shown only while what is drawn there is. */
  readonly on: readonly [number, number, number]
  apply(state: ObjectControlsState, dt: number): void
}

function screensOf(THREE: ThreeLib, options: ControlsViewOptions, screens: Screen[]): Drawn[] {
  return (options.spec.devices ?? []).flatMap((device): Drawn[] => {
    if (device.kind !== 'screen' || !device.display) return []
    const screen = createScreen(THREE, { document: options.document })
    screens.push(screen)
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(device.display.w, device.display.h), screen.material)
    plane.position.set(device.display.center[0], device.display.center[1], device.display.center[2])
    plane.name = `screen_${device.id}`
    plane.visible = false
    const apply = (state: ObjectControlsState, dt: number): void => {
      const lit = state.screens.find((s) => s.device === device.id)
      plane.visible = !!lit
      screen.setOn(!!lit)
      if (lit && lit.channel !== screen.channel) screen.setChannel(lit.channel)
      screen.update(dt)
    }
    const [x, y, z] = device.display.center
    return [{ object: plane, on: [x, y, z - BEHIND_FACE], apply }]
  })
}

function bowlsOf(THREE: ThreeLib, spec: ObjectSpec): Drawn[] {
  return (spec.bowls ?? []).map((bowl) => {
    const material = new THREE.MeshStandardMaterial({ color: bowl.holds === 'water' ? WATER : FOOD, roughness: bowl.holds === 'water' ? 0.15 : 0.9 })
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(bowl.radius, bowl.radius, 1, 20), material)
    fill.name = `bowl_${bowl.id}`
    fill.visible = false
    const apply = (state: ObjectControlsState): void => {
      const share = Math.min(1, (state.bowls[bowl.id] ?? 0) / bowl.capacity)
      const height = Math.max(0.001, bowl.depth * share)
      fill.visible = share > 0
      fill.scale.set(1, height, 1)
      fill.position.set(bowl.center[0], bowl.center[1] + LIFT + height / 2, bowl.center[2])
    }
    return { object: fill, on: [bowl.center[0], bowl.center[1], bowl.center[2]], apply }
  })
}

function soilsOf(THREE: ThreeLib, spec: ObjectSpec): Drawn[] {
  return (spec.basins ?? [])
    .filter((basin) => basin.soils && !basin.drain)
    .map((basin) => {
      const radius = Math.min(basin.to[0] - basin.from[0], basin.to[2] - basin.from[2]) * 0.3
      const lump = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshStandardMaterial({ color: FECES, roughness: 0.95 }))
      const tint = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.6, radius * 1.6, 0.004, 20), new THREE.MeshStandardMaterial({ color: URINE, transparent: true, opacity: 0.55 }))
      const x = (basin.from[0] + basin.to[0]) / 2
      const z = (basin.from[2] + basin.to[2]) / 2
      lump.scale.set(1, 0.5, 0.7)
      lump.position.set(x, basin.from[1] + radius * 0.25 + LIFT, z)
      tint.position.set(x, basin.from[1] + SOIL_DEPTH, z)
      const soil = new THREE.Group()
      soil.name = `soil_${basin.id}`
      soil.add(lump, tint)
      soil.visible = false
      const apply = (state: ObjectControlsState): void => {
        const now = state.soil[basin.id] ?? 'clean'
        soil.visible = now !== 'clean'
        lump.visible = now === 'feces'
      }
      return { object: soil, on: [x, basin.from[1], z], apply }
    })
}

/** A lump of what a body left (brown, longer than wide), a wad of paper (white) or a tint of urine: one mesh per kind, set per content. */
function contentMesh(THREE: ThreeLib, kind: BasinContent['kind']): ThreeNS.Mesh {
  if (kind === 'paper') return new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshStandardMaterial({ color: PAPER, roughness: 1 }))
  if (kind === 'urine') return new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshStandardMaterial({ color: URINE, transparent: true, opacity: 0.45, depthWrite: false }))
  const lump = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.07, 4, 8), new THREE.MeshStandardMaterial({ color: FECES, roughness: 0.95 }))
  return lump
}

/**
 * What is in a basin with a trap (`BasinSpec.drain`, a toilet), where its drain puts it: afloat on the water, turning with the swirl and going down to the trap's
 * mouth at the bottom of the bowl; the swirl itself as pale streaks turning on the water. The water's level is the drain's; the water is the host's liquid.
 */
function drainOf(THREE: ThreeLib, basin: BasinSpec): Drawn {
  const group = new THREE.Group()
  group.name = `drain_${basin.id}`
  const cx = (basin.from[0] + basin.to[0]) / 2
  const cz = (basin.from[2] + basin.to[2]) / 2
  const radius = Math.min(basin.to[0] - basin.from[0], basin.to[2] - basin.from[2]) / 2
  const pool = new Map<BasinContent['kind'], ThreeNS.Mesh[]>()
  const take = (kind: BasinContent['kind'], used: Map<BasinContent['kind'], number>): ThreeNS.Mesh => {
    const list = pool.get(kind) ?? []
    pool.set(kind, list)
    const at = used.get(kind) ?? 0
    used.set(kind, at + 1)
    let mesh = list[at]
    if (!mesh) {
      mesh = contentMesh(THREE, kind)
      mesh.name = `content_${kind}_${at}`
      list.push(mesh)
      group.add(mesh)
    }
    mesh.visible = true
    return mesh
  }
  const streakMaterial = new THREE.MeshBasicMaterial({ color: 0xeaf4f8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  const streaks = Array.from({ length: SWIRL_STREAKS }, (_, i) => {
    const inner = radius * (0.15 + i * 0.22)
    const streak = new THREE.Mesh(new THREE.RingGeometry(inner, inner + radius * 0.1, 24, 1, 0, SWIRL_ARC), streakMaterial)
    streak.rotation.x = -Math.PI / 2
    streak.name = `swirl_${i}`
    group.add(streak)
    return streak
  })
  /** Meshes of each kind used by this drawing, and the state drawn last: the drain hands the same state back while its water is still. */
  const used = new Map<BasinContent['kind'], number>()
  let drawn: BasinDrainState | undefined
  const apply = (state: ObjectControlsState): void => {
    const drain = state.drains?.[basin.id]
    if (drain === drawn) return
    drawn = drain
    for (const list of pool.values()) for (const mesh of list) mesh.visible = false
    if (!drain) return
    const surface = basin.from[1] + drain.level
    streakMaterial.opacity = Math.min(0.55, drain.swirl * 0.7)
    for (let i = 0; i < streaks.length; i++) {
      const streak = streaks[i] as ThreeNS.Mesh
      streak.visible = drain.swirl > 0.05
      streak.position.set(cx, surface + LIFT, cz)
      // the inner streaks turn faster, as water closing in on the trap does
      streak.rotation.z = drain.turned * (1 + (SWIRL_STREAKS - 1 - i) * 0.3) + (i * Math.PI * 2) / SWIRL_STREAKS
    }
    used.clear()
    for (let i = 0; i < Math.min(MAX_CONTENTS, drain.contents.length); i++) {
      const c = drain.contents[i] as BasinContent
      if (c.kind === 'object') continue
      const mesh = take(c.kind, used)
      // from the surface down to the trap's mouth at the bottom of the bowl, closing in on the axis as it goes
      const y = surface + (basin.from[1] - surface) * c.depth
      const r = radius * 0.8 * c.radius
      if (c.kind === 'urine') {
        mesh.scale.setScalar(radius * 0.9)
        mesh.rotation.set(-Math.PI / 2, 0, 0)
        mesh.position.set(cx, surface + LIFT * 2, cz)
        continue
      }
      mesh.position.set(cx + Math.cos(c.angle) * r, y - (c.depth === 0 ? 0.006 : 0), cz + Math.sin(c.angle) * r)
      mesh.rotation.set(Math.PI / 2, 0, c.angle)
    }
  }
  return { object: group, on: [cx, basin.from[1], cz], apply }
}

/** Whether `node` is drawn: it and everything over it up to `root` visible. */
const isShown = (node: ThreeNS.Object3D, root: ThreeNS.Object3D): boolean => {
  for (let at: ThreeNS.Object3D | null = node; at && at !== root; at = at.parent) if (!at.visible) return false
  return true
}

/**
 * The meshes of the drawing (outside `skip`) the point lies on: the smallest whose box, in the space of `root`, holds it. A screen's picture lies on the glass, a
 * bowl's water on the bowl: when the destruction takes that part away (hides its meshes), what is drawn on it goes too, instead of hanging where the part was.
 */
function carrierOf(THREE: ThreeLib, root: ThreeNS.Object3D, skip: ThreeNS.Object3D, point: readonly [number, number, number]): ThreeNS.Mesh[] {
  root.updateMatrixWorld(true)
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const at = new THREE.Vector3(point[0], point[1], point[2])
  const box = new THREE.Box3()
  let best: { mesh: ThreeNS.Mesh; volume: number } | null = null
  root.traverse((node) => {
    const mesh = node as ThreeNS.Mesh
    if (!mesh.isMesh || mesh === skip || isUnder(mesh, skip)) return
    mesh.geometry.computeBoundingBox()
    const own = mesh.geometry.boundingBox
    if (!own) return
    box.copy(own).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)).expandByScalar(ON_FACE)
    if (!box.containsPoint(at)) return
    const size = box.getSize(new THREE.Vector3())
    const volume = size.x * size.y * size.z
    if (!best || volume < best.volume) best = { mesh, volume }
  })
  const found = best as { mesh: ThreeNS.Mesh; volume: number } | null
  return found ? [found.mesh] : []
}

const isUnder = (node: ThreeNS.Object3D, ancestor: ThreeNS.Object3D): boolean => {
  for (let at = node.parent; at; at = at.parent) if (at === ancestor) return true
  return false
}

export function createControlsView(THREE: ThreeLib, options: ControlsViewOptions): ControlsView {
  const group = new THREE.Group()
  group.name = 'controls-view'
  options.root.add(group)
  const screens: Screen[] = []
  const drained = (options.spec.basins ?? []).filter((basin) => basin.drain).map((basin) => drainOf(THREE, basin))
  const drawn = [...screensOf(THREE, options, screens), ...bowlsOf(THREE, options.spec), ...soilsOf(THREE, options.spec), ...drained]
  for (const d of drawn) group.add(d.object)
  const run = createDeviceRun(THREE, { spec: options.spec, root: options.root, partNode: options.partNode ?? ((part) => options.root.getObjectByName(`part:${part}`) ?? options.root.getObjectByName(part)), audio: options.audio ?? (() => null) })
  let disposed = false
  // found on the first update, when the drawing is whole: what each drawing lies on
  let carriers: ThreeNS.Mesh[][] | null = null
  return {
    update(state, dt) {
      carriers ??= drawn.map((d) => carrierOf(THREE, options.root, group, d.on))
      for (let i = 0; i < drawn.length; i++) {
        const d = drawn[i] as Drawn
        d.apply(state, dt)
        const on = carriers[i] as ThreeNS.Mesh[]
        if (d.object.visible && on.length > 0 && !on.some((mesh) => isShown(mesh, options.root))) d.object.visible = false
      }
      run.update(state, dt)
    },
    dispose() {
      if (disposed) return
      disposed = true
      run.dispose()
      for (const screen of screens) screen.dispose()
      discardObject3D(group)
    },
  }
}

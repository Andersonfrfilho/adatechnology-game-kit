/**
 * What an object's controls show on its drawing (`createObjectControls` of game-interactables): the picture of a screen that is on, on its channel; what is in each
 * bowl, to its level; what a body left in a basin. Everything is drawn from the spec's data (`DeviceSpec.display`, `BowlSpec`, `BasinSpec.soils`), as children of
 * the object's drawing, a few millimetres off the faces they stand on (CLAUDE.md §13), and released with `discardObject3D` when the object goes.
 */
import type { ObjectControlsState, ObjectSpec } from '@adatechnology/game-interactables'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { createScreen } from './screen'
import type { Screen } from './screen'
import type { CanvasFactory, ThreeLib, ThreeNS } from './types'

export interface ControlsViewOptions {
  readonly spec: ObjectSpec
  /** The object's drawing (object-local frame). */
  readonly root: ThreeNS.Object3D
  /** Where the screens' canvases are made. */
  readonly document: CanvasFactory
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

interface Drawn {
  readonly object: ThreeNS.Object3D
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
    return [{ object: plane, apply }]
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
    return { object: fill, apply }
  })
}

function soilsOf(THREE: ThreeLib, spec: ObjectSpec): Drawn[] {
  return (spec.basins ?? [])
    .filter((basin) => basin.soils)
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
      return { object: soil, apply }
    })
}

export function createControlsView(THREE: ThreeLib, options: ControlsViewOptions): ControlsView {
  const group = new THREE.Group()
  group.name = 'controls-view'
  options.root.add(group)
  const screens: Screen[] = []
  const drawn = [...screensOf(THREE, options, screens), ...bowlsOf(THREE, options.spec), ...soilsOf(THREE, options.spec)]
  for (const d of drawn) group.add(d.object)
  let disposed = false
  return {
    update(state, dt) {
      for (const d of drawn) d.apply(state, dt)
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const screen of screens) screen.dispose()
      discardObject3D(group)
    },
  }
}

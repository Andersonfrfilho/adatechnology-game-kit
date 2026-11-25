import { isLightBudget } from '@adatechnology/game-render-three'
import { footprintBlocker } from '@adatechnology/game-contracts'
import type { Footprint, ModuleHost, ModuleLayer } from '@adatechnology/game-contracts'
import type { VfxWorld } from '@adatechnology/game-vfx'
import type { WeatherVisual, WeatherVisualContext, WeatherVisualFactory } from '@adatechnology/game-weather/testing'
import type * as THREE_NS from 'three'
import { HEADLIGHTS } from '../headlights'
import { createWeatherRenderer } from '../renderer'
import type { WeatherLayerId, WeatherRenderer, WeatherRendererOptions } from '../renderer'
import type { HostSun } from '../sky'
import type { ThreeLib } from '../types'
import { weatherVisualTextOf } from './text'

export type WeatherVisualOptions = Pick<WeatherRendererOptions, 'profile' | 'random' | 'zone' | 'puddles' | 'puddleAt' | 'headlights'> & {
  /** The effects world of the room (`room.vfx`); without it the near rain, mist, ash, white flash and lit drops are left out. */
  readonly vfx?: VfxWorld
  /** Where the lamp rig stands (the two headlights of the Workshop's car, to see the beams); `false` leaves it out. Default 2.5 m ahead of the test room camera, lamps toward it. */
  readonly rig?: readonly [x: number, z: number, turn: number] | false
  /**
   * The car the lamps are mounted on, built by the vehicles SDK for the host's three.js (`createVehiclesThree` of game-vehicles-three with the fleet installed), so the rig follows the fleet when it
   * changes. Without it the rig has only the lamps and their beams: no car drawn here.
   */
  readonly vehicles?: (THREE: ThreeLib) => RigVehicles
  /** Fleet id of the rig's car (default `midsize_sedan`). */
  readonly rigVehicle?: string
  /**
   * The rig's car as an item of the host's catalogue (`sedan` of the vehicles test module): the host puts it in its world (`ModuleHost.addObject`), so shots, blows, blasts and fire damage it, it
   * blocks the player and its doors open, and the lamps go on its nose. Wins over `vehicles` when the host can place it; until a loaded module has the item the rig has only the lamps.
   */
  readonly rigItem?: string
  /** The host's sun the sky's disc sits in; default the first shadow-casting `DirectionalLight` of the host's scene, and the hour's own arc when there is none. */
  readonly sun?: HostSun
  /** The renderer of the world's own weather (`world.weather`): the bench switches its layers and leaves drawing it to the host's frame, instead of making a second sky. */
  readonly adopt?: { readonly renderer: WeatherRenderer }
  /** Which layers start on (all do by default); the room that is not about weather starts the sky and the fog off to keep its own look. */
  readonly layers?: Partial<Record<WeatherLayerId, boolean>>
}

/** What the rig needs of the vehicles SDK (`VehiclesThree` of game-vehicles-three): a car in the game frame (front on +z, wheels on y = 0) and its length. */
export interface RigVehicles {
  build(key: string, options?: { quality?: 'high' | 'lite' }): { readonly group: THREE_NS.Object3D; readonly length: number; readonly width?: number; dispose(): void }
}

const RIG_VEHICLE = 'midsize_sedan'
const LAYER_ORDER: readonly Exclude<WeatherLayerId, 'fog'>[] = ['far_rain', 'near_rain', 'mist', 'sky', 'lightning', 'headlights', 'haze']
const RIG_DEFAULT = [1.6, -2.5, 0] as const

/**
 * The lamps of the Workshop's car and, when the vehicles SDK is lent, a car of the fleet under them, its nose just ahead of the lamps: what the headlights are attached to when the viewer has no
 * car in the room.
 */
function buildRig(THREE: ThreeLib, vehicles: RigVehicles | undefined, key: string): { readonly group: THREE_NS.Group; readonly footprint?: Footprint; dispose(): void } {
  const group = new THREE.Group()
  group.name = 'weather-lamp-rig'
  const car = vehicles?.build(key, { quality: 'lite' })
  if (car) {
    car.group.position.z = HEADLIGHTS.lamp[2] + 0.1 - car.length / 2
    group.add(car.group)
  }
  // the car is solid: the walking player stops at its body (its length and width, measured by the vehicles SDK) instead of walking through it
  const footprint = car ? footprintOf(car) : undefined
  return {
    group,
    ...(footprint ? { footprint } : {}),
    dispose() {
      car?.dispose()
    },
  }
}

/**
 * The picture of the weather for the weather bench: `createWeatherTestModule({ visual: createWeatherVisual({ vfx: room.vfx }) })`. It draws the weather the bench shows with
 * `createWeatherRenderer` on the room's scene and camera, switches each part with the bench layers and puts a lamp rig in front of the camera for the headlights.
 */
export function createWeatherVisual(options: WeatherVisualOptions = {}): WeatherVisualFactory {
  return {
    layers(locale): readonly ModuleLayer[] {
      const text = weatherVisualTextOf(locale)
      return LAYER_ORDER.map((id) => ({ id, name: text.layers[id], default: options.layers?.[id] ?? true }))
    },
    create({ host, weather }: WeatherVisualContext): WeatherVisual {
      const THREE = host.THREE as ThreeLib
      const renderer: WeatherRenderer = options.adopt?.renderer ?? createWeatherRenderer(THREE, {
        scene: host.scene as THREE_NS.Scene,
        camera: host.camera as THREE_NS.Camera,
        weather,
        ...(options.vfx ? { vfx: options.vfx } : {}),
        ...(options.profile ? { profile: options.profile } : {}),
        ...(options.random ? { random: options.random } : {}),
        ...(options.zone ? { zone: options.zone } : {}),
        ...(options.puddles ? { puddles: options.puddles } : {}),
        ...(options.puddleAt ? { puddleAt: options.puddleAt } : {}),
        ...(options.headlights ? { headlights: options.headlights } : {}),
        ...(options.layers ? { layers: options.layers } : {}),
        ...sunOption(options.sun ?? sunOf(host.scene as THREE_NS.Scene)),
        ...(isLightBudget(host.lights) ? { lights: host.lights } : {}),
      })
      if (options.adopt) for (const [id, on] of Object.entries(options.layers ?? {})) renderer.setLayer(id as WeatherLayerId, on)
      const item = options.rigItem && host.addObject ? options.rigItem : undefined
      return attachRig(THREE, host, renderer, options.adopt !== undefined, options.rig === undefined ? RIG_DEFAULT : options.rig, item ? undefined : options.vehicles?.(THREE), options.rigVehicle ?? RIG_VEHICLE, item)
    },
  }
}

/** The sun a host lights its scene with: its first shadow-casting directional light. */
function sunOf(scene: THREE_NS.Scene): THREE_NS.DirectionalLight | undefined {
  let found: THREE_NS.DirectionalLight | undefined
  scene.traverse((node) => {
    const light = node as THREE_NS.DirectionalLight
    if (!found && light.isDirectionalLight && light.castShadow) found = light
  })
  return found
}

const sunOption = (sun: HostSun | undefined): { readonly sun?: HostSun } => (sun ? { sun } : {})

function footprintOf(car: { readonly group: THREE_NS.Object3D; readonly length: number; readonly width?: number }): Footprint | undefined {
  if (!car.width) return undefined
  const z = car.group.position.z
  return { minX: -car.width / 2, maxX: car.width / 2, minZ: z - car.length / 2, maxZ: z + car.length / 2 }
}

/** Length (m, along its own z) of what an object draws, measured in its own space. */
function lengthOf(THREE: ThreeLib, root: THREE_NS.Object3D): number {
  root.updateMatrixWorld(true)
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const box = new THREE.Box3()
  const piece = new THREE.Box3()
  const matrix = new THREE.Matrix4()
  root.traverse((mesh) => {
    const m = mesh as THREE_NS.Mesh
    if (!m.isMesh || !m.geometry) return
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    piece.copy(m.geometry.boundingBox!).applyMatrix4(matrix.multiplyMatrices(inverse, m.matrixWorld))
    box.union(piece)
  })
  return box.isEmpty() ? 0 : box.max.z - box.min.z
}

function attachRig(
  THREE: ThreeLib,
  host: ModuleHost,
  renderer: WeatherRenderer,
  isAdopted: boolean,
  place: readonly [number, number, number] | false,
  vehicles: RigVehicles | undefined,
  key: string,
  item?: string,
): WeatherVisual {
  const scene = host.scene as THREE_NS.Scene
  const rig = place === false ? undefined : buildRig(THREE, vehicles, key)
  let detach: (() => void) | undefined
  let unblock: (() => void) | undefined
  if (rig && place) {
    rig.group.position.set(place[0], 0, place[1])
    rig.group.rotation.y = place[2]
    scene.add(rig.group)
    detach = renderer.headlights.attach(rig.group)
    if (rig.footprint) unblock = host.addBlocker?.(footprintBlocker(rig.group, rig.footprint))
  }
  // the car as a real object of the host: placed as soon as a loaded module has the item (the vehicles module may load after this one), centred on the rig's place, and the lamps then
  // move to its nose (the car's centre is where the rig's car stood, the lamps just behind its front)
  let car: { remove(): void } | null = null
  let stopWaiting: (() => void) | undefined
  if (item && place) {
    const tryPlace = (): void => {
      if (car || !host.addObject) return
      const placed = host.addObject(item, { position: [place[0], 0, place[1]], rotationY: place[2] })
      if (!placed) return
      car = placed
      stopWaiting?.()
      stopWaiting = undefined
      const ahead = lengthOf(THREE, placed.root as THREE_NS.Object3D) / 2 - HEADLIGHTS.lamp[2] - 0.1
      rig!.group.position.set(place[0] + Math.sin(place[2]) * ahead, 0, place[1] + Math.cos(place[2]) * ahead)
    }
    tryPlace()
    if (!car) stopWaiting = host.onFrame(tryPlace)
  }
  return {
    update: (dt) => {
      if (!isAdopted) renderer.update(dt)
    },
    setLayer(id, on) {
      if ((WEATHER_IDS as readonly string[]).includes(id)) renderer.setLayer(id as WeatherLayerId, on)
    },
    dispose() {
      detach?.()
      unblock?.()
      stopWaiting?.()
      car?.remove()
      if (rig) {
        scene.remove(rig.group)
        rig.dispose()
      }
      if (!isAdopted) renderer.dispose()
    },
  }
}

const WEATHER_IDS: readonly WeatherLayerId[] = ['far_rain', 'near_rain', 'mist', 'fog', 'sky', 'lightning', 'headlights', 'haze']

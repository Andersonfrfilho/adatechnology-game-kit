import * as THREE from 'three'

import type { AreaSite } from '@adatechnology/game-floorplan-three/testing'
import { createFloorplanTestModule } from '@adatechnology/game-floorplan-three/testing'
import type { HostSolid, ModuleHost } from '@adatechnology/game-contracts'
import { engine } from '@adatechnology/game-floorplan'
import { defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'

import { interactives } from '../../game-floorplan-three/tests/helpers/interactives'
import { defaultParkedVehicles } from '../src'
import { createStreetSite } from '../src/frontage/street-site'
import type { StreetSite } from '../src/frontage/street-site'
import { typologies } from './frontage-helpers'
import { makeWorld } from './world-helpers'

/** The houses room as the page builds it (`examples/floorplan-test-area`): the floorplan module with its house, the street as its site and the kit's real world and physics. */
/**
 * With `bodied`, a blocker the module adds with its boxes is a body of the engine too, as the room makes it (`game-test-room`, `createModuleBlockers`): the pieces meet the street's
 * stand-ins as they do on the page.
 */
export async function makeHousesRoom({ withStreet, template = 'single_storey_a', seed = 1, state, floors, bodied = false }: { readonly withStreet: boolean; readonly template?: string; readonly seed?: number; readonly state?: string; readonly floors?: number; readonly bodied?: boolean }) {
  typologies()
  const world = await makeWorld({ bounds: [-60, -40, 60, 60] })
  const vegetation = { GameVegetation: { ...GameVegetation, ...GameVegetationThree }, GameVegetationSpecies: defaultVegetationSpecies() }
  const site: StreetSite | undefined = withStreet ? createStreetSite({ vehicles: defaultParkedVehicles, vegetation: vegetation as never }) : undefined
  const scene = world.view.scene
  const frames = new Set<(dt: number) => void>()
  const blockers = new Set<(x: number, z: number, radius: number) => boolean>()
  const layers = new Map<string, boolean>()
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 400)
  camera.position.set(0, 1.7, 14)
  // a storey count the page's controls leave to the seed, fixed (a tower at its lowest): the room builds the plan it is handed
  const roomEngine: typeof engine = floors === undefined ? engine : Object.assign(Object.create(engine) as typeof engine, { generate: (id: string, options: Parameters<typeof engine.generate>[1]) => engine.generate(id, { ...options, floors }) })
  const module = createFloorplanTestModule({
    engine: roomEngine,
    locale: 'en',
    world: world.destruction.world,
    renderer: world.destruction.renderer,
    house: { vegetation: vegetation as never, interactives: interactives as never },
    ...(site ? { site: site as AreaSite } : {}),
    template,
    seed,
    ...(state ? { state } : {}),
  })
  const host = {
    THREE,
    scene,
    camera,
    locale: 'en',
    groundAt: () => 0,
    setGround: () => undefined,
    tool: () => ({}),
    on: () => () => undefined,
    onFrame: (fn: (dt: number) => void) => (frames.add(fn), () => frames.delete(fn)),
    onClear: () => () => undefined,
    addBlocker: (fn: (x: number, z: number, radius: number) => boolean, solids?: () => readonly HostSolid[]) => {
      blockers.add(fn)
      const id = `module-blocker:${blockers.size}`
      if (bodied && solids) world.destruction.renderer.setHostSolids(id, solids)
      return () => {
        blockers.delete(fn)
        if (bodied && solids) world.destruction.renderer.setHostSolids(id, null)
      }
    },
    log: () => undefined,
    bench: {
      value: () => undefined,
      layer: (id: string) => layers.get(id) ?? false,
      onChange: () => () => undefined,
      patch: () => undefined,
      look: () => undefined,
      sheet: () => undefined,
    },
  }
  for (const layer of module.layers?.('en') ?? []) layers.set(layer.id, layer.default ?? false)
  const before = new Set(scene.children)
  module.attach!(host as unknown as ModuleHost)
  site?.watch({ terrain: world.ground.terrain, fluids: world.liquids.fluids, destruction: world.destruction })
  module.build()
  const step = (count: number): void => {
    for (let index = 0; index < count; index++) {
      world.frame.scheduler.advance(1 / 30)
      for (const frame of frames) frame(1 / 30)
    }
  }
  step(20)
  return {
    world,
    site,
    module,
    step,
    layers,
    /** What the module and its site added to the scene. */
    roots: (): THREE.Object3D[] => scene.children.filter((child) => !before.has(child)),
    blocked: (x: number, z: number, radius: number): boolean => [...blockers].some((blocker) => blocker(x, z, radius)),
  }
}

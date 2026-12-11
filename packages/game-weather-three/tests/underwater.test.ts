// The camera under a liquid's surface (a diver in a pool) sees the water, not the sky: the liquid's colour behind everything, its fog a few metres out and
// the sky dome hidden; out of the water the sky and the weather's fog come back.
import { createWeather } from '@adatechnology/game-weather'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { UNDERWATER_VIEWS, createWeatherRenderer, underwaterViewAt } from '../src'
import type { WaterAt } from '../src'

const POOL_LEVEL = -0.12
/** A pool 4 m square round the origin. */
const pool: WaterAt = (x, z) => (Math.abs(x) < 2 && Math.abs(z) < 2 ? { liquid: 'water', level: POOL_LEVEL } : null)

const setup = () => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 400)
  const weather = createWeather({ seed: 3, start: 'clear', startHour: 12, autoSchedule: false })
  const renderer = createWeatherRenderer(THREE, { scene, camera, weather, random: () => 0.5, waterAt: pool })
  return { scene, camera, renderer }
}

describe('the view under water', () => {
  it('is the water only with the eye under the surface over it', () => {
    expect(underwaterViewAt(pool, { x: 0, y: -1, z: 0 })).toEqual(UNDERWATER_VIEWS.water)
    expect(underwaterViewAt(pool, { x: 0, y: 0.1, z: 0 })).toBeNull()
    expect(underwaterViewAt(pool, { x: 5, y: -1, z: 0 })).toBeNull()
  })

  it('a camera that dives sees the water all round, the far side lost in its fog and no sky; back up, the sky and the weather fog return', () => {
    const { scene, camera, renderer } = setup()
    camera.position.set(0, 1.5, 0)
    renderer.update(1 / 60)
    const skyColor = (scene.background as THREE.Color).getHex()
    const dryFar = (scene.fog as THREE.Fog).far
    expect(renderer.sky.object?.visible).toBe(true)
    camera.position.set(0, -1, 0)
    renderer.update(1 / 60)
    renderer.update(1 / 60)
    const water = UNDERWATER_VIEWS.water!
    expect(renderer.underwater).toEqual(water)
    expect((scene.background as THREE.Color).getHex()).toBe(water.color)
    const fog = scene.fog as THREE.Fog
    expect(fog.color.getHex()).toBe(water.color)
    expect(fog.far).toBe(water.far)
    expect(renderer.sky.object?.visible).toBe(false)
    camera.position.set(0, 1.5, 0)
    renderer.update(1 / 60)
    expect(renderer.underwater).toBeNull()
    expect((scene.background as THREE.Color).getHex()).toBe(skyColor)
    expect((scene.fog as THREE.Fog).far).toBe(dryFar)
    expect(renderer.sky.object?.visible).toBe(true)
  })
})

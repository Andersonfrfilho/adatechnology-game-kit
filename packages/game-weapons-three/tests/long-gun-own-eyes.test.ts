import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { aimZoomOf, createArsenal, LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import type { FirearmInHand } from '../src/fx/firearm-in-hand'
import { LENS_MATERIALS } from '../src/models/kit'
import { eyeViewOf } from './support/eye-view'

// Owner, 2026-12-27: aimed in first person, a see-through band at the bottom of the screen (the stock cut open by the near plane) and a stock that fills the view. What the eye sees is drawn on a small raster.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)
/** The world's lens and where it is drawn from with a body of its own (`OWN_BODY_NEAR` of the test room). */
const LENS = { fov: 72, aspect: 1.78, near: 0.02 } as const
const SCOPE = 'scope_3_9x'
const HEAD = ['neck', 'head', 'jaw', 'eyeL', 'eyeR']
/** The share of the lower half of the view the gun and the arms cover, at most: a pistol at the aim covers 17% of a 3:2 view. */
const LOW_MOST = 0.18
/** And of the upper half: the top of a red dot's ring. */
const HIGH_MOST = 0.01
/** Nothing is nearer than this before the line of the sights, metres: the front sight and the dot's window are farther; a scope's eyepiece is at its eye relief (8 to 10 cm). */
const SIGHTS_FROM = 0.2
const EYEPIECE_FROM = 0.08
/** The nearest the stock comes to the eye while it kicks, metres. */
const KICK_CLEAR = 0.025
/** How far the line of the eye, where the reticle is drawn and the shot goes, passes from the middle of the optic's front glass, metres: the smallest glass is 12.5 mm in radius. */
const GLASS_TOLERANCE = 0.006
const OPTICS_ON_IT = ['switchable_scope_1_4x', 'red_dot', 'holographic_sight', 'acog_4x', 'scope_3_9x', 'scope_6_24x']

vi.setConfig({ testTimeout: 90_000 })

const aimed = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', optic?: string) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(LENS.fov, LENS.aspect, LENS.near, 140)
  let pitch = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 1 },
    player: () => ({ pitch, yaw: 0, cameraMode: 'first', running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  if (optic) (gunner.gun!.tool as unknown as FirearmInHand).fitted([{ id: optic, mount: 'rail_top' }])
  const { root } = gunner.avatar
  const hidden = new Set<THREE.Object3D | undefined>(HEAD.map((id) => root.getObjectByName(id)))
  gunner.avatar.setView('first', camera)
  const step = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: 0, crouch: false, running: false, down: false, pitch })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.rotation.set(pitch, 0, 0)
      camera.updateMatrixWorld(true)
    }
  }
  const see = (zoom = 1) => {
    camera.fov = (2 * Math.atan(Math.tan((LENS.fov * Math.PI) / 360) / zoom) * 180) / Math.PI
    const view = eyeViewOf({ camera, roots: [root], hidden: (node) => hidden.has(node) })
    const { width, height } = view
    const seen = { inside: 0, low: 0, high: 0, nearest: Infinity, before: Infinity }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const at = y * width + x
      if (view.root[at]! < 0) continue
      seen.inside += view.inside[at]!
      seen[y < height / 2 ? 'high' : 'low'] += 2 / (width * height)
      seen.nearest = Math.min(seen.nearest, view.depth[at]!)
      if (Math.abs(x + 0.5 - width / 2) <= 2 && Math.abs(y + 0.5 - height / 2) <= 2) seen.before = Math.min(seen.before, view.depth[at]!)
    }
    return seen
  }
  step(90)
  /** How far the camera's own ray passes from the middle of the foremost glass before it, metres. */
  const offGlass = (): number => {
    const forward = camera.getWorldDirection(new THREE.Vector3())
    const glasses: THREE.Vector3[] = []
    root.traverseVisible((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && LENS_MATERIALS.has(mesh.material as THREE.Material)) glasses.push(new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).sub(camera.position))
    })
    const front = glasses.sort((a, b) => b.dot(forward) - a.dot(forward))[0]
    return front ? front.addScaledVector(forward, -front.dot(forward)).length() : Infinity
  }
  return { gunner, step, see, offGlass, aim: (to: number) => { pitch = to } }
}

const bodies = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))
const arsenal = createArsenal({ rules: { faults: false } })

describe('a 12 gauge down its sights from the body\'s own eyes', () => {
  it.each(bodies.flatMap((body) => [undefined, 'red_dot', SCOPE].map((optic) => ({ ...body, optic }))))('$weapon $side $sex, $optic: nothing cut open, the stock low and the sights clear, level, up and down', ({ weapon, side, sex, optic }) => {
    const { gunner, step, see, aim } = aimed(weapon, side, sex, optic)
    const zoom = aimZoomOf(arsenal, weapon, optic ? [optic] : [])
    for (const pitch of [0, 0.6, 1.1, -0.4, -0.7]) {
      aim(pitch)
      step(40)
      const wide = see(), closed = see(zoom)
      const what = `aimed ${pitch}: ${JSON.stringify(wide)} ${JSON.stringify(closed)}`
      expect(wide.inside + closed.inside, what).toBe(0)
      expect(Math.min(wide.before, closed.before), what).toBeGreaterThan(optic === SCOPE ? EYEPIECE_FROM : SIGHTS_FROM)
      if (optic !== SCOPE) expect(wide.high, what).toBeLessThan(HIGH_MOST)
      // looking well down the body's own trunk is in the view
      if (pitch >= -0.4) expect(wide.low, what).toBeLessThan(LOW_MOST)
    }
    gunner.dispose()
  })

  it.each(bodies.flatMap((body) => OPTICS_ON_IT.map((optic) => ({ ...body, optic }))))('$weapon $side $sex, $optic: the reticle at the centre of the screen is in the glass, level, high and low', ({ weapon, side, sex, optic }) => {
    const { gunner, step, offGlass, aim } = aimed(weapon, side, sex, optic)
    for (const pitch of [0, 0.6, -0.7]) {
      aim(pitch)
      step(40)
      expect(offGlass(), `pitch ${pitch}`).toBeLessThan(GLASS_TOLERANCE)
    }
    gunner.dispose()
  })

  it.each(bodies)('$weapon $side $sex: looking well down the chest is closed where the neck is not drawn', ({ weapon, side, sex }) => {
    const { gunner, step, see, aim } = aimed(weapon, side, sex)
    for (const pitch of [-1, -1.2, -1.4]) {
      aim(pitch)
      step(60)
      expect(see().inside, `pitch ${pitch}`).toBe(0)
    }
    gunner.dispose()
  })

  it.each(bodies)('$weapon $side $sex: the kick does not bring the stock up into the eye', ({ weapon, side, sex }) => {
    const { gunner, step, see } = aimed(weapon, side, sex)
    gunner.fired(1, false)
    for (let i = 0; i < 12; i++) {
      step(2)
      const seen = see()
      expect(seen.inside, `frame ${i * 2}`).toBe(0)
      expect(seen.nearest, `frame ${i * 2}`).toBeGreaterThan(KICK_CLEAR)
    }
    gunner.dispose()
  })
})

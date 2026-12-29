import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createOpticView, RETICLES } from '../src/test-area/optic-view'

// Owner, 2026-12-27: aimed in first person the red dot had no dot and the 3-9x was a dark tube with no reticle.
const arsenal = createArsenal({ rules: { faults: false } })
const optics = [...arsenal.attachments.values()].filter((part) => part.optic !== undefined)
const fits = (weapon: string): string[] => optics.filter((part) => arsenal.canFit(weapon, part.id, { fitted: [] }).ok).map((part) => part.id)
const onScreen = (): HTMLElement | null => document.querySelector('[data-testid=optic-view]')
const NEAR = 0.02

const aimed = (weapon: string, id: string, sighting = true, on?: boolean) => {
  const camera = new THREE.PerspectiveCamera(72, 1.5, NEAR, 140)
  const view = createOpticView(arsenal, camera)
  view.update({ weapon, parts: [{ id, ...(on === undefined ? {} : { on }) }], aim: 1, sighting })
  return { camera, view }
}

describe('the eye on a fitted optic', () => {
  const cases = ['remington_870', 'colt_m4a1'].flatMap((weapon) => fits(weapon).map((id) => ({ weapon, id })))

  it.each(cases)('$weapon with $id: its reticle, lit, with its point of aim on the centre of the screen', ({ weapon, id }) => {
    const { camera, view } = aimed(weapon, id)
    const reticle = arsenal.attachments.get(id)!.optic!.reticle
    const root = onScreen()!
    expect(root.dataset['reticle']).toBe(reticle)
    const drawn = root.querySelector('svg')!
    // the reticle's point of aim is (0, 0): the middle of its box, and the box's middle is the screen's, where the camera's own ray (the shot) goes
    expect(drawn.getAttribute('viewBox')).toBe('-50 -50 100 100')
    expect(drawn.getAttribute('style')).toMatch(/left:50%;top:50%;.*translate\(-50%,-50%\)/)
    expect(drawn.innerHTML).toContain('#ff2a1e')
    const { telescopic } = RETICLES[reticle]
    // through a telescopic sight the gun is not drawn: the camera starts past its muzzle
    if (telescopic) expect(camera.near).toBeGreaterThan(arsenal.weapons.get(weapon)!.dimensions!.length)
    else expect(camera.near).toBe(NEAR)
    view.dispose()
    expect(onScreen()).toBeNull()
    expect(camera.near).toBe(NEAR)
  })

  // the gun on the first-person layer has a lens of its own: the camera's near plane would cut only the world (the wall and whoever is within the gun's length)
  it.each(['remington_870', 'colt_m4a1'])('%s on the first-person layer: the telescopic sight leaves the near plane of the world', (weapon) => {
    const camera = new THREE.PerspectiveCamera(72, 1.5, NEAR, 140)
    const view = createOpticView(arsenal, camera)
    view.update({ weapon, parts: [{ id: 'scope_3_9x' }], aim: 1, sighting: true, onLayer: true })
    expect(onScreen()!.dataset['reticle']).toBe(arsenal.attachments.get('scope_3_9x')!.optic!.reticle)
    expect(camera.near).toBe(NEAR)
    view.dispose()
  })

  it('shows nothing from outside the eye, nor a switched dot that is off', () => {
    const outside = aimed('remington_870', 'scope_3_9x', false)
    expect(onScreen()).toBeNull()
    expect(outside.camera.near).toBe(NEAR)
    aimed('glock_17', 'pistol_red_dot', true, false)
    expect(onScreen()).toBeNull()
  })

  it('leaves the near plane of whoever changed it while the glass was at the eye', () => {
    const { camera, view } = aimed('remington_870', 'scope_3_9x')
    camera.near = 0.05
    view.update({ weapon: 'remington_870', parts: [], aim: 0, sighting: false })
    expect(camera.near).toBe(0.05)
    view.dispose()
  })
})

import * as THREE from 'three'
import { expect, it } from 'vitest'

import type { skeleton as pure } from '@adatechnology/game-characters'

import { nearestInView, ownBodyCover, ownDrawnBy } from './helpers/own-view'
import { openView } from './helpers/view-shake'

/**
 * The owner: looking down on who he hits, the view held still in a blow had the own chest across half of it. Held, the view is left behind a head that goes on, with the chest under it: not cut (it stayed
 * 10 cm from the lens, so a test of how near it comes passed), but covering what the eyes of the head leave open.
 */
/** How much more of the screen the own body may take than it does from the eyes of the head (the lens still goes back from the hands of who is hit, from either). Held behind the head: 8 to 15 %. */
const MORE = 0.06
const CLEAR = 0.055

const BLOWS = [
  { name: 'sweep', at: 0.7, region: 'shinL', thrown: (view: Awaited<ReturnType<typeof openView>>) => view.play.kick('sweep') },
  { name: 'shove', at: 0.6, region: 'chest', thrown: (view: Awaited<ReturnType<typeof openView>>) => view.play.shove() },
] as const satisfies readonly { readonly name: string; readonly at: number; readonly region: pure.AimRegion; readonly thrown: (view: Awaited<ReturnType<typeof openView>>) => boolean }[]

it.each(BLOWS)('looking down in a $name, the own body takes no more of the screen than from the eyes of the head', async ({ name, at, region, thrown }) => {
  const view = await openView()
  const { room, frames, avatar, placeOf, rested, standAt, unscript } = view
  const camera = room.camera as unknown as THREE.PerspectiveCamera
  rested('elder_m')
  standAt('elder_m', at, placeOf('elder_m', region), 0, avatar().eye().y)
  frames(20)
  unscript()
  frames(40)
  expect(camera.rotation.clone().reorder('YXZ').x).toBeLessThan(-0.6)
  expect(thrown(view)).toBe(true)
  let more = 0, near = Infinity
  for (let i = 1; i <= 45; i++) {
    frames(1)
    if (i % 5) continue
    const drawn = ownDrawnBy(avatar(), camera)
    near = Math.min(near, nearestInView(camera, drawn).depth)
    const seen = ownBodyCover(camera, drawn)
    const kept = camera.position.clone()
    camera.position.copy(avatar().eye())
    camera.updateMatrixWorld()
    more = Math.max(more, seen - ownBodyCover(camera, ownDrawnBy(avatar(), camera)))
    camera.position.copy(kept)
    camera.updateMatrixWorld()
  }
  console.log(`view own chest: ${name}: ${(more * 100).toFixed(1)} % of the screen more than from the eyes, nearest ${(near * 100).toFixed(1)} cm`)
  expect(more).toBeLessThan(MORE)
  expect(near).toBeGreaterThan(CLEAR)
}, 300000)

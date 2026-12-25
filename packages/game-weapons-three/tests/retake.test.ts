import { createDisarmer, createLooseGun, createMannequinGunner, createMannequinTarget, createRetaker } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, LooseGun } from '@adatechnology/game-characters-three/testing'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-24: "tbm devemos desarmar jogadores": the player takes the gun out of the hands of whoever holds one at them.
const FRAME = 1 / 60
/** What a hand may be off the gun it has hold of while two bodies pull at it, metres; and one simply on its grip. */
const PULLED = 0.035, ON_GRIP = 0.02
/** How far that hand may be turned from how it lies on the gun, radians. */
const TURNED = 0.55
/** No gun goes from hand to hand faster than this, metres a second. */
const THROWN = 3
type Side = 'R' | 'L'

/** The player's pistol has been taken (`lost`) or is in its holster, and a body 2.2 m away holds one at them. */
const scene = ({ weapon = 'glock_17', side = 'R', chance = 0, cameraMode = 'third', lost = true, far = 1.7 }: { weapon?: string; side?: Side; chance?: number; cameraMode?: 'first' | 'third'; lost?: boolean; far?: number } = {}) => {
  let walk: { away: readonly [number, number, number]; speed: number; left: number } | null = null
  const bodyGuns = createBodyGuns()
  const guns = { create: (request: object) => bodyGuns.create(request as Parameters<typeof bodyGuns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: bodyGuns.finishesOf, handguns: bodyGuns.handguns, aim: () => 0 }
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const onStep = ({ away, distance, seconds }: { away: readonly [number, number, number]; distance: number; seconds: number }): void => {
    walk = { away, speed: distance / seconds, left: seconds }
  }
  const drawn: (string | null)[] = []
  const gunner = createMannequinGunner({
    THREE, guns, camera, side,
    player: () => ({ yaw: -Math.PI, position: [0, 0, 0], pitch: 0, speed: 0, cameraMode }) as never,
    onHand: (_off, id) => drawn.push(id),
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    // nothing here goes to the floor
    solve: () => undefined,
  })
  gunner.hold(weapon)
  const place = new THREE.Scene()
  const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex: 'male' }, at: [0, 0, far], yaw: Math.PI, solve: () => undefined })
  place.add(gunner.avatar.root, target.avatar.root)
  const heard: string[] = []
  let loose: LooseGun | null = null, shots = 0
  const rules = { seizing: createSeizing, knocked: knockOutcome }
  const disarmer = createDisarmer({
    THREE, guns, rules, gunner: () => gunner, groundAt: () => 0,
    onChange: (what) => heard.push(what),
    onShot: () => shots++,
    onDrop({ weapon: dropped, ...from }) {
      const { tool } = guns.create({ THREE, weapon: dropped, side: 'R', hands: 1, holster: 'waist', pouch: 'waist' })
      loose = createLooseGun({ THREE, model: tool.model, parent: place, groundAt: () => 0, ...from })
    },
  })
  const retaker = createRetaker({ THREE, rules, gunner: () => gunner, disarmer, step: onStep, chance: () => chance, onChange: (what) => heard.push(what) })
  const step = (): void => {
    if (walk) {
      const { position } = gunner.avatar.root, gone = walk.speed * Math.min(FRAME, walk.left)
      position.set(position.x + walk.away[0] * gone, 0, position.z + walk.away[2] * gone)
      walk.left -= FRAME
      if (walk.left <= 0) walk = null
    }
    disarmer.update(FRAME)
    retaker.update(FRAME)
    loose?.update(FRAME)
    target.update(FRAME)
    gunner.update(FRAME, false)
    gunner.avatar.root.rotation.y = (gunner.heading?.yaw ?? -Math.PI) + Math.PI
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    place.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
    camera.updateMatrixWorld(true)
  }
  for (let i = 0; i < 40; i++) step()
  if (lost) gunner.lose()
  else gunner.act('holster')
  for (let i = 0; i < 150; i++) step()
  expect(disarmer.arm(target, weapon)).toBe(true)
  for (let i = 0; i < 30; i++) step()
  const until = (is: () => boolean, most: number, each?: () => void): void => {
    for (let frames = 0; frames < most && !is(); frames++) {
      step()
      each?.()
    }
    expect(is(), `within ${(most * FRAME).toFixed(1)} s: ${disarmer.phase} ${retaker.phase} ${heard.join(',')}`).toBe(true)
  }
  return { gunner, target, disarmer, retaker, heard, drawn, step, until, loose: () => loose, shots: () => shots }
}

describe('the player takes a pistol from whoever holds one at them', () => {
  it.each([
    { weapon: 'glock_17', side: 'R', cameraMode: 'third' }, { weapon: 'glock_17', side: 'R', cameraMode: 'first' }, { weapon: 'glock_19', side: 'L', cameraMode: 'third' },
    { weapon: 'desert_eagle_mark_xix', side: 'R', cameraMode: 'third' }, { weapon: 'colt_python', side: 'R', cameraMode: 'first' },
  ] as const)('$weapon, $side, $cameraMode person: seized by the barrel, pulled at, and back in the hand', { timeout: 60000 }, (asked) => {
    const { gunner, disarmer, retaker, heard, drawn, until, step } = scene(asked)
    expect(retaker.send('seize')).toBe('goes')
    until(() => heard.includes('seizing'), 120)
    const worst = { seizes: 0, turned: 0, his: 0 }
    let i = 0
    until(() => retaker.phase !== 'seize', 260, () => {
      if (++i % 15 === 0) retaker.pull()
      if (retaker.phase !== 'seize') return
      worst.seizes = Math.max(worst.seizes, retaker.reach!.L.positionError)
      worst.turned = Math.max(worst.turned, retaker.reach!.L.angleError)
      worst.his = Math.max(worst.his, disarmer.reach.gun!.R.positionError, disarmer.reach.gun!.L.positionError)
    })
    expect(retaker.phase).toBe('wrest')
    expect(worst.seizes, 'the hand that seizes it, off it').toBeLessThan(PULLED)
    expect(worst.turned, 'that hand turned on it').toBeLessThan(TURNED)
    expect(worst.his, 'his hands off it').toBeLessThan(PULLED)
    const at = new THREE.Vector3(), last = new THREE.Vector3()
    let fastest = 0
    until(() => heard.includes('retaken'), 60)
    expect(disarmer.gun).toBeNull()
    step()
    gunner.gun!.tool.model.getWorldPosition(last)
    until(() => retaker.phase === null, 200, () => {
      gunner.gun!.tool.model.getWorldPosition(at)
      fastest = Math.max(fastest, at.distanceTo(last) / FRAME)
      last.copy(at)
    })
    expect(fastest, 'm/s').toBeLessThan(THROWN)
    for (let k = 0; k < 40; k++) step()
    expect(gunner.gun!.tool.lost).toBe(false)
    expect(drawn.at(-1)).toBe(asked.weapon)
    expect(gunner.grasp).toBeNull()
    for (const hand of ['R', 'L'] as const) expect(gunner.reach![hand].positionError, hand).toBeLessThan(ON_GRIP)
    disarmer.dispose()
    gunner.dispose()
  })
  it('left alone he pulls it free, and holds it at the player again', { timeout: 60000 }, () => {
    const { disarmer, retaker, heard, until, gunner } = scene()
    retaker.send('seize')
    until(() => heard.includes('withheld'), 400)
    expect(retaker.phase).toBeNull()
    expect(gunner.grasp).toBeNull()
    expect(disarmer.phase).toBe('armed')
  })
  it('he does not fire while the player has hold of the barrel', { timeout: 60000 }, () => {
    const { retaker, heard, until, shots } = scene()
    retaker.send('seize')
    until(() => heard.includes('seizing'), 120)
    const before = shots()
    until(() => heard.includes('withheld'), 400)
    expect(shots()).toBe(before)
  })
  it.each(['third', 'first'] as const)('punched out of his hands it falls (%s person), and stays when the blow is not enough', { timeout: 60000 }, (cameraMode) => {
    const { disarmer, retaker, heard, until, loose } = scene({ cameraMode })
    expect(retaker.send('knock')).toBe('goes')
    until(() => heard.includes('dropped'), 150)
    expect(disarmer.gun).toBeNull()
    until(() => loose()?.still === true, 300)
    const kept = scene({ cameraMode, chance: 0.99 })
    kept.retaker.send('knock')
    kept.until(() => kept.heard.includes('withheld'), 150)
    kept.until(() => kept.retaker.phase === null, 120)
    expect(kept.disarmer.phase).toBe('armed')
  })
  it('with the player’s own pistol in its holster his goes to the ground', { timeout: 60000 }, () => {
    const { retaker, heard, until, gunner, loose } = scene({ lost: false })
    expect(retaker.send('seize')).toBe('goes')
    until(() => heard.includes('dropped'), 400, () => retaker.pull())
    expect(loose()).not.toBeNull()
    expect(gunner.gun!.tool.holstered).toBe(true)
    expect(gunner.grasp).toBeNull()
  })
  it('not with a gun in the hand, nor from far away', { timeout: 60000 }, () => {
    const away = scene({ far: 4 })
    expect(away.retaker.send('seize')).toBe('far')
    const busy = scene({ lost: false })
    busy.gunner.act('draw')
    for (let i = 0; i < 90; i++) busy.step()
    expect(busy.retaker.send('seize')).toBe('busy')
    expect(busy.disarmer.phase).toBe('armed')
  })
})

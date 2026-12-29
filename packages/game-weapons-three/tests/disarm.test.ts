import { createDisarmer, createLooseGun, createMannequinGunner, createMannequinTarget } from '@adatechnology/game-characters-three/testing'
import type { DisarmWay, GunnerGun, LooseGun } from '@adatechnology/game-characters-three/testing'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVERS } from './support/revolvers'

const FRAME = 1 / 60
/** What a hand may be off the gun it has hold of while two bodies pull at it, metres; and one simply on its grip. */
const PULLED = 0.035, ON_GRIP = 0.02
/** No gun goes from hand to hand faster than this, metres a second. */
const THROWN = 3
/** Nor up from the floor as the whole body rises and turns with it. */
const LIFTED = 7.5
/** How far that hand may be turned from how it lies on the gun, radians. */
const TURNED = 0.55
type Side = 'R' | 'L'

const scene = (weapon: string, side: Side = 'R', chance = 0, cameraMode: 'first' | 'third' = 'third') => {
  let walk: { away: readonly [number, number, number]; speed: number; left: number } | null = null
  const bodyGuns = createBodyGuns()
  const guns = { create: (request: object) => bodyGuns.create(request as Parameters<typeof bodyGuns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: bodyGuns.finishesOf, handguns: bodyGuns.handguns, aim: () => 0 }
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = -Math.PI
  const gunner = createMannequinGunner({
    THREE,
    guns,
    player: () => ({ yaw: -Math.PI, position: [0, 0, 0], pitch: 0, cameraMode }) as never,
    ...(cameraMode === 'first' ? { step: ({ away, distance, seconds }) => { walk = { away, speed: distance / seconds, left: seconds } } } : {}),
    camera,
    side,
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const place = new THREE.Scene()
  const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex: 'male' }, at: [0.3, 0, 2.6], yaw: Math.PI, solve: () => undefined })
  place.add(gunner.avatar.root, target.avatar.root)
  const heard: string[] = []
  let loose: LooseGun | null = null
  const disarmer = createDisarmer({
    THREE,
    guns,
    rules: { seizing: createSeizing, knocked: knockOutcome },
    gunner: () => gunner,
    groundAt: () => 0,
    chance: () => chance,
    onChange: (what) => heard.push(what),
    onDrop({ weapon: dropped, ...from }) {
      const { tool } = guns.create({ THREE, weapon: dropped, side: 'R', hands: 1, holster: 'waist', pouch: 'waist' })
      loose = createLooseGun({ THREE, model: tool.model, parent: place, groundAt: () => 0, ...from })
    },
  })
  const step = (): void => {
    if (walk) {
      const { position } = gunner.avatar.root, gone = walk.speed * Math.min(FRAME, walk.left)
      position.set(position.x + walk.away[0] * gone, 0, position.z + walk.away[2] * gone)
      walk.left -= FRAME
      if (walk.left <= 0) walk = null
    }
    disarmer.update(FRAME)
    loose?.update(FRAME)
    target.update(FRAME)
    gunner.update(FRAME, false)
    // as the room turns it
    gunner.avatar.root.rotation.y = (gunner.heading?.yaw ?? -Math.PI) + Math.PI
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    place.updateMatrixWorld(true)
    gunner.avatar.eye(camera.position)
    camera.updateMatrixWorld(true)
  }
  for (let i = 0; i < 40; i++) step()
  const until = (is: () => boolean, most: number, each?: () => void): number => {
    let frames = 0
    for (; frames < most && !is(); frames++) {
      step()
      each?.()
    }
    expect(is(), `within ${(most * FRAME).toFixed(0)} s: ${disarmer.phase} ${heard.join(',')}`).toBe(true)
    return frames
  }
  const send = (way: DisarmWay): void => expect(disarmer.send(target, way)).toBe(true)
  return { gunner, target, disarmer, heard, step, until, send, side, loose: () => loose }
}

/** Cases that fail today (spec 032, evidence.md, T2.2): the list only goes down, and `it.fails` speaks up when one starts to pass. */
const PENDING: readonly string[] = ['revolver_38', 'taurus_82']

describe.each(['pistol', 'remington_870'] as const)('a gun taken from the hands: %s', (held) => {
  const own = held === 'pistol' ? 'glock_17' : held
  const seized = (weapon: string, side: Side): void => {
    const { gunner, disarmer, heard, until, send, step } = scene(weapon, side)
    send('seize')
    until(() => heard.includes('seized'), 420)
    const other = side === 'R' ? 'L' : 'R'
    let his = 0, mine = 0, turned = 0
    until(() => disarmer.phase !== 'seize', 300, () => {
      if (disarmer.phase !== 'seize') return
      his = Math.max(his, disarmer.reach.hold![other].positionError)
      turned = Math.max(turned, disarmer.reach.hold![other].angleError)
      mine = Math.max(mine, gunner.reach![side].positionError, gunner.reach![other].positionError)
    })
    expect(his, 'his hand off the gun').toBeLessThan(PULLED)
    expect(turned, 'his hand turned on it').toBeLessThan(TURNED)
    expect(mine, 'the hands that hold it off it').toBeLessThan(PULLED)
    expect(disarmer.phase).toBe('wrest')
    const at = new THREE.Vector3(), last = new THREE.Vector3()
    gunner.gun!.tool.model.getWorldPosition(last)
    let fastest = 0
    until(() => disarmer.phase === 'armed', 200, () => {
      const model = (disarmer.gun ?? gunner.gun)!.tool.model
      model.getWorldPosition(at)
      fastest = Math.max(fastest, at.distanceTo(last) / FRAME)
      last.copy(at)
      const barrel = disarmer.reach.hold?.[other]
      if (barrel) {
        his = Math.max(his, barrel.positionError)
        turned = Math.max(turned, barrel.angleError)
      }
    })
    expect(his, 'his hand off the gun he brings in').toBeLessThan(PULLED)
    expect(turned, 'his hand turned on it').toBeLessThan(TURNED)
    expect(fastest, 'the gun thrown').toBeLessThan(THROWN)
    expect(gunner.gun!.tool.lost).toBe(true)
    expect(gunner.gun!.tool.model.visible).toBe(false)
    for (let i = 0; i < 150; i++) step()
    expect(disarmer.reach.gun!.R.positionError).toBeLessThan(ON_GRIP)
    expect(disarmer.reach.gun!.L.positionError).toBeLessThan(ON_GRIP)
    expect(heard).toEqual(['seized', 'taken'])
  }
  const SEIZED: ReadonlyArray<readonly [string, Side]> = held === 'pistol' ? [['glock_17', 'R'], ['glock_19', 'L'], ['desert_eagle_mark_xix', 'R'], ...REVOLVERS.map((id) => [id, 'R'] as const)] : [['remington_870', 'R'], ['remington_870', 'L']]
  if (held === 'pistol') it('every pending weapon is one of the cases', () => expect(PENDING.filter((id) => !SEIZED.some(([weapon]) => weapon === id))).toEqual([]))
  for (const [weapon, side] of SEIZED) (PENDING.includes(weapon) ? it.fails : it)(`${weapon} in the ${side} hand: seized by the barrel, pulled about, wrested and held by the one who took it`, { timeout: 110000 }, () => seized(weapon, side))
  it('is kept by pulling it back, and he goes back to where he stood', { timeout: 60000 }, () => {
    const { gunner, target, disarmer, heard, until, send } = scene(own)
    const stood = target.avatar.root.position.clone()
    send('seize')
    until(() => heard.includes('seized'), 420)
    let frame = 0
    until(() => heard.includes('kept'), 300, () => {
      if (frame++ % 9 === 0) disarmer.tug()
    })
    until(() => disarmer.phase === null, 420)
    expect(gunner.gun!.tool.lost).toBe(false)
    expect(gunner.strain).toBeNull()
    expect(gunner.reach!.R.positionError).toBeLessThan(ON_GRIP)
    expect(target.avatar.root.position.distanceTo(stood)).toBeLessThan(0.05)
  })
  it.each([
    ...([[-0.12, 0.42], [0.5, 0.3], [0.1, 0.3]] as const).map(([x, z]) => [own, x, z] as const),
    ...(held === 'pistol' ? REVOLVERS.map((id) => [id, -0.12, 0.42] as const) : []),
  ])('%s knocked out of the hand falls to the ground, and is picked up from there, %s to the left and %s ahead', { timeout: 60000 }, (weapon, x, z) => {
    const { gunner, heard, until, send, loose, step } = scene(weapon)
    send('knock')
    until(() => heard.includes('dropped'), 420)
    until(() => loose()!.still, 240)
    expect(loose()!.root.position.y).toBeLessThan(0.06)
    // whoever plays walks to it: here it is brought before him
    const { root } = loose()!
    root.position.set(0, 0.018, 0)
    const { x: offX, z: offZ } = root.children[0]!.getWorldPosition(new THREE.Vector3())
    root.position.set(x - offX, 0.018, z - offZ)
    for (let i = 0; i < 60; i++) step()
    const { trunk, blade } = gunner.gun!.tool
    expect([trunk?.lean ?? 0, blade ?? 0].map(Math.abs), 'it stands upright again with no gun to lean into').toEqual([0, 0])
    expect(gunner.pickUp(root.children[0]!)).toBe(true)
    until(() => gunner.gun!.tool.action === 'draw', 240)
    const at = new THREE.Vector3(), last = gunner.gun!.tool.model.getWorldPosition(new THREE.Vector3())
    expect(last.distanceTo(root.children[0]!.getWorldPosition(at)), 'it starts from where it lies').toBeLessThan(0.02)
    let jumps = 0, fastest = 0
    until(() => gunner.gun!.tool.action === null, 240, () => {
      jumps = Math.max(jumps, gunner.reach!.R.carried)
      fastest = Math.max(fastest, gunner.gun!.tool.model.getWorldPosition(at).distanceTo(last) / FRAME)
      last.copy(at)
    })
    expect(gunner.gun!.tool.lost).toBe(false)
    expect(jumps, 'the gun off the floor to a hand that did not get to it').toBeLessThan(PULLED)
    expect(fastest, 'the gun thrown').toBeLessThan(LIFTED)
    for (let i = 0; i < 120; i++) step()
    expect(gunner.reach!.R.positionError).toBeLessThan(ON_GRIP)
  })
  it.each(['R', 'L'] as const)('in the first person he steps up to it, facing where he looks, side %s', { timeout: 60000 }, (side) => {
    const { gunner, heard, until, send, loose, step } = scene(own, side, 0, 'first')
    send('knock')
    until(() => heard.includes('dropped'), 420)
    until(() => loose()!.still, 240)
    const { root } = loose()!
    root.position.set(-0.1, 0.018, 0.85)
    for (let i = 0; i < 60; i++) step()
    expect(gunner.pickUp(root.children[0]!)).toBe(true)
    until(() => gunner.gun!.tool.action === 'draw', 300)
    const { tool } = gunner.gun!, { root: body } = gunner.avatar
    const at = new THREE.Vector3(), last = body.worldToLocal(tool.model.getWorldPosition(new THREE.Vector3()))
    let off = 0, fastest = 0, frame = 0
    const watch = (): void => {
      // until the body starts back up: from there the gun is laid on the view, farther out than the bowed body holds it, and stays in the hand
      if (frame++ < 45) off = Math.max(off, gunner.reach![side].carried)
      fastest = Math.max(fastest, body.worldToLocal(tool.model.getWorldPosition(at)).distanceTo(last) / FRAME)
      last.copy(at)
    }
    until(() => tool.action === null, 240, watch)
    for (let i = 0; i < 90; i++) {
      step()
      watch()
    }
    expect(off, 'the gun off the floor to a hand that did not get to it').toBeLessThan(PULLED)
    expect(fastest, 'the gun thrown').toBeLessThan(LIFTED)
    expect(gunner.reach![side].carried, 'in the hand, before the eyes').toBeLessThan(ON_GRIP)
    root.position.set(0, 0.018, 4)
    gunner.lose(true)
    expect(gunner.pickUp(root.children[0]!), 'too far for a step').toBe(false)
  })
  it.each([['R', -1], ['R', 1], ['L', -1], ['L', 1]] as const)('whichever way it fell the %s hand closes on it, side %s up', { timeout: 95000 }, (side, up) => {
    const { gunner, step } = scene(own, side)
    const lies = new THREE.Object3D(), gun = new THREE.Object3D()
    lies.add(gun)
    for (let way = 0; way < 6; way++) {
      gunner.lose(true)
      for (let i = 0; i < 100; i++) step()
      const angle = (way * Math.PI) / 3, along = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)), right = new THREE.Vector3(0, up, 0)
      gun.position.set(0, 0, 0)
      gun.quaternion.identity()
      lies.position.set(side === 'R' ? -0.19 : 0.19, 0.018, 0.4)
      lies.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, new THREE.Vector3().crossVectors(right, along), right))
      lies.updateMatrixWorld(true)
      expect(gunner.pickUp(gun)).toBe(true)
      let off = 0, isSeen = false
      for (let i = 0, on = 0; i < 240 && on < 45; i++) {
        step()
        if (gunner.gun!.tool.action !== 'draw') continue
        on++
        off = Math.max(off, gunner.reach![side].carried)
        const { visible, matrixWorld } = gunner.gun!.tool.model
        if (visible && !isSeen) expect(new THREE.Vector3().setFromMatrixPosition(matrixWorld).distanceTo(gun.getWorldPosition(new THREE.Vector3())), 'the one in the hand takes the place of the one on the floor').toBeLessThan(ON_GRIP)
        isSeen = visible
      }
      expect(isSeen).toBe(true)
      expect(off, `the gun jumps to the hand, muzzle ${way * 60} degrees`).toBeLessThan(0.01)
      for (let i = 0; i < 100; i++) step()
    }
  })
  it('one out of reach stays where it lies', { timeout: 60000 }, () => {
    const { gunner, heard, until, send, loose, step } = scene(own)
    send('knock')
    until(() => heard.includes('dropped'), 420)
    until(() => loose()!.still, 240)
    loose()!.root.position.set(0, 0.018, 1.1)
    step()
    expect(gunner.pickUp(loose()!.root.children[0]!)).toBe(false)
  })
  it('hit on the hand he keeps it by', { timeout: 60000 }, () => {
    const { gunner, disarmer, heard, until, send } = scene(own, 'R', 0.99)
    send('knock')
    until(() => heard.includes('kept'), 420)
    until(() => disarmer.phase === null, 420)
    expect(gunner.gun!.tool.lost).toBe(false)
    expect(gunner.strain).toBeNull()
  })
})

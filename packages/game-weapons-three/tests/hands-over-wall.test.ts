import { skeleton as pure } from '@adatechnology/game-characters'
import { createArmedBody, createMannequinGunner, createMannequinTarget } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerGuns, GunnerShields, MannequinGunner } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyShields } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'
import { openRangeRoom } from './support/range-in-room'

// What the hands hold goes with them: over a low wall, in the hands of someone, and with no gun on the body at all.
const FRAME = 1 / 60
const WALL = { height: 0.95, depth: 0.2 }
const KNIFE = 'tactical_knife'
const SHIELD = 'ballistic_shield'
/** The most a wrist goes in a frame, metres: 0.145 in the move itself, more while it turns the body out of the stance of a shotgun (54 degrees). */
const WRIST_STEP = { move: 0.16, turned: 0.2 } as const
/** From the wrist to the middle of the shield's bar, the fist closed on it, metres. */
const ON_BAR = 0.14
vi.setConfig({ testTimeout: 120_000 })

type Loadout = Parameters<MannequinGunner['carry']>[0]
type Mode = 'first' | 'third'
const benchOf = ({ mode = 'third', side = 'R', shield = false }: { readonly mode?: Mode; readonly side?: 'R' | 'L'; readonly shield?: boolean } = {}) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const carried = new THREE.Group()
  const grasp: { at: readonly number[] } = { at: [0, 0, 0] }
  const make = createBodyShields(() => ({ root: carried, remove: () => undefined }) as never)
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request: never) => guns.create(request) as unknown as GunnerGun, wield: guns.wield, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 } as unknown as GunnerGuns,
    shields: {
      goesWith: make.goesWith,
      create: (request: never) => {
        const made = make.create(request)
        if (made?.body.grasp) grasp.at = made.body.grasp.at
        return made
      },
    } as unknown as GunnerShields,
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: mode, speed: 0 }) as never,
    camera,
    side,
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, ...(shield ? { shield: SHIELD } : {}) },
  })
  const { avatar } = gunner
  const wrist = (at: 'R' | 'L'): THREE.Vector3 => avatar.mannequin.nodes.get(`wrist${at}`)!.getWorldPosition(new THREE.Vector3())
  const last = { R: null, L: null } as Record<'R' | 'L', THREE.Vector3 | null>
  const most = { step: 0, offBar: 0 }
  const step = (vault: { readonly wall: typeof WALL; readonly time: number } | null = null): void => {
    gunner.update(FRAME, false)
    // the room gives the body its yaw every frame, before it poses
    avatar.root.rotation.y = 0
    avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0, vault })
    avatar.root.updateMatrixWorld(true)
    camera.position.copy(avatar.eye())
    for (const at of ['R', 'L'] as const) {
      const now = wrist(at)
      if (last[at]) most.step = Math.max(most.step, now.distanceTo(last[at]))
      last[at] = now
    }
    if (gunner.shield && !gunner.shield.hung) most.offBar = Math.max(most.offBar, wrist(side === 'R' ? 'L' : 'R').distanceTo(carried.localToWorld(new THREE.Vector3(...(grasp.at as [number, number, number])))))
  }
  const stand = (frames: number): void => {
    for (let i = 0; i < frames; i++) step()
  }
  const goOver = (): void => {
    const vault = avatar.vault(WALL)!
    const { from, to } = vault.span(vault.front)
    for (let time = from; time < to; time += FRAME) {
      avatar.root.position.z += vault.along(time) - vault.along(Math.max(from, time - FRAME))
      step({ wall: WALL, time })
    }
  }
  return { gunner, carried, wrist, most, stand, goOver, step, wear: (loadout: Loadout, blade = '') => (gunner.wield(blade), gunner.carry(loadout)) }
}
const inHand = (weapon: string) => ({ weapon, inHand: true }) as const
const away = (weapon: string) => ({ weapon, inHand: false }) as const

describe('a hand weapon on a body with no gun', () => {
  it.each(['first', 'third'] as const)('is in its hand, seen in the %s person', (mode) => {
    const { gunner, stand, wrist, wear } = benchOf({ mode })
    expect(wear({}, KNIFE)).toBe(true)
    stand(30)
    const model = gunner.avatar.mannequin.nodes.get('wristR')!.children.at(-1)!
    expect(model.getWorldPosition(new THREE.Vector3()).distanceTo(wrist('R'))).toBeLessThan(0.3)
    expect(gunner.avatar.vault(WALL)).not.toBeNull()
    expect(wear({})).toBe(false)
    stand(5)
    gunner.dispose()
  })
  it('is taken by bare hands in the range', async () => {
    const { room, run, close } = await openRangeRoom({ weapon: 'fists' })
    const inWrist = (): THREE.Object3D[] => {
      const found: THREE.Object3D[] = []
      room.scene.traverse((object: THREE.Object3D) => void (object.name === 'wristR' && found.push(...object.children)))
      return found
    }
    const before = new Set(inWrist())
    room.setTool(KNIFE)
    run(0.5)
    const taken = inWrist().filter((object) => !before.has(object))
    expect(taken).toHaveLength(1)
    // laid in the fist by its grip, not at the joint it was made at
    expect(taken[0]!.position.length()).toBeGreaterThan(0.03)
    close()
  })
})

describe('over a low wall with the hands on something', () => {
  it.each([
    ['a pistol', { main: inHand('glock_17') }, '', 'third'],
    ['a pistol', { main: inHand('glock_17') }, '', 'first'],
    ['a rifle', { main: inHand('ak_47') }, '', 'third'],
    ['a shotgun', { main: inHand('remington_870') }, '', 'third'],
    ['a knife', { main: away('glock_17') }, KNIFE, 'third'],
  ] as const)('%s: the wrists come to the move and back to it without a jump (%#)', (_name, loadout, blade, mode) => {
    const { gunner, most, stand, goOver, wear } = benchOf({ mode })
    expect(wear(loadout, blade)).toBe(true)
    stand(60)
    most.step = 0
    goOver()
    stand(60)
    expect(most.step).toBeLessThan(loadout.main.weapon === 'remington_870' ? WRIST_STEP.turned : WRIST_STEP.move)
    gunner.dispose()
  })
  it.each(['R', 'L'] as const)('the hand with the knife keeps off the wall, and with both hands full it goes over none (%s)', (side) => {
    const other = side === 'R' ? 'L' : 'R'
    const low = (blade: string): Record<'R' | 'L', number> => {
      const { gunner, wrist, wear, stand, step } = benchOf({ side })
      wear({ main: away('glock_17') }, blade)
      stand(30)
      const vault = gunner.avatar.vault(WALL)!
      const { from, to } = vault.span(vault.front)
      const least = { R: Infinity, L: Infinity }
      for (let time = from; time < to; time += FRAME) {
        step({ wall: WALL, time })
        // both palms are on the top about the middle of the move
        if (time > from + (to - from) * 0.3 && time < from + (to - from) * 0.6) for (const at of ['R', 'L'] as const) least[at] = Math.min(least[at], wrist(at).y)
      }
      gunner.dispose()
      return least
    }
    const bare = low(''), withKnife = low(KNIFE)
    expect(withKnife[side]).toBeGreaterThan(bare[side] + 0.05)
    expect(Math.abs(withKnife[other] - bare[other])).toBeLessThan(0.02)
    for (const [loadout, blade, shield] of [
      [{ main: inHand('glock_17') }, '', true],
      [{ main: away('glock_17') }, KNIFE, true],
      [{ main: inHand('glock_17'), second: inHand('beretta_92fs') }, '', false],
    ] as const) {
      const { gunner, wear, stand } = benchOf({ side, shield })
      wear(loadout, blade)
      stand(5)
      expect(gunner.avatar.vault(WALL)).toBeNull()
      gunner.dispose()
    }
  })
})

describe('a shield goes with the arm that has it', () => {
  it('of the player, seized', () => {
    const { gunner, most, stand, wear } = benchOf({ shield: true })
    wear({ main: inHand('glock_17') })
    stand(60)
    most.offBar = 0
    const { skeleton } = gunner.avatar
    const pulled = pure.biteHoldOf(skeleton, skeleton, 'forearm_side', 'L').victim
    gunner.avatar.setAction((pose) => {
      pose.set(pulled)
      return { weight: 1, lids: 0, takesArms: true }
    })
    stand(40)
    gunner.avatar.setAction(null)
    stand(40)
    expect(most.offBar).toBeLessThan(ON_BAR)
    gunner.dispose()
  })
  it('of the player, knocked down', () => {
    const { gunner, most, stand, wear } = benchOf({ shield: true })
    wear({ main: inHand('glock_17') })
    stand(60)
    most.offBar = 0
    const { skeleton } = gunner.avatar
    const lie = pure.ground.groundAnimationsOf(skeleton).find(({ id }) => id === 'knockout_back')!
    const falling = pure.compileSequence(skeleton, lie)
    let t = 0
    gunner.avatar.setDown((pose, dt) => {
      // (at its very end a sequence is at its start again)
      t = Math.min(lie.duration - 0.001, t + dt)
      pure.sampleSequence(falling, t, pose)
      return { animation: lie, t, lids: 0 }
    })
    stand(60)
    expect(gunner.avatar.mannequin.nodes.get('pelvis')!.getWorldPosition(new THREE.Vector3()).y).toBeLessThan(0.4)
    expect(most.offBar).toBeLessThan(ON_BAR)
    gunner.dispose()
  })
  it('of the player, hung from its sling over a wall: it stays before the chest', () => {
    const { gunner, carried, stand, step, wear } = benchOf({ shield: true })
    gunner.hangShield()
    wear({ main: inHand('glock_17') })
    // held there as while the hands reload
    stand(1)
    expect(gunner.shield!.hung).toBe(true)
    const chest = gunner.avatar.mannequin.nodes.get('thoracic')!
    const apart = (): THREE.Vector3 => chest.worldToLocal(carried.getWorldPosition(new THREE.Vector3()))
    const vault = gunner.avatar.vault(WALL)!
    const { from, to } = vault.span(vault.front)
    let start: THREE.Vector3 | null = null, most = 0
    for (let time = from; time < to; time += FRAME) {
      gunner.shield!.hangs()
      step({ wall: WALL, time })
      start ??= apart()
      most = Math.max(most, apart().distanceTo(start))
    }
    expect(most).toBeLessThan(0.02)
    gunner.dispose()
  })
  it('of someone else, seized', () => {
    const guns = createBodyGuns(), place = new THREE.Scene(), carried = new THREE.Group()
    place.add(carried)
    const target = createMannequinTarget({ THREE, id: 'npc', name: 'npc', body: { sex: 'male' }, at: [1, 0, -3], yaw: 0.4, solve: () => undefined })
    place.add(target.avatar.root)
    const shields = createBodyShields(() => ({ root: carried, remove: () => undefined }) as never)
    let at: readonly [number, number, number] = [0, 0, 0]
    const body = createArmedBody({
      THREE, target, weapon: 'glock_17', parent: place, groundAt: () => 0,
      guns: { create: (request: never) => guns.create(request) as unknown as GunnerGun },
      shield: { id: SHIELD, shields: { goesWith: shields.goesWith, create: (request: never) => {
        const made = shields.create(request)
        at = made!.body.grasp!.at
        return made
      } } as unknown as GunnerShields },
    })
    const { avatar } = target
    const wrist = avatar.mannequin.nodes.get('wristL')!
    let most = 0
    const run = (frames: number): void => {
      for (let i = 0; i < frames; i++) {
        body.update(FRAME)
        target.update(FRAME)
        body.settle()
        place.updateMatrixWorld(true)
        most = Math.max(most, wrist.getWorldPosition(new THREE.Vector3()).distanceTo(carried.localToWorld(new THREE.Vector3(...at))))
      }
    }
    run(60)
    most = 0
    const pulled = pure.biteHoldOf(avatar.skeleton, avatar.skeleton, 'forearm_side', 'L').victim
    avatar.setAction((pose) => {
      pose.set(pulled)
      return { weight: 1, lids: 0, takesArms: true }
    })
    run(40)
    expect(most).toBeLessThan(ON_BAR)
    body.dispose()
  })
})

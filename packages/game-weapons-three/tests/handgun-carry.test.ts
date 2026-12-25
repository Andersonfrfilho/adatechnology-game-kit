import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerGuns, GunnerSettings, MannequinGunner } from '@adatechnology/game-characters-three/testing'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-23: two or three pistols, each in its own holster with its own magazines; one is drawn into one hand and another may be into the other.
const FRAME = 1 / 60
/** A hand going to a holster and back passes no point in between: metres in a frame. */
const JUMP = 0.1
/** The hand's reach of a gun that is out, metres. */
const HELD = 0.03

type Bench = { readonly gunner: MannequinGunner; readonly made: Map<string, GunnerGun>; readonly told: string[]; step(frames?: number): void; readonly jump: { most: number } }
const benchOf = (settings: Partial<GunnerSettings> = {}, side: 'R' | 'L' = 'R', cameraMode: 'first' | 'third' = 'third'): Bench => {
  const guns = createBodyGuns()
  const made = new Map<string, GunnerGun>()
  const told: string[] = []
  const gunner = createMannequinGunner({
    THREE,
    guns: {
      create: (request) => {
        const gun = guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun
        made.set(`${request.weapon}:${request.side}`, gun)
        return gun
      },
      show: () => undefined,
      finishesOf: guns.finishesOf,
      aim: () => 0,
    } as GunnerGuns,
    player: () => ({ pitch: 0, yaw: 0, cameraMode, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side,
    onHand: (off, weapon) => told.push(`${off ? 'other' : 'firing'} ${weapon ?? '-'}`),
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, ...settings },
  })
  const wrists = (['R', 'L'] as const).map((of) => gunner.avatar.mannequin.nodes.get(`wrist${of}`)!)
  const last: (THREE.Vector3 | null)[] = [null, null]
  const jump = { most: 0 }
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      gunner.avatar.root.updateMatrixWorld(true)
      wrists.forEach((wrist, k) => {
        const at = wrist.getWorldPosition(new THREE.Vector3())
        if (last[k]) jump.most = Math.max(jump.most, at.distanceTo(last[k]!))
        last[k] = at
      })
    }
  }
  return { gunner, made, told, step, jump }
}
const THREE_GUNS = { main: { weapon: 'beretta_92fs', inHand: true }, second: { weapon: 'glock_17', inHand: false }, third: { weapon: 'colt_m1911', inHand: false } } as const
const inHands = ({ gunner }: Bench): string => gunner.carried.filter(({ inHand }) => inHand).map(({ weapon }) => weapon).join(' + ')

describe('three pistols on a body', () => {
  it.each(['R', 'L'] as const)('draws one into each hand and changes the firing hand’s for the third (%s)', (side) => {
    const bench = benchOf({}, side)
    const { gunner, told, step, jump } = bench
    const other = side === 'R' ? 'L' : 'R'
    gunner.carry(THREE_GUNS)
    step(30)
    jump.most = 0
    const second = bench.made.get(`glock_17:${other}`)!, first = bench.made.get(`beretta_92fs:${side}`)!, third = bench.made.get(`colt_m1911:${side}`)!
    expect(second.tool.holstered && third.tool.holstered).toBe(true)
    expect(first.tool.single).toBe(0)

    expect(gunner.toggle('second')).toBe(true)
    step(120)
    expect(inHands(bench)).toBe('beretta_92fs + glock_17')
    expect(first.tool.single).toBe(1)
    expect(second.tool.single).toBe(1)

    expect(gunner.toggle('third')).toBe(true)
    // one hand, one gun: the first is home before the third moves
    while (!first.tool.holstered) {
      expect(third.tool.holstered).toBe(true)
      step()
    }
    step(120)
    expect(inHands(bench)).toBe('glock_17 + colt_m1911')
    expect(gunner.weapon).toBe('colt_m1911')

    expect(gunner.toggle('main')).toBe(true)
    step(200)
    expect(inHands(bench)).toBe('beretta_92fs + glock_17')
    expect(gunner.toggle('second')).toBe(true)
    step(120)
    // alone again, it is held in both hands
    expect(inHands(bench)).toBe('beretta_92fs')
    expect(first.tool.single).toBe(0)
    expect(gunner.reach![other].positionError).toBeLessThan(HELD)

    expect(gunner.toggle('main')).toBe(true)
    step(120)
    expect(gunner.toggle('second')).toBe(true)
    step(120)
    expect(inHands(bench)).toBe('glock_17')
    expect(second.tool.single).toBe(0)
    expect(told).toEqual(['other glock_17', 'firing -', 'firing colt_m1911', 'firing -', 'firing beretta_92fs', 'other -', 'firing -', 'other glock_17'])
    expect(jump.most).toBeLessThan(JUMP)
    gunner.dispose()
  })

  it('counts the magazines of each gun apart, and has no more once its pouch is empty', () => {
    const { gunner, step } = benchOf({ counted: true })
    gunner.carry(THREE_GUNS)
    step(5)
    const spares = (): number[] => gunner.carried.map((gun) => gun.spares)
    const [each] = spares()
    expect(each).toBe(2)
    for (let left = each! - 1; left >= 0; left--) {
      expect(gunner.act('reload')).toBe(true)
      step(260)
      expect(spares()).toEqual([left, 2, 2])
    }
    expect(gunner.act('reload')).toBe(false)
    gunner.restock()
    expect(spares()).toEqual([2, 2, 2])
    gunner.dispose()
  })
})

/** Edges of what is drawn under `root` that go through what is drawn under `other`. */
const crossings = (root: THREE.Object3D, other: THREE.Object3D): number => {
  const box = new THREE.Box3().setFromObject(other, true)
  if (!box.intersectsBox(new THREE.Box3().setFromObject(root, true))) return 0
  const ray = new THREE.Raycaster()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), way = new THREE.Vector3()
  let count = 0
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const at = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    const corner = (i: number, into: THREE.Vector3): THREE.Vector3 => into.fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    for (let i = 0; i < (index ? index.count : at.count); i++) {
      corner(i, a)
      corner(i % 3 === 2 ? i - 2 : i + 1, b)
      const length = way.subVectors(b, a).length()
      if (length < 1e-4 || !(box.containsPoint(a) || box.containsPoint(b) || new THREE.Ray(a, way.clone().normalize()).intersectsBox(box))) continue
      ray.set(a, way.normalize())
      ray.far = length
      if (ray.intersectObject(other, true).length > 0) count++
    }
  })
  return count
}

describe('what three pistols are carried in', () => {
  const HOLSTERS = ['waist', 'thigh', 'chest'] as const
  const cases = HOLSTERS.flatMap((holster) => (['waist', 'thigh'] as const).flatMap((secondHolster) => HOLSTERS.filter((thirdHolster) => thirdHolster !== holster).map((thirdHolster) => ({ holster, secondHolster, thirdHolster }))))
  it.each(cases)('nothing goes through anything else: $holster, $secondHolster, $thirdHolster', (settings) => {
    const { gunner, made, step } = benchOf(settings)
    gunner.carry({ ...THREE_GUNS, main: { weapon: 'beretta_92fs', inHand: false } })
    step(30)
    const pieces = [...made].flatMap(([name, gun]) => [
      { name: `${name} holster`, of: name, root: gun.holster!.root }, { name: `${name} gun`, of: name, root: gun.tool.model }, { name: `${name} pouch`, of: `${name} pouch`, root: gun.pouch!.root },
    ])
    const through = pieces.flatMap((piece, i) => pieces.slice(i + 1).filter(({ of }) => of !== piece.of).flatMap((next) => {
      const count = crossings(piece.root, next.root) + crossings(next.root, piece.root)
      return count > 0 ? [`${piece.name} x ${next.name}: ${count}`] : []
    }))
    expect(through).toEqual([])
    gunner.dispose()
  })
})

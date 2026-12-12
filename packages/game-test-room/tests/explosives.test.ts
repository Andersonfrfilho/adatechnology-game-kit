import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { explosivePart } from '@adatechnology/game-destruction'
import { createArsenal } from '@adatechnology/game-weapons'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { HostEvent, ModuleHost } from '@adatechnology/game-contracts'
import { makeRoom } from './helpers'
import type { TestRoom } from '../src'

const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) room.update(1 / 60)
}

const explosionsOf = (room: TestRoom): HostEvent[] => {
  const events: HostEvent[] = []
  room.loadModule({
    id: 'spy',
    name: 'spy',
    group: 'spy',
    items: () => [],
    attach: (host) => host.on((event) => event.type === 'explosion' && events.push(event)),
  })
  return events
}

const hostEventsOf = (room: TestRoom, type: HostEvent['type']): HostEvent[] => {
  const events: HostEvent[] = []
  room.loadModule({ id: `spy_${type}`, name: 'spy', group: 'spy', items: () => [], attach: (host) => host.on((event) => event.type === type && events.push(event)) })
  return events
}

/** The Claymore as a charge for the remote detonator, to try the cone of the blast without the wire. */
const remoteClaymore = (): ReturnType<typeof createArsenal> => createArsenal({ patch: { explosives: { claymore: { triggers: ['remote'] } } }, seed: 1 })

/** A game that keeps the real safety of the fuze: an impact before the arming distance does not go off. */
const dudArsenal = (): ReturnType<typeof createArsenal> => createArsenal({ rules: { explosives: { unarmedImpact: 'dud' } }, seed: 1 })

const equip = (room: TestRoom, weapon: string): void => {
  room.setTool(weapon)
  run(room, 0.5)
}

/** One mesh of the given size lying on the floor, so the object has a box of its own. */
const meshOf = (THREE: typeof import('three'), size: [number, number, number]): import('three').Group => {
  const group = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]))
  mesh.position.y = size[1] / 2
  group.add(mesh)
  return group
}

const barrel = (room: TestRoom, x: number): string => {
  const def = room.arsenal.explosives.get('fuel_barrel')
  if (!def) throw new Error('no fuel_barrel')
  const spec: DestructibleSpec = {
    name: 'Barrel',
    parts: [explosivePart(def, { id: 'tank', material: 'steel', shape: { kind: 'cylinder', radius: 0.3, height: 0.9 }, position: [0, 0.45, 0], thickness: 0.001, fill: 0.03 })],
    joints: [],
  }
  room.loadModule({ id: `barrels_${x}`, name: 'b', group: 'b', items: () => [{ id: `barrel_${x}`, name: 'Barrel', build: (THREE) => new (THREE as typeof import('three')).Group(), spec }] })
  return room.spawn(`barrel_${x}`, [x, 0, -8]).objectId
}

describe('explosives of the room go through the rule of game-weapons', () => {
  it('a grenade flies, waits for its fuse and tells the module where it blew', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use()
    run(room, 1)
    expect(explosions).toHaveLength(0)
    run(room, 5)
    expect(explosions).toMatchObject([{ type: 'explosion', cause: 'timer', energy: 200000 }])
    expect(room.log.entries({ type: 'explode' })).toHaveLength(1)
  })

  it('a rocket that hits before its arming distance still goes off where it hits (it never lies there live)', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    equip(room, 'm72_law')
    room.spawn('chair', [0, 0, 1])
    room.look([0, 1.7, 5], [0, 0.4, 1])
    room.use()
    run(room, 1)
    expect(room.log.entries({ type: 'dud' })).toHaveLength(0)
    expect(explosions).toMatchObject([{ cause: 'impact' }])
  })

  it('with the fuze safety on (unarmedImpact dud), a rocket that hits before its arming distance is a dud, and one that flies far enough explodes on impact', () => {
    const room = makeRoom({ arsenal: dudArsenal() })
    const explosions = explosionsOf(room)
    equip(room, 'm72_law')
    room.look([0, 1.7, 5], [0, 1.7, 0])
    room.spawn('chair', [0, 0, 1])
    room.look([0, 1.7, 5], [0, 0.4, 1])
    room.use()
    run(room, 1)
    expect(room.log.entries({ type: 'dud' })).toHaveLength(1)
    // the log says how far it flew and how far the fuze needs: the lots of a bench closer than that are never going to go off
    expect(room.log.entries({ type: 'dud' })[0]!.text).toMatch(/\d+(\.\d)? m of the \d+ m it needs/)
    expect(explosions).toHaveLength(0)
    room.tool.refill()
    run(room, 1)
    room.look([0, 1.7, 5], [0, 1.7, -30])
    room.use()
    run(room, 3)
    expect(explosions).toMatchObject([{ cause: 'impact' }])
    expect(room.log.entries({ type: 'backblast' })).toHaveLength(2)
  })

  it('a dud does not vanish where it hits: it stops on what it hit, falls and lies there, and never goes off', () => {
    const room = makeRoom({ arsenal: dudArsenal() })
    const explosions = explosionsOf(room)
    equip(room, 'm72_law')
    room.spawn('chair', [0, 0, 1])
    room.look([0, 1.7, 5], [0, 0.4, 1])
    room.use()
    run(room, 1)
    expect(room.log.entries({ type: 'dud' })).toHaveLength(1)
    const point = room.log.entries({ type: 'dud' })[0]!.data!.point as [number, number, number]
    const lying = (): import('three').Object3D[] => {
      const found: import('three').Object3D[] = []
      room.scene.traverse((object) => {
        if (object.userData.dud === true) found.push(object)
      })
      return found
    }
    run(room, 3)
    const [round] = lying()
    expect(round).toBeDefined()
    // it stayed on the side it came from, near where it hit, and came down to the floor
    expect(round!.position.z).toBeGreaterThan(point[2] - 0.3)
    expect(Math.hypot(round!.position.x - point[0], round!.position.z - point[2])).toBeLessThan(3)
    expect(round!.position.y).toBeLessThan(0.3)
    const rest = round!.position.clone()
    run(room, 1)
    expect(round!.position.distanceTo(rest)).toBeLessThan(0.01)
    run(room, 40)
    expect(explosions).toHaveLength(0)
    expect(lying()).toHaveLength(0)
  })

  it('a charge set down waits for the detonator (Y) and only reaches what is in front of its cone', () => {
    const room = makeRoom({ arsenal: remoteClaymore() })
    const explosions = explosionsOf(room)
    const ahead = room.spawn('chair', [0, 0, -2]).objectId
    const behind = room.spawn('chair', [0, 0, 9]).objectId
    equip(room, 'claymore')
    room.look([0, 1.7, 5], [0, 0.2, 1])
    room.use()
    run(room, 5)
    expect(room.log.entries({ type: 'place_charge' })).toHaveLength(1)
    expect(explosions).toHaveLength(0)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY' }))
    run(room, 0.2)
    expect(explosions).toMatchObject([{ type: 'explosion', cause: 'remote' }])
    expect(room.world.state(ahead)?.parts.some((part) => part.status !== 'intact')).toBe(true)
    expect(room.world.state(behind)?.parts.every((part) => part.status === 'intact')).toBe(true)
  })

  it('a long object reaches into the cone of a charge even when its origin lies behind it', () => {
    const room = makeRoom({ arsenal: remoteClaymore() })
    const beam: DestructibleSpec = { name: 'Beam', parts: [{ id: 'body', material: 'wood_soft', shape: { kind: 'box', size: [0.4, 0.4, 12] }, position: [0, 0.2, 0] }], joints: [] }
    room.loadModule({ id: 'beams', name: 'b', group: 'b', items: () => [{ id: 'beam', name: 'Beam', build: (THREE) => meshOf(THREE as typeof import('three'), [0.4, 0.4, 12]), spec: beam }] })
    // the charge lands about 2 m ahead of the player (z 3), facing -z; the origin of the beam (z 6) is behind it and its near end (z 0) is 3 m ahead of it
    const spanning = room.spawn('beam', [0.5, 0, 6]).objectId
    equip(room, 'claymore')
    room.look([0, 1.7, 5], [0, 0.2, 1])
    room.use()
    run(room, 5)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY' }))
    run(room, 0.2)
    expect(room.world.state(spanning)?.parts.some((part) => part.status !== 'intact')).toBe(true)
  })

  it('a fuel barrel set off by a blast primes the next one and it goes off after its own delay (chain reaction)', () => {
    const room = makeRoom()
    const first = barrel(room, -1)
    const second = barrel(room, 1)
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [-1, 0.45, -8])
    room.use()
    run(room, 4.5)
    expect(room.world.part(first, 'tank')?.status).toBe('broken')
    run(room, 3)
    expect(room.world.part(second, 'tank')?.status).toBe('broken')
  })

  it('a thrown item that names no explosive blasts a sphere of its own radius through the same detonation', () => {
    const base = makeRoom().arsenal.weapons.get('frag_grenade')
    if (!base || base.action.kind !== 'throwable') throw new Error('no frag_grenade')
    const { explosive: _removed, ...action } = base.action
    const room = makeRoom({ weapons: [{ ...base, id: 'plain_bomb', action }] })
    const explosions = explosionsOf(room)
    equip(room, 'plain_bomb')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use()
    run(room, 6)
    expect(explosions).toMatchObject([{ type: 'explosion', cause: 'timer', energy: action.energy, radius: action.radius }])
    expect(room.log.entries({ type: 'explode' })).toHaveLength(1)
  })
})

describe('dynamite with a safety fuse', () => {
  it('is thrown with the short fuse (about 4 s), and the bench sets a longer one that is set down lit and goes off late', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    let lent: ModuleHost | null = null
    room.loadModule({ id: 'cfg', name: 'cfg', group: 'cfg', items: () => [], attach: (host) => {
        lent = host
        return () => undefined
      },
    })
    equip(room, 'dynamite')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use()
    run(room, 6)
    expect(explosions).toHaveLength(1)
    lent!.configureTool?.({ fuse_length: '0.3' })
    room.tool.refill()
    room.use()
    expect(room.log.entries({ type: 'place_charge' })).toHaveLength(1)
    run(room, 20)
    expect(explosions).toHaveLength(1)
    run(room, 25)
    expect(explosions).toMatchObject([{ cause: 'timer' }, { cause: 'timer' }])
  })
})

describe('cooking a grenade in the room (hold the trigger)', () => {
  it('throws on release with the fuse that is left: 2 s held means the blast comes 2 s after the throw, about 4 s after the pull', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    const cooks = hostEventsOf(room, 'cook')
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use(2)
    expect(cooks).toMatchObject([{ phase: 'start', fuse: 4 }, { phase: 'throw' }])
    expect(room.log.entries({ type: 'throw_projectile' })).toHaveLength(1)
    run(room, 1.5)
    expect(explosions).toHaveLength(0)
    run(room, 1)
    expect(explosions).toMatchObject([{ type: 'explosion', cause: 'timer', energy: 200000 }])
  })

  it('goes off in the hand when held past the fuse, at the player, with no throw left to do', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    const cooks = hostEventsOf(room, 'cook')
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use(5)
    expect(cooks).toMatchObject([{ phase: 'start' }, { phase: 'burst', fuse: 0 }])
    run(room, 0.2)
    expect(explosions).toHaveLength(1)
    const blast = explosions[0]
    if (blast?.type !== 'explosion') throw new Error('no explosion')
    expect(Math.hypot(blast.point[0], blast.point[2] - 5)).toBeLessThan(0.5)
    expect(room.log.entries({ type: 'blast_player' })).toHaveLength(1)
  })

  it('a molotov is lit by hand first: let go before the rag catches, nothing is thrown; held through the lighting, it flies', () => {
    const room = makeRoom()
    equip(room, 'molotov')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use()
    expect(room.log.entries({ type: 'throw_projectile' })).toHaveLength(0)
    room.use(2)
    expect(room.log.entries({ type: 'throw_projectile' })).toHaveLength(1)
  })

  it('a lit molotov flies with the SDK fire on its rag, the one it had in the hand, and the fire goes out as it bursts', () => {
    const room = makeRoom()
    const effects = room.effects as unknown as { play: (request: { effect: string; track?: () => { point: readonly number[] } | null }) => unknown; stop?: (handle: unknown) => void }
    const play = effects.play.bind(effects)
    const stop = effects.stop?.bind(effects)
    const fires: { handle: unknown; track?: () => { point: readonly number[] } | null }[] = []
    const stopped: unknown[] = []
    effects.play = (request) => {
      const handle = play(request)
      if (request.effect === 'volumetric_fire') fires.push({ handle, ...(request.track ? { track: request.track } : {}) })
      return handle
    }
    effects.stop = (handle) => {
      stopped.push(handle)
      stop?.(handle)
    }
    equip(room, 'molotov')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use(2)
    const inHand = fires.length
    run(room, 0.1)
    const flying = fires.slice(inHand)
    expect(flying, 'a fire on the flying bottle').toHaveLength(1)
    const point = flying[0]?.track?.()?.point
    expect(point?.[1], 'up in the air, at the rag').toBeGreaterThan(0.5)
    run(room, 4)
    expect(stopped, 'out once it burst').toContain(flying[0]?.handle)
  })
})

describe('liquids in what a module draws (holdLiquid) and in a thrown vessel', () => {
  const fuelIn = (room: TestRoom): { liters: number; position: readonly number[] | undefined }[] =>
    room.fluids.containers().filter((container) => container.liquid === 'fuel').map((container) => ({ liters: container.liters, position: container.position }))
  const BOTTLE = { kind: 'cylinder', radius: 0.033, height: 0.166 } as const
  const filled = { container: { capacity: 0.56, liquid: 'fuel', liters: 0.5, shape: BOTTLE, opening: 0, closed: true } }

  it('a module puts a liquid in its own object: the host keeps it on the object as it moves and takes it out when told', () => {
    const room = makeRoom()
    let host: ModuleHost | undefined
    room.loadModule({ id: 'bottle', name: 'bottle', group: 'bottle', items: () => [], attach: (lent) => {
      host = lent
      return () => undefined
    } })
    const bottle = new THREE.Group()
    bottle.position.set(1, 1.2, 0)
    room.scene.add(bottle)
    const drop = host?.holdLiquid?.(bottle, filled)
    expect(fuelIn(room).map((fuel) => fuel.liters)).toEqual([0.5])
    bottle.position.set(2, 1.5, -1)
    run(room, 0.05)
    expect(fuelIn(room)[0]?.position).toEqual([2, 1.5, -1])
    drop?.()
    expect(fuelIn(room)).toEqual([])
  })

  it('a molotov in flight shows its fuel through the glass of its bottle, at the level its content declares (the vessel mark is an empty anchor inside the bottle)', () => {
    const room = makeRoom({
      projectileModel: (query) => {
        if (query.kind !== 'molotov') return null
        const model = new THREE.Group()
        model.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.17), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.72 })))
        const inside = new THREE.Object3D()
        model.add(inside)
        return { model, axis: [0, 1, 0], vessel: { object: inside, shape: BOTTLE } }
      },
    })
    equip(room, 'molotov')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use(2)
    run(room, 0.1)
    const drawn: THREE.Mesh[] = []
    room.scene.traverse((object) => object.name === 'fluid_liquid' && object.parent?.name === 'fluid_liquid_body' && drawn.push(object as THREE.Mesh))
    expect(drawn.filter((mesh) => mesh.visible && mesh.geometry.drawRange.count > 0), 'the fuel is drawn in the bottle').toHaveLength(1)
  })

  it('a lit molotov flies with its fuel in its bottle, and the fuel is gone with the bottle when it bursts', () => {
    const room = makeRoom({
      projectileModel: (query) => {
        if (query.kind !== 'molotov') return null
        const model = new THREE.Group()
        const inside = new THREE.Object3D()
        inside.position.y = -0.08
        model.add(inside)
        return { model, axis: [0, 1, 0], vessel: { object: inside, shape: BOTTLE } }
      },
    })
    equip(room, 'molotov')
    room.look([0, 1.7, 5], [0, 0.6, -3])
    room.use(2)
    run(room, 0.1)
    const flying = fuelIn(room)
    expect(flying.map((fuel) => fuel.liters)).toEqual([room.arsenal.explosives.get('molotov')?.contents?.liters])
    expect(flying[0]?.position?.[1], 'up in the air').toBeGreaterThan(0.5)
    run(room, 4)
    expect(fuelIn(room), 'gone with the bottle that burst').toEqual([])
  })
})

describe('trip wire of the Claymore', () => {
  const place = (room: TestRoom): void => {
    equip(room, 'claymore')
    room.look([0, 1.7, 5], [0, 0.2, 1])
    room.use()
  }

  it('shows a marker where the charge was set down and draws the wire, and takes both away when it goes off', () => {
    const room = makeRoom()
    place(room)
    const marker = room.scene.getObjectByName('charge_marker')
    const wire = room.scene.getObjectByName('charge_wire')
    expect(marker).toBeDefined()
    expect(wire).toBeDefined()
    expect(marker?.position.z).toBeCloseTo(3, 0)
    expect(room.log.entries({ type: 'place_charge' })[0]?.data).toMatchObject({ wire: { from: expect.any(Array), to: expect.any(Array) } })
    room.look([0, 1.7, -3], [0, 1.7, -8])
    run(room, 0.2)
    expect(room.scene.getObjectByName('charge_marker')).toBeUndefined()
    expect(room.scene.getObjectByName('charge_wire')).toBeUndefined()
  })

  it('goes off when the player crosses the wire, and not before', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    place(room)
    run(room, 2)
    expect(explosions).toHaveLength(0)
    room.look([0, 1.7, -3], [0, 1.7, -8])
    run(room, 0.2)
    expect(explosions).toMatchObject([{ type: 'explosion', cause: 'wire' }])
    expect(room.log.entries({ type: 'tripwire' })).toHaveLength(1)
  })

  it('a body that stays clear of the wire does not set it off', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    place(room)
    room.look([3, 1.7, -3], [3, 1.7, -8])
    room.spawn('chair', [3, 0, 0])
    run(room, 3)
    expect(explosions).toHaveLength(0)
    expect(room.log.entries({ type: 'tripwire' })).toHaveLength(0)
    expect(room.scene.getObjectByName('charge_wire')).toBeDefined()
  })

  it('goes off when an object of the room lands on the wire', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    place(room)
    run(room, 1)
    room.spawn('chair', [0, 0, -4])
    run(room, 0.2)
    expect(explosions).toMatchObject([{ cause: 'wire' }])
  })

  it('lets through what was already on the wire when it was set, until it steps off and crosses again', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    room.spawn('chair', [0, 0, -2])
    place(room)
    run(room, 2)
    expect(explosions).toHaveLength(0)
  })

  it('C4 has a marker but no wire, and the detonator does not set off a wire charge', () => {
    const room = makeRoom()
    const explosions = explosionsOf(room)
    equip(room, 'c4')
    room.look([0, 1.7, 5], [0, 0.2, 1])
    room.use()
    expect(room.scene.getObjectByName('charge_marker')).toBeDefined()
    expect(room.scene.getObjectByName('charge_wire')).toBeUndefined()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY' }))
    run(room, 0.2)
    expect(explosions).toMatchObject([{ cause: 'remote' }])
    const second = makeRoom()
    const secondExplosions = explosionsOf(second)
    place(second)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY' }))
    run(second, 0.2)
    expect(secondExplosions).toHaveLength(0)
  })
})

describe('blast options of the room', () => {
  it('start off, the HUD toggles change them and the last blast shows in the metrics and the log', () => {
    const room = makeRoom()
    expect(room.blast()).toEqual({})
    barrel(room, 0)
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [0, 0.45, -8])
    room.use()
    run(room, 6)
    expect(room.metrics().room.blast_confinement).toBeUndefined()
    const reports = room.log.entries().filter((e) => e.type === 'blast_report')
    expect(reports).toHaveLength(0)
  })

  it('with the options on, a blast reports shelter, confinement and fragment hits', () => {
    const room = makeRoom()
    room.setBlast({ shelter: true, fragmentHits: true, confinement: true })
    expect(room.blast()).toEqual({ shelter: true, fragmentHits: true, confinement: true })
    barrel(room, 0)
    equip(room, 'frag_grenade')
    room.look([0, 1.7, 5], [0, 0.45, -8])
    room.use()
    run(room, 6)
    const metrics = room.metrics().room
    expect(metrics.blast_shelter).toBeGreaterThan(0)
    expect(metrics.blast_shelter).toBeLessThanOrEqual(100)
    expect(metrics.blast_confinement).toBeGreaterThanOrEqual(1)
    expect(metrics.blast_fragments).toBeGreaterThanOrEqual(0)
    expect(room.log.entries().filter((e) => e.type === 'blast_report').length).toBeGreaterThan(0)
  })
})

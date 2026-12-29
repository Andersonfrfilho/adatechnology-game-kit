import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { createBodyDepth } from './helpers/body-depth'
import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * The page's own cases of the kick on the floor (`aceite-golpes.mjs`, 'chao', K), as the punches' (`mannequin-ground-punch-swept.test.ts`): a body swept down, the player 0.7 m from its chest on the side it swept it
 * from, looking at its head, its chest and its belly. The kick lands on the region looked at as the key was pressed, and the mark on the screen stays on it until the kick is over.
 */
const AWAY = 0.7
const EYE = 1.6
const ON_SKIN = 0.03
const INSIDE = 0.03
const CLEAR = 0.01
const LOOKS = { head: ['head', 'neck'], chest: ['chest', 'ribsL', 'ribsR'], stomach: ['stomach'] } as const

it.each((['elder_m', 'average_f'] as const).flatMap((id) => (['first', 'third'] as const).map((camera) => [id, camera] as const)))('%s swept down, from 0.7 m in the %s person: the kick lands on the head, the chest and the belly looked at', async (id, camera) => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, host, frames, avatar, bodyOf, standAt, marked } = bench
  const depthIn = createBodyDepth(bench)
  expect(play.cast(id, 'untrained')).toBe(true)
  const { x, z } = bodyOf(id)
  standAt(id, 0.8, [x, 0.3, z])
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    frames(5)
    await play.ready()
  }
  play.setKickRoll(() => 0.99)
  expect(play.kick('sweep')).toBe(true)
  for (let i = 0; i < 600 && play.npcOf(id)!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf(id)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(id)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  room.setCameraMode(camera)

  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** The skin on top of `p`, a point inside the body: what the look meets there first. */
  const top = (p: THREE.Vector3): THREE.Vector3 => {
    room.scene.updateMatrixWorld(true)
    const [hit] = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(room.scene.getObjectByName(`play-${id}`)!, true)
    return hit ? hit.point.clone() : p
  }
  const placesOf = () => {
    const trunk = node('neck').sub(node('lumbar')).normalize()
    return {
      head: top(node('head').addScaledVector(node('head').sub(node('neck')).normalize(), 0.05)),
      chest: top(node('shoulderL').lerp(node('shoulderR'), 0.5).addScaledVector(trunk, -0.1)),
      stomach: top(node('lumbar').addScaledVector(trunk, 0.06)),
    }
  }
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3()
  const place = (): ReturnType<typeof placesOf> => {
    const at = placesOf()
    from.set(px - at.chest.x, 0, pz - at.chest.z).setLength(AWAY).add(at.chest).setY(EYE)
    return at
  }
  /** The view turned to `p`: in the third person, until the line the blows read off the crosshair (`aimLookOf`) passes through it. */
  const lookAt = (p: THREE.Vector3): void => {
    const far = Math.hypot(p.x - from.x, p.z - from.z)
    const front = new THREE.Vector3(p.x - from.x, 0, p.z - from.z).divideScalar(far)
    const pitched = (pitch: number): void => {
      const to = from.clone().addScaledVector(front, Math.cos(pitch))
      room.look([from.x, from.y, from.z], [to.x, from.y + Math.sin(pitch), to.z])
      frames(1)
    }
    let pitch = Math.atan2(p.y - EYE, far)
    pitched(pitch)
    for (let i = 0; i < 12 && camera === 'third'; i++) {
      const [tx, ty, tz] = host.aimTarget!()!
      const ahead = (tx - from.x) * front.x + (tz - from.z) * front.z
      pitch = Math.max(-1.35, pitch + Math.atan2(p.y - EYE, far) - Math.atan2(ty - EYE, ahead))
      pitched(pitch)
    }
  }
  const cm = (m: number): string => (m * 100).toFixed(1)
  const wrong: string[] = []
  for (const look of Object.keys(LOOKS) as (keyof typeof LOOKS)[]) {
    const first = place()
    room.look([from.x, EYE, from.z], [first.chest.x, EYE, first.chest.z])
    frames(400, () => avatar().fight.state === 'off' && play.npcOf(id)!.kick.groundKicked === null)
    play.fightVitals(id)!.reset()
    const at = place()
    lookAt(at[look])
    frames(3)
    const aimed = marked()!
    const { contacts, hits } = play.fight
    const pressed = [...room.playerPosition] as const
    expect(play.kick('front')).toBe(true)
    const { started } = avatar().fight
    const marks = new Set<string | null>()
    // the player put 0.7 m from the chest may already stand in a leg of the body that fell to its feet: that is where it was put, not the kick, which is read from when its leg is out of there
    const stood = depthIn(id).depth
    let deep = 0, inside = '', region: string | null = null, gap = Infinity
    let hit = false
    let clear = false
    for (let i = 0; i < 150 && avatar().fight.started === started && avatar().fight.state === 'strike'; i++) {
      frames(1)
      const now = play.fight.contacts > contacts
      if (avatar().fight.state === 'strike') marks.add(marked())
      const { depth, parts } = depthIn(id)
      clear ||= depth < CLEAR
      if (clear && depth > deep) {
        deep = depth
        inside = `frame ${i}: ${Object.entries(parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([part, d]) => `${part} ${cm(d)}`).join(', ')}`
      }
      if (!now || region) continue
      region = play.fight.kick?.region ?? 'none'
      gap = play.fight.kick?.gap ?? Infinity
      hit = play.fight.hits > hits
    }
    const { last } = play.fight.groundKicks
    const row = `${id}, ${camera}, look ${look}: marked ${aimed}, then ${[...marks].join()}, ${avatar().fight.strike ?? ''} went to ${region} (${last?.kind} ${last?.aimed}), ${hit ? 'hit' : 'missed'}, gap ${cm(gap)}, short ${cm(last?.short ?? 0)}, inside ${cm(deep)} (${inside}; stood ${cm(stood)}), reaction ${last?.region} ${last?.damage.toFixed(0)}, the player ${Math.hypot(room.playerPosition[0] - pressed[0], room.playerPosition[2] - pressed[2]).toFixed(2)} m on`
    console.log(`chao: ${row}`)
    const wanted = LOOKS[look] as readonly string[]
    if (!wanted.includes(aimed)) wrong.push(`mark: ${row}`)
    if (marks.size !== 1 || !marks.has(aimed)) wrong.push(`mark moved: ${row}`)
    if (!hit || !wanted.includes(region ?? '') || last?.aimed !== region) wrong.push(`elsewhere: ${row}`)
    if (Math.abs(gap) > ON_SKIN) wrong.push(`off: ${row}`)
    if (deep > INSIDE) wrong.push(`inside: ${row}`)
  }
  expect(wrong).toEqual([])
}, 600000)

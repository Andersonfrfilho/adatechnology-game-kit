import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { openPunchBench, Vec } from './punch-bench'

/** What the player's limbs do in a blow thrown on the punches' bench (`openPunchBench`), frame by frame, measured on the bodies as drawn. */

type Bench = Awaited<ReturnType<typeof openPunchBench>>
type Kind = 'front' | 'side' | 'round' | 'sweep'

/** The most the skin of the foot may be from the drawn skin at the contact, the leg in the body on its way, and the standing foot off its place (metres: the roundhouse's own clip turns on it by 2.2 cm). */
const ON_SKIN = 0.03
const INSIDE = 0.02
const STANDS: Readonly<Record<Kind, number>> = { front: 0.02, side: 0.02, round: 0.023, sweep: 0.02 }

/** The joints whose way from frame to frame tells a limb that jumps. */
const WATCHED = ['ankleL', 'ankleR', 'kneeL', 'kneeR', 'wristL', 'wristR', 'head'] as const

export const openKickBench = (bench: Bench) => {
  const { room, host, play, frames, avatar, posedOf, bodyOf, standAt, drawnGap, marked } = bench
  const skin = pure.createBodySkin()
  // no body shoves the player back in the middle of a measure
  play.setKickRoll(() => 0.99)
  const out = new Float64Array(3)
  const carried = (at: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }, p: ArrayLike<number>): Vec => [at.x + p[0]! * Math.cos(at.yaw) + p[2]! * Math.sin(at.yaw), at.y + p[1]!, at.z - p[0]! * Math.sin(at.yaw) + p[2]! * Math.cos(at.yaw)]
  const mine = (p: ArrayLike<number>): Vec => {
    const { position, rotation } = avatar().root
    return carried({ x: position.x, y: position.y, z: position.z, yaw: rotation.y }, p)
  }
  const jointAt = (id: string): Vec => {
    const { skeleton, drawn } = avatar()
    return mine(drawn.position.subarray(skeleton.index.get(id)! * 3, skeleton.index.get(id)! * 3 + 3))
  }
  const readBody = (id: string): void => {
    const { x, z, yaw } = bodyOf(id)
    skin.read({ skeleton: play.npcOf(id)!.skeleton, posed: posedOf(id), frame: { x, y: 0, z, yaw } })
  }
  /** How deep the player's leg of `side` is in the body read last (metres, 0 outside): balls along the thigh, the shank and the foot, as thick as the leg is there. */
  const legDepth = (side: 'L' | 'R'): number => {
    const { skeleton } = avatar()
    const { thigh, shank } = skeleton.measures.sections
    const [hip, knee, ankle, toes] = [jointAt(`hip${side}`), jointAt(`knee${side}`), jointAt(`ankle${side}`), jointAt(`toes${side}`)]
    const sole = skeleton.reference[skeleton.index.get(`toes${side}`)! * 3 + 1]!
    let deepest = 0
    for (const [a, b, from, r0, r1] of [
      [hip, knee, 0.5, Math.min(thigh.mid.breadth, thigh.mid.depth) / 2, Math.min(thigh.distal.breadth, thigh.distal.depth) / 2],
      [knee, ankle, 0, Math.min(shank.proximal.breadth, shank.proximal.depth) / 2, Math.min(shank.distal.breadth, shank.distal.depth) / 2],
      [ankle, toes, 0, sole, sole],
    ] as const)
      for (let u = from; u <= 1.0001; u += 0.125) {
        const share = (u - from) / (1 - from)
        const d = skin.distance(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u)
        deepest = Math.max(deepest, r0 + (r1 - r0) * share - d)
      }
    return deepest
  }
  /** How far the skin of the part of the leg that strikes is from the drawn skin of the bodies about, metres: the nearest of the parts the kick strikes with. */
  const drawnContact = (kind: Kind, side: 'L' | 'R'): number =>
    Math.min(
      ...pure.KICK_SURFACES[kind].map((surface) => {
        const ball = pure.kickBallOf(avatar().skeleton, surface, side)
        pure.carriedPointOf(avatar().skeleton, avatar().drawn, ball, out)
        return Math.abs(drawnGap(mine(out)) - ball.radius)
      }),
    )
  /** Kicks body `id` and runs to the end of the kick. */
  const kick = (id: string, kind: Kind, lead = false, each?: (frame: number) => void) => {
    const { contacts } = play.fight
    const { landed } = play.fight.kicks
    if (!play.kick(kind, lead)) throw new Error(`the ${kind} kick is not ready`)
    const side = avatar().fight.footOf(avatar().fight.strike!)!.leg
    const other = side === 'L' ? 'R' : 'L'
    let contact = Infinity
    let region: string | null = null
    let deepest = 0
    let slid = 0
    let slowest = 0
    let jump = 0
    let jumped = ''
    let foot: Vec | null = null
    let slidAt = 0
    let clip = -1
    let track: Vec[][] = []
    const started = avatar().fight.started
    for (let i = 0; i < 150 && avatar().fight.started === started && avatar().fight.state === 'strike'; i++) {
      each?.(i)
      const before = play.fight.contacts
      readBody(id)
      const { timeline } = avatar().fight
      const near = timeline && contact === Infinity && timeline.times.contact - timeline.times.start - timeline.time <= 1 / 60 ? drawnContact(kind, side) : Infinity
      const t = performance.now()
      frames(1)
      slowest = Math.max(slowest, performance.now() - t)
      const place = WATCHED.map((joint) => jointAt(joint))
      track = [...track, place].slice(-3)
      if (track.length === 3) track[2]!.forEach((p, k) => {
        const bend = Math.hypot(...([0, 1, 2] as const).map((c) => p[c] - 2 * track[1]![k]![c] + track[0]![k]![c]))
        if (bend <= jump) return
        jump = bend
        jumped = `${WATCHED[k]!}@${i}`
      })
      if (play.fight.contacts === before && contact === Infinity || play.fight.contacts > before) deepest = Math.max(deepest, legDepth(side))
      // the standing foot, from the stance (the first frames of the clip, after the step, bring the body to its guard) to a little past the contact
      if ((timeline?.time ?? 0) > 7.5 / 60) foot ??= jointAt(`toes${other}`)
      // (its clip waits: the body steps)
      const { time = 0 } = avatar().fight.timeline ?? {}
      if (foot && contact === Infinity && time - clip < 1 / 60 - 1e-6) foot = null
      clip = time
      if (foot && (contact === Infinity || i < 60)) {
        const gone = Math.hypot(jointAt(`toes${other}`)[0] - foot[0], jointAt(`toes${other}`)[2] - foot[2])
        if (gone > slid) slidAt = i
        slid = Math.max(slid, gone)
      }
      if (play.fight.contacts > contacts && contact === Infinity) {
        // the body answers in the very frame of the contact: as it stood just before counts too
        contact = Math.min(near, drawnContact(kind, side))
        region = play.fight.kick?.region ?? null
      }
    }
    return { side, region, contact, deepest, slid, slidAt, jump, jumped, slowest, landed: play.fight.kicks.landed > landed }
  }
  /**
   * Turns the player `at` metres from `id` to `to` in the third person, its view up or down until the line of its aim passes at its height: from the eye to the point the crosshair is on
   * (`ModuleHost.aimTarget`), the line the mark on the screen and every blow go by (`aimLookOf`). The camera's own ray is another line: it starts higher, behind and to the side.
   */
  const crosshairAt = (id: string, at: number, to: Vec): void => {
    let low = -1.3, high = 1
    for (let i = 0; i < 30; i++) {
      const pitch = (low + high) / 2
      const [x, , z] = room.playerPosition
      standAt(id, at, [to[0], 1.6 + Math.tan(pitch) * Math.hypot(to[0] - x!, to[2] - z!), to[2]])
      const eye = (host.camera as THREE.Camera).position
      const target = host.aimTarget!()!
      const { yaw } = host.player()
      const ahead = (p: ArrayLike<number>): number => -(p[0]! - eye.x) * Math.sin(yaw) - (p[2]! - eye.z) * Math.cos(yaw)
      const height = eye.y + ((target[1]! - eye.y) * ahead(to)) / ahead(target)
      if (height > to[1]) high = pitch
      else low = pitch
    }
  }
  /** How deep the player's leg of `side` is in body `id` now. */
  const depthNow = (id: string, side: 'L' | 'R'): number => {
    readBody(id)
    return legDepth(side)
  }
  /** Kicks each region of `id` from `at` metres and lists what is wrong; `exact`: the region under the aim is the one struck (else the nearest the leg gets to), and in the third person the one the mark on the screen shows. */
  const check = (id: string, kind: Kind, at: number, regions: readonly pure.AimRegion[], exact: boolean, view: 'first' | 'third' = 'first', lead = false): string[] => {
    if (!play.cast(id, 'untrained')) throw new Error(`no body ${id}`)
    const cm = (m: number): string => (m * 100).toFixed(1)
    const wrong: string[] = []
    for (const region of regions) {
      frames(900, () => play.npcOf(id)!.kick.down === null)
      bench.rested(id)
      room.setCameraMode(view)
      const aim = (): void => (view === 'third' ? crosshairAt(id, at, bench.placeOf(id, region)) : standAt(id, at, bench.placeOf(id, region)))
      aim()
      frames(20)
      aim()
      frames(1)
      const mark = marked()
      const shot = kick(id, kind, lead)
      room.setCameraMode('first')
      const row = `${kind} ${shot.side} ${id} ${at} m ${view}: ${region} (marked ${mark}) -> ${shot.region}${shot.landed ? '' : ' missed'}, contact ${cm(shot.contact)}, inside ${cm(shot.deepest)}, standing foot ${cm(shot.slid)} cm`
      console.log(row)
      if (!shot.landed || (exact && shot.region !== region) || (exact && view === 'third' && mark !== region) || shot.contact > ON_SKIN || shot.deepest > INSIDE || shot.slid > STANDS[kind]) wrong.push(row)
    }
    return wrong
  }
  return { check, kick, crosshairAt, jointAt, depthNow }
}

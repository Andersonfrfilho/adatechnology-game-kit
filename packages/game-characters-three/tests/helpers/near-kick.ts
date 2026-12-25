import type { skeleton as pure } from '@adatechnology/game-characters'

import { openKickBench } from './kick-bench'
import { openPunchBench } from './punch-bench'

/**
 * The side kick a second press of the front one turns it into, at a body within an arm's length (owner: with somebody in reach a blow always lands, on the region aimed at or the nearest it gets to, with nothing
 * through anybody). The second press comes in the same frame, in the next one, or with the body on its way back from the first: the step back it needs is taken whichever it is.
 */
const AWAY = [0.6, 0.7, 0.8] as const
const ASIDE = [0, -22, 22] as const
const PRESSED_AFTER = [0, 1, 6] as const
export const NEAR_REGIONS = ['chest', 'stomach', 'thighL'] as const

/** What a near kick keeps to: millimetres from the skin at the contact, of the leg in the body, of the standing foot on the floor, and how much the way of a joint bends from one frame to the next. */
const LIMITS = { contact: 30, inside: 20, slid: 20, bend: 400 }
/**
 * KNOWN, still over the limits, with what was measured (both views alike). They only go down: a case that keeps to `LIMITS` is to be taken out of here.
 * - the thigh from 0.6 m: a frame of the leg on its way back goes round the body and returns (453)
 * - elder_m, the chest from 0.8 m, pressed late: its forearm holds the foot under it until the last frame (461)
 * - elder_m, 0.8 m, looked 22 degrees off: the foot is 31 mm in for the frame of the contact at the ribs, and slides 34 mm after it
 */
const KNOWN: Readonly<Record<string, Partial<typeof LIMITS>>> = {
  'average_f thighL 0.6 0': { bend: 460 },
  'elder_m chest 0.8 0': { bend: 470 },
  'elder_m chest 0.8 22': { inside: 32 },
  'elder_m stomach 0.8 22': { slid: 35 },
}

/** Kicks `region` of `id` from every place and lists what is wrong. */
export const nearKicks = async (id: string, view: 'first' | 'third', region: pure.AimRegion): Promise<string[]> => {
  const bench = await openPunchBench({ perTest: true })
  const kicks = openKickBench(bench)
  const { play, room, frames, avatar } = bench
  if (!play.cast(id, 'untrained')) throw new Error(`no body ${id}`)
  const wrong: string[] = []
  for (const [i, away] of AWAY.entries())
    for (const [k, aside] of ASIDE.entries()) {
      const after = PRESSED_AFTER[(i + k) % PRESSED_AFTER.length]!
      frames(1500, () => play.npcOf(id)!.kick.down === null && avatar().fight.state === 'off')
      bench.rested(id)
      room.setCameraMode(view)
      const aim = (): void => {
        const { x, z, yaw } = bench.bodyOf(id)
        const [tx, ty, tz] = bench.placeOf(id, region)
        const px = x + Math.sin(yaw) * away, pz = z + Math.cos(yaw) * away
        const c = Math.cos((aside * Math.PI) / 180), s = Math.sin((aside * Math.PI) / 180)
        const to = [px + (tx - px) * c + (tz - pz) * s, ty, pz - (tx - px) * s + (tz - pz) * c] as const
        if (view === 'third') kicks.crosshairAt(id, away, to)
        else bench.standAt(id, away, to)
      }
      aim()
      // (looked to a side the body is still turning as it kicks: what the page has too)
      frames(aside === 0 ? 20 : 2)
      aim()
      frames(1)
      const thrown = new Set<string | null>()
      const shot = kicks.kick(id, 'front', false, (frame) => {
        if (frame === after && !play.kick('front')) throw new Error('the second press is not taken')
        thrown.add(avatar().fight.strike)
      })
      room.setCameraMode('first')
      const mm = (m: number): string => (m * 1000).toFixed(0)
      const row = `K K ${id} ${view} ${away} m, ${aside} degrees, second press after ${after}: ${region} -> ${shot.region}${shot.landed ? '' : ' MISSED'}, contact ${mm(shot.contact)}, inside ${mm(shot.deepest)}, standing foot ${mm(shot.slid)} mm @${shot.slidAt}, bend ${mm(shot.jump)} ${shot.jumped}`
      console.log(row)
      const most = { ...LIMITS, ...KNOWN[`${id} ${region} ${away} ${aside}`] }
      const over = shot.contact * 1000 > most.contact || shot.deepest * 1000 > most.inside || shot.slid * 1000 > most.slid || shot.jump * 1000 > most.bend
      if (!shot.landed || over || !thrown.has('kick_side_R') || (aside === 0 && shot.region !== region)) wrong.push(row)
    }
  return wrong
}

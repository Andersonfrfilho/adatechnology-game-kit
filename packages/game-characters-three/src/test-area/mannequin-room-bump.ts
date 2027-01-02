import { skeleton as pure } from '@adatechnology/game-characters'
import { IMPACT_DEFAULTS, PEDESTRIAN_DEFAULTS, PLAYER_SEES, createContactLatch, createImpactTracker, createRng, facesWithin } from '@adatechnology/game-crowd'
import type { ImpactNumbers, ImpactTracker, PedestrianNumbers } from '@adatechnology/game-crowd'

/**
 * The player's bump against the bodies about of the play mode (owner, 2026-12-21: "somente na multidão que o esbarrão funciona; na sala normal, quando abre, não"): the room stops the player at
 * the bodies' separation (`blockedBy` of `mannequin-play.ts`), so walking or running into one used to be a wall and nothing else. This reads the contacts with the street's own pieces (game-crowd
 * `contact.ts`: a new touch bumps once, the pair touching until it is `releaseGap` apart, `pairCooldown` s from its last touch; the speed the player arrived with; who sees the other coming) and
 * hands each to the SDK's rule (`pure.bumpOf`) as the flow does (each body's `give` drawn from a seeded stream, the flow's `bump` rules): the same shoulder, jolt, stumble or fall as a walker of
 * the street, both bodies answering. No three.js, no state of the mode: the mode calls `step` each frame with the bodies that can take a bump now and plays the two reactions it gets back.
 */

/**
 * A body about as the bump reads it: its id, where it stands (world x, z; `yaw` its turn, the front (sin yaw, cos yaw)), its mass (kg), whether it minds what is ahead (it braces for a bump it sees
 * coming) and whether it can take a bump now (`bumpable`: false while it is busy with a blow, a stumble, a reaction). A body that cannot is still read: its contact and the time of its last touch
 * are kept, so a bump, the stumble it gave and the same contact once it is over are one touch, not two.
 */
export type RoomBumpBody = { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly mass: number; readonly attentive: boolean; readonly bumpable: boolean }
/** The player as the bump reads it: where it stands and where its body faces (the avatar's turn, not the view's), its mass, and whether it minds what is ahead. */
export type RoomBumpPlayer = { readonly x: number; readonly z: number; readonly yaw: number; readonly mass: number; readonly attentive: boolean }
/** A bump of the frame: the body `id` and the SDK's answer (`a` the player, `b` the body). */
export type RoomBump = { readonly id: string; readonly bump: pure.Bump }

export type RoomBumperOptions = {
  /** The flow's numbers (`touch`, `releaseGap`, `pairCooldown`, `give`): `PEDESTRIAN_DEFAULTS`. */
  readonly numbers?: PedestrianNumbers
  /** The bump rules (`BUMP_RULES`), as the flow's `bump`. */
  readonly bump?: pure.BumpRules
  /** The stream the bodies' `give` is drawn from. */
  readonly seed?: number
  /** How the speeds are read off the places (`IMPACT_DEFAULTS`: a move over half a metre in a frame is a jump of the place, no speed). */
  readonly impact?: ImpactNumbers
}

export type RoomBumper = {
  /**
   * One frame: the player (null: no body walked, or it is in a vehicle or a seat) and the bodies about (one busy comes with `bumpable` false; one left out, down or gone, is forgotten); the
   * bumps of the frame. The speeds are read every frame the player is given, whatever the bodies.
   */
  step(dt: number, player: RoomBumpPlayer | null, bodies: readonly RoomBumpBody[]): RoomBump[]
  /** Forgets the speeds and the contacts (the mode left, the bodies laid again). */
  reset(): void
}

/**
 * The bumps of the player against the bodies about. `separation` is how near the room lets the player's place come to a body's (metres): a touch is that plus the flow's `touch`, plus the
 * player's move of the frame (the room stops a move short of the body, up to a step of it).
 */
export const createRoomBumper = (separation: number, options: RoomBumperOptions = {}): RoomBumper => {
  const numbers = options.numbers ?? PEDESTRIAN_DEFAULTS
  const rules = options.bump ?? pure.BUMP_RULES
  const impact = options.impact ?? IMPACT_DEFAULTS
  const giveRandom = createRng(options.seed ?? 1)
  const giveOf = (): number => numbers.give[0] + giveRandom() * (numbers.give[1] - numbers.give[0])
  const latch = createContactLatch(numbers)
  const player = createImpactTracker(impact)
  const bodySpeeds = new Map<string, ImpactTracker>()
  /** The field of view a body about sees a contact coming in (the flow's `fieldOfView`). */
  const view = (numbers.fieldOfView * Math.PI) / 180
  let time = 0
  return {
    step(dt, me, bodies) {
      time += dt
      const made: RoomBump[] = []
      if (!me) {
        player.reset()
        latch.clear()
        bodySpeeds.clear()
        return made
      }
      player.step(me.x, me.z, dt)
      const given = new Set(bodies.map((body) => body.id))
      latch.keep((key) => given.has(key))
      for (const id of [...bodySpeeds.keys()]) if (!given.has(id)) bodySpeeds.delete(id)
      const speed = Math.hypot(player.velocity[0], player.velocity[1])
      const reach = separation + numbers.touch + Math.min(speed * dt, separation / 2)
      for (const body of bodies) {
        let tracker = bodySpeeds.get(body.id)
        if (!tracker) bodySpeeds.set(body.id, (tracker = createImpactTracker(impact)))
        tracker.step(body.x, body.z, dt)
        // a busy body's touch is read all the same (its last touch is kept), it bumps nothing
        if (latch.touch(body.id, Math.hypot(body.x - me.x, body.z - me.z), reach, time) !== 'fresh' || !body.bumpable) continue
        made.push({
          id: body.id,
          bump: pure.bumpOf(
            { place: [me.x, me.z], velocity: player.impact, yaw: me.yaw, mass: me.mass, give: giveOf(), prepared: me.attentive && facesWithin(me.yaw, [me.x, me.z], [body.x, body.z], PLAYER_SEES) },
            { place: [body.x, body.z], velocity: tracker.velocity, yaw: body.yaw, mass: body.mass, give: giveOf(), prepared: body.attentive && facesWithin(body.yaw, [body.x, body.z], [me.x, me.z], view) },
            rules,
          ),
        })
      }
      return made
    },
    reset() {
      player.reset()
      latch.clear()
      bodySpeeds.clear()
    },
  }
}

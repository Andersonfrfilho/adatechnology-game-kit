/**
 * The drivers of the body's own actions for the pose sampler (`sampleActionTimeline`): moving (`locomotionDriver`), taking a thing up from the floor (`pickUpDrivers`) and
 * using what the hand holds (`handUseDrivers`, over the hand uses of game-items and the item uses of game-fluids, passed in). Each presses what the player presses in the
 * room (its keys, `grab`), never a pose of its own.
 */
import type { ActionDriver, ActionPhase, PoseCamera, PoseHost } from '@adatechnology/game-contracts'

const DT = 1 / 60
/** Where the thing to take up is put: half a metre ahead of the eye, on the floor; and where the eye stands and looks down at it (the hand sweeps' own, `hand-measure.ts`). */
const FLOOR_SPOT: readonly [number, number, number] = [0, 0, -0.5]
const EYE: readonly [number, number, number] = [0, 1.55, 0.5]
const AT_THE_THING: readonly [number, number, number] = [0, 0.1, -0.5]

const steps = (host: PoseHost, seconds: number): void => {
  for (let frame = 0; frame < Math.round(seconds / DT); frame++) host.update(DT)
}
/** A phase that runs its time out: what it waits for shows in the pose, not in a state the host tells. */
const timed = (label: string, seconds: number, start: (host: PoseHost) => void = () => undefined, freeHands?: readonly ('R' | 'L')[]): ActionPhase => ({
  label,
  start,
  done: () => false,
  maxSeconds: seconds,
  ...(freeHands ? { freeHands } : {}),
})
const tap = (host: PoseHost, code: string): void => {
  host.key(code, true)
  host.key(code, false)
}

/** Moving on foot: walking, running, stopping, crouching and standing up, by the player's keys (W, Shift, C). */
export function locomotionDriver(): ActionDriver {
  return {
    id: 'locomotion',
    setup: (host) => steps(host, 0.5),
    phases: [
      timed('walk', 2, (host) => host.key('KeyW', true), ['R', 'L']),
      timed('run', 2, (host) => host.key('ShiftLeft', true), ['R', 'L']),
      timed('stop', 1, (host) => {
        host.key('ShiftLeft', false)
        host.key('KeyW', false)
      }, ['R', 'L']),
      timed('crouch', 1.5, (host) => host.key('KeyC', true), ['R', 'L']),
      timed('stand', 1, (host) => host.key('KeyC', false), ['R', 'L']),
    ],
  }
}

/** Puts the thing `itemId` on the floor ahead, in the first-person view (the room's aim), and lets it come to rest. */
const putOnTheFloor = (host: PoseHost, itemId: string): void => {
  host.setCameraMode('first')
  steps(host, 1 / 3)
  host.look([...EYE], [EYE[0], EYE[1], -5])
  host.spawn(itemId, [...FLOOR_SPOT], 0)
  steps(host, 0.5)
}
/** Looks down at the thing on the floor and takes it; throws when the room cannot take it (the case is wrong, not the pose). */
const takeUp = (host: PoseHost, itemId: string): void => {
  host.look([...EYE], [...AT_THE_THING])
  if (!host.grab()) throw new Error(`the room could not take up ${itemId} from the floor`)
}

/**
 * Taking each thing of `itemIds` up from the floor ahead: the reach and the hold after it. The room aims a grab from the first-person view only, so the grab is aimed there and
 * the view goes back at once to `camera`, the one the case is watched from (the sampler sets it before the phases; the driver cannot read it from the host).
 */
export function pickUpDrivers(itemIds: readonly string[], camera: PoseCamera): ActionDriver[] {
  return itemIds.map((itemId) => ({
    id: `pick_up:${itemId}`,
    setup: (host) => putOnTheFloor(host, itemId),
    phases: [
      timed('take', 2.5, (host) => {
        host.setCameraMode('first')
        takeUp(host, itemId)
        host.setCameraMode(camera)
      }),
      timed('hold', 0.5),
    ],
  }))
}

/** A use of a held thing (game-items `HandUseDef`, game-fluids `ItemUseDef`): what the driver needs of it. */
export type TimedUse = { readonly id: string; readonly duration: number }
/**
 * The thing a use is played on (F, the first use of what is held). Null: no thing offers the use. The second use is Shift+F and C crouches, so a use other
 * than the first is not reachable through `PoseHost.key` yet (it sends no modifier): such a use returns null until the host can press it.
 */
export type UseSubject = { readonly itemId: string; readonly key?: 'KeyF' } | null

/** The time after a use's own keys the hand is watched going back to its hold. */
const AFTER_USE = 0.5

/**
 * One driver per use of `handUses` (`hand_use:<id>`) and of `itemUses` (`item_use:<id>`) that `subjectOf` finds a thing for: the thing taken up from the floor and held, then the
 * use played by its key and watched to its end and the hand's way back.
 */
export function handUseDrivers(handUses: readonly TimedUse[], itemUses: readonly TimedUse[], subjectOf: (use: { readonly kind: 'hand_use' | 'item_use'; readonly id: string }) => UseSubject): ActionDriver[] {
  const drivers: ActionDriver[] = []
  for (const [kind, uses] of [['hand_use', handUses], ['item_use', itemUses]] as const) {
    for (const use of uses) {
      const subject = subjectOf({ kind, id: use.id })
      if (!subject) continue
      drivers.push({
        id: `${kind}:${use.id}`,
        setup: (host) => {
          putOnTheFloor(host, subject.itemId)
          takeUp(host, subject.itemId)
          steps(host, 2.5)
          host.look([...EYE], [EYE[0], EYE[1], -5])
          steps(host, 1 / 6)
        },
        phases: [timed('use', use.duration, (host) => tap(host, subject.key ?? 'KeyF')), timed('after', AFTER_USE)],
      })
    }
  }
  return drivers
}

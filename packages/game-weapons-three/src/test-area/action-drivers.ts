/**
 * The drivers of a weapon's actions for the pose sampler of game-characters-three (`sampleActionTimeline`, spec 025 TA.0): drawing it, holding it aimed, two shots, each stage of
 * its reload, the blows of a blade or a tool, a throw and putting it away, pressed as the player presses them in the room (`setTool`, `use`, `reload`, the keys G and J).
 * The stages of a reload come from the weapon's own clips (`reloadClips`, `feedClip`): one phase per stage marker, a launcher's through the same path.
 */
import type { ActionDriver, ActionPhase, AnimationEventSpec, PoseHost } from '@adatechnology/game-contracts'
import { STAGE_EVENT } from '@adatechnology/game-contracts'
import type { Arsenal, WeaponDef } from '@adatechnology/game-weapons'
import { meleeFamilyOf } from '@adatechnology/game-weapons'

import { buildToolClips } from '../animation/clip-set'
import { buildWeaponModelById } from '../models'
import type * as THREE_NS from 'three'

/** Where the eye stands and looks for every weapon case: the arm and grip sweeps' own (`arm-joints`, `melee-grip`), the sampler then aims it at the case's height. */
const EYE: readonly [number, number, number] = [0, 1.7, 5]
const AHEAD: readonly [number, number, number] = [0, 1.6, -11]
/** The draw and the hold after it: the frames the arm sweeps let the hold settle before they read it. */
const DRAW_SECONDS = 1
const AIM_SECONDS = 0.5
/** A shot and the frames after it (the arm sweeps read 6 frames between two pulls). */
const SHOT_SECONDS = 0.25
const SHOTS = 2
/** The frames of a blow (`melee-grip`: 50 after each pull). */
const BLOW_SECONDS = 50 / 60
/** How long G is held before the throw, and the throw watched until the room lets the thing go (TA.5.0 moves the release to the weapon). */
const CHARGE_SECONDS = 0.5
const THROW_SECONDS = 1.5
/** The hand going back to its hold after the last stage of a reload. */
const AFTER_RELOAD = 0.5
const STOW_SECONDS = 1
const STOW_KEY = 'KeyJ'
const THROW_KEY = 'KeyG'

const timed = (label: string, seconds: number, start: (host: PoseHost) => void = () => undefined): ActionPhase => ({ label, start, done: () => false, maxSeconds: seconds })

/** The marks of a reload clip a stage ends at: its stage markers (`STAGE_EVENT`, the rule's stages), or, for a clip without them, its steps (a magazine dropped, a feed cue), not its sounds. */
function stepsOf(events: readonly AnimationEventSpec[]): { t: number; label: string }[] {
  const stages = events.filter((event) => event.type === STAGE_EVENT)
  const marks = (stages.length > 0 ? stages : events.filter((event) => event.type !== 'sound')).map((event) => ({
    t: event.t,
    label: event.type === STAGE_EVENT ? String((event.data as { readonly stage?: unknown } | undefined)?.stage ?? event.type) : event.type,
  }))
  // marks at one instant end one window; a step that comes back is numbered (the second feed of the magazine's trip)
  const byTime = new Map<number, string[]>()
  for (const mark of [...marks].sort((a, b) => a.t - b.t)) byTime.set(mark.t, [...(byTime.get(mark.t) ?? []), mark.label])
  const seen = new Map<string, number>()
  return [...byTime].map(([t, labels]) => {
    const label = [...new Set(labels)].join(' + ')
    const count = (seen.get(label) ?? 0) + 1
    seen.set(label, count)
    return { t, label: count === 1 ? label : `${label} ${count}` }
  })
}

/**
 * The phases of the reload after `SHOTS` shots, from the weapon's clips: the tactical `reload` (or the only reload clip it has), one phase per step of the clip (the window that ends
 * at the step, labelled with it), the rest of the reload (to the end of the clip or of the rule's reload seconds, the later) and the hand's way back, then one phase per round fed
 * for the weapons that load round by round (`feed`).
 */
function reloadPhases(three: typeof THREE_NS, arsenal: Arsenal, def: WeaponDef): ActionPhase[] {
  const action = def.action
  if (action.kind !== 'firearm' && action.kind !== 'launcher' && action.kind !== 'flame') return []
  const model = buildWeaponModelById(three, def.id, { worn: 'separate' })
  if (!model) return []
  const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: (action.kind === 'firearm' ? arsenal.calibers.get(action.caliber)?.caseType : undefined) ?? 'rifle', reloadFamily: action.family })
  const clip = clips.reload ?? Object.values(clips).find((candidate) => candidate.id.startsWith('reload'))
  if (!clip) return []
  const ruleSeconds = action.kind === 'flame' ? 0 : action.timings?.reload ?? action.reload
  const phases: ActionPhase[] = []
  let from = 0
  for (const { t, label } of stepsOf(clip.events ?? [])) {
    if (t <= from && phases.length > 0) continue
    phases.push(timed(`reload: ${label}`, Math.max(1 / 60, t - from), phases.length === 0 ? (host) => host.reload() : undefined))
    from = t
  }
  phases.push(timed('reload: end', Math.max(1 / 60, Math.max(clip.duration, ruleSeconds) - from) + AFTER_RELOAD, phases.length === 0 ? (host) => host.reload() : undefined))
  const feed = clips.feed
  if (feed) for (let round = 1; round <= SHOTS; round++) phases.push(timed(`feed ${round}`, feed.duration))
  return phases
}

/** What `weaponDrivers` builds the clips with: three.js (the model's parts) and the arsenal `def` comes from (its calibers). */
export type WeaponDriverOptions = { readonly THREE: typeof THREE_NS; readonly arsenal: Arsenal }

/**
 * The actions of the weapon `def`, each a driver (`weapon:<id>:<action>`): `fire` for a firearm, a launcher or a flamer (draw, aim, two shots, the reload's stages, stow), `blow` for a
 * blade or a tool (draw, aim, every blow of its family, stow) and `throw` for a blade, a tool or a throwable (draw, aim, charge and throw).
 */
export function weaponDrivers(def: WeaponDef, options: WeaponDriverOptions): ActionDriver[] {
  const setup = (host: PoseHost): void => host.look([...EYE], [...AHEAD])
  const draw = timed('draw', DRAW_SECONDS, (host) => host.setTool(def.id))
  // the room has no aiming down the sights on a key (the right button is the mouse's): the aim is the case's look, held steady
  const aim = timed('aim', AIM_SECONDS)
  const stow = timed('stow', STOW_SECONDS, (host) => {
    host.key(STOW_KEY, true)
    host.key(STOW_KEY, false)
  })
  const kind = def.action.kind
  const drivers: ActionDriver[] = []
  if (kind === 'firearm' || kind === 'launcher' || kind === 'flame') {
    const shots = Array.from({ length: SHOTS }, (_, shot) => timed(`shot ${shot + 1}`, SHOT_SECONDS, (host) => void host.use()))
    drivers.push({ id: `weapon:${def.id}:fire`, setup, phases: [draw, aim, ...shots, ...reloadPhases(options.THREE, options.arsenal, def), stow] })
  }
  if (kind === 'melee' || kind === 'tool') {
    const count = Math.max(2, meleeFamilyOf(def.id)?.blows.length ?? 1)
    const blows = Array.from({ length: count }, (_, blow) => timed(`blow ${blow + 1}`, BLOW_SECONDS, (host) => void host.use()))
    drivers.push({ id: `weapon:${def.id}:blow`, setup, phases: [draw, aim, ...blows, stow] })
  }
  if (kind === 'melee' || kind === 'tool' || kind === 'throwable') {
    drivers.push({
      id: `weapon:${def.id}:throw`,
      setup,
      phases: [draw, aim, timed('charge', CHARGE_SECONDS, (host) => host.key(THROW_KEY, true)), timed('throw', THROW_SECONDS, (host) => host.key(THROW_KEY, false))],
    })
  }
  return drivers
}

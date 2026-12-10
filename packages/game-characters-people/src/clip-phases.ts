import type { PoseClip } from '@adatechnology/game-characters'

import attackClipsData from './data/attack-clips.json'

/** The seconds, from the start of an attack clip, at which its blow starts (`phase strike`), lands (`impact`) and gives way (`phase recover`). */
export type ClipPhases = { readonly strike: number; readonly impact: number; readonly recover: number }

const PHASE_LABEL = 'attack_clip.phase.'

/** The blow phases a clip's own events mark, or null when it marks no strike, impact or recover (a guard, a loop). */
export const phasesOfClip = (clip: Pick<PoseClip, 'events'>): ClipPhases | null => {
  let strike: number | undefined
  let impact: number | undefined
  let recover: number | undefined
  for (const event of clip.events ?? []) {
    if (event.type === 'impact') impact ??= event.t
    if (event.type !== 'phase') continue
    const label = event.data?.['label']
    if (label === `${PHASE_LABEL}strike`) strike ??= event.t
    else if (label === `${PHASE_LABEL}recover`) recover ??= event.t
  }
  return strike === undefined || impact === undefined || recover === undefined ? null : { strike, impact, recover }
}

const PHASES: ReadonlyMap<string, ClipPhases | null> = new Map(
  (attackClipsData.clips as unknown as readonly PoseClip[]).map((clip) => [clip.id, phasesOfClip(clip)] as const),
)

/** The blow phases of an attack clip of `ATTACK_CLIPS` by id, read once from its events; null for an unknown clip or one without them. */
export const clipPhases = (clipId: string): ClipPhases | null => PHASES.get(clipId) ?? null

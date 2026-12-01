import type { ToolHand } from '@adatechnology/game-contracts'
import type { RayHit } from '@adatechnology/game-destruction'

/** What a shot's log line reads from the room: the tool's name, the strings, how a number is written, where a hit was, the item of an object, and the log itself. */
export interface ShotLogContext {
  readonly name: (toolId: string) => string
  readonly t: (key: string, values: Record<string, string | number>) => string
  readonly num: (value: number, digits: number) => string
  readonly hitWhere: (hit: RayHit) => string
  readonly itemOf: (objectId: string) => string | undefined
  readonly action: (type: string, text: string, extra: { objectId?: string | undefined; itemId?: string | undefined; part?: string | undefined; data: Record<string, unknown> }) => void
}

/** One pull of the trigger, or one arrow that struck: the rounds, how many struck, the most energy and the first thing struck. */
export interface ShotRecord {
  readonly id: string
  readonly hand: ToolHand
  readonly shots: number
  readonly hits: number
  readonly energy: number
  readonly first: RayHit | null
  /** Bullet diameter, millimetres. */
  readonly caliber: number
}

/** The log line of what a pull of the trigger (or an arrow that struck) did. */
export const createShotLog = (context: ShotLogContext): ((shot: ShotRecord) => void) => (shot) => {
  const { t, num } = context
  const { id, hand, shots, hits, energy } = shot
  const weapon = context.name(id)
  const first = shot.first
  const values = { weapon, energy: num(energy, 0), where: first ? context.hitWhere(first) : '', dist: first ? num(first.distance, 1) : '' }
  const text = shots === 1 ? t(first ? 'act.shoot.hit' : 'act.shoot.miss', values) : t('act.shoot.pellets', { ...values, n: shots, hits })
  context.action('shoot', text, {
    objectId: first?.object,
    itemId: first ? context.itemOf(first.object) : undefined,
    part: first?.part,
    data: { weapon: id, shots, hits, energyJ: Math.round(energy), caliberMm: shot.caliber, distanceM: first ? Math.round(first.distance * 100) / 100 : null, ...(hand === 'L' ? { hand } : {}) },
  })
}

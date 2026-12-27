/**
 * The contract of one blow of a melee family (specs/golpe-na-mira-design.md §2.8, §19 "padrão da família"): what the body plays, what part of the weapon meets the target, the
 * shape of the stroke and how far the body commits to it. Every number is a share of a range the body or the clip owns (an angle the authored motion turns through, a share of
 * the arm's or the body's own range), never metres and never a per-weapon value: the weapon's own measures (grip, strike point, handle) come from its model. The phases of the
 * blow are the clip's events (`clipPhases` of game-characters-people), never written here.
 */

/**
 * The part of a weapon a blow meets the target with: the edge of a blade, the head of a tool or club (the middle of its far quarter), the far point for a thrust, the haft
 * just above the hands (a blow too near for the head) or the pommel, the end below the hands (a knife's butt, a tonfa's short end).
 */
export type StrikePart = 'edge' | 'head' | 'point' | 'haft' | 'pommel'

/** The way the striking part travels: round an arc about the pivot, or straight along the aim. */
export type StrokePath = 'arc' | 'thrust'

/** What the stroke swings about: the working arm's shoulder joint, or the middle of both (the trunk, for a tool in both hands). */
export type StrokePivot = 'shoulder' | 'shoulders'

/** The shape of the stroke, measured once from the authored motion of the family (`tests/attack-strokes-measured.test.ts` of game-weapons-three holds the data to it). */
export interface StrokeShape {
  readonly path: StrokePath
  readonly pivot: StrokePivot
  /** Which way the weapon sweeps across what it meets, in the striker's view: shares of its right and of the world's up. A thrust has none: it runs along the aim. */
  readonly sweep?: { readonly right: number; readonly up: number }
  /** An arc: radians about the swing axis at the strike's start. A thrust: the share of the arm's extension range drawn back. */
  readonly windUpTurn: number
  /** The same unit after the impact: how far the follow-through carries. */
  readonly followTurn: number
  /** Radians the tool trails the arm at the strike's start, given back by the impact (0 for a thrust). */
  readonly wristLag: number
  /** The share of the elbow's range unfolded through the strike (0: the arm straight through it). */
  readonly extension: number
}

/** How far the body commits: shares of the body's own ranges (`BODY_COMMIT`, `ARM_REACH` of game-characters-three) the clip leaves out. */
export interface BodyCommit {
  readonly hipTurn: number
  readonly chestTurn: number
  /**
   * The share of that turn the blow takes over its clip's own: all of it for a thrust, whose shoulder it brings ahead; some for one arm's arc, which needs the target before it to swing
   * across; none for two hands on a haft, whose pivot is between the shoulders and gets no nearer by turning (the target only goes to the side and behind them).
   */
  readonly turnShare: number
  readonly lean: number
  /** The share of the turn carried on past the impact. */
  readonly followTurn: number
  /** Whether the hips step toward a target the arm and the turn do not reach. */
  readonly step: 'when-short' | 'never'
}

/** One blow of a family. */
export interface MeleeAttack {
  /** The blow's name (the weapon's motion in hand: `slash`, `stab`, `chop`, `bat_swing`, `swing`, `jab`, `flip_swing`). */
  readonly id: string
  readonly button: 'primary' | 'secondary'
  /** The body's clip (`ATTACK_CLIPS` id): its events are the blow's phases. */
  readonly clip: string
  readonly seconds: number
  readonly with: StrikePart
  readonly damage: 'slash' | 'blunt' | 'pierce'
  readonly stroke: StrokeShape
  readonly commit: BodyCommit
  /** What the stroke does on a surface: stops on it, bounces back along the arc, or bites in (stops, for now: the clash physics is out of this contract). */
  readonly afterContact: 'stop' | 'rebound' | 'bite'
  /** What meets a target too near for `with`: the blow is never refused, it shortens onto the haft or the pommel. */
  readonly closeWith?: 'haft' | 'pommel'
}

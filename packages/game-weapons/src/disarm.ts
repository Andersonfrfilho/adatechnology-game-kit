/**
 * A gun taken from the hands that hold it: seized and wrested out of them, or knocked out of them by a blow. The rule only; who comes, how he moves and where the gun lands belong to the
 * bodies. All the numbers are chosen for play, none is measured.
 */
export type DisarmKind = 'seize' | 'knock'
export type DisarmOutcome = 'taken' | 'dropped' | 'kept'

export const DISARM = {
  /** The hold on a seized gun: 1 as it is seized, it is lost at 0 and the other lets go at `free`. What the pull takes off it a second with two hands on the grip and with one, and what a tug gives back. */
  pull: { two: 0.55, one: 0.9 },
  tug: 0.16,
  free: 1.5,
  /** Down on a knee or on the elbows the body is braced: this share of the pull. */
  braced: 0.75,
  /** He gives a seizing up after this long, seconds. */
  tires: 4,
  /** The chance that a blow on the hand or the forearm knocks the gun out of it. */
  knock: { two: 0.4, one: 0.8 },
} as const

export type DisarmGrip = { readonly hands: 1 | 2; readonly braced?: boolean; /** Share of the grip a hurt hand has left, 0 to 1. Default 1. */ readonly strength?: number }
export type Seizing = {
  /** What is left of the hold, 1 as it was seized; 0: it is lost. */
  readonly hold: number
  readonly outcome: 'taken' | 'kept' | null
  /** The hands pull it back once. */
  tug(): void
  /** The one who seized it pulls harder, once: takes off the hold what a tug gives back. */
  pull(): void
  /** He is hurt (a round, a blow): he lets go. */
  hurt(): void
  update(dt: number, grip: DisarmGrip): void
}

export const createSeizing = (): Seizing => {
  let hold = 1, since = 0
  let outcome: 'taken' | 'kept' | null = null
  return {
    get hold() {
      return hold
    },
    get outcome() {
      return outcome
    },
    tug() {
      if (outcome) return
      hold += DISARM.tug
      if (hold >= DISARM.free) outcome = 'kept'
    },
    pull() {
      if (!outcome) hold = Math.max(0, hold - DISARM.tug)
    },
    hurt() {
      outcome ??= 'kept'
    },
    update(dt, { hands, braced = false, strength = 1 }) {
      if (outcome) return
      since += dt
      hold = Math.max(0, hold - dt * (hands === 2 ? DISARM.pull.two : DISARM.pull.one) * (braced ? DISARM.braced : 1) * (2 - strength))
      if (hold === 0) outcome = 'taken'
      else if (since >= DISARM.tires) outcome = 'kept'
    },
  }
}

/** Whether a blow on the hand or the forearm knocks the gun out of it: the weaker the grip, the likelier. `chance`: a number of the host's own generator, 0..1. */
export const knockOutcome = ({ hands, strength = 1 }: DisarmGrip, chance: number): 'dropped' | 'kept' => (chance < 1 - (1 - (hands === 2 ? DISARM.knock.two : DISARM.knock.one)) * strength ? 'dropped' : 'kept')

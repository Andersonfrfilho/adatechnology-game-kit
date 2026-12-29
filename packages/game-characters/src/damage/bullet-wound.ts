/**
 * What a bullet does to flesh, from the round alone: how far it goes, whether it comes out, what it leaves of its energy and how large the two holes are. The bullet is slowed by the
 * tissue it pushes aside (a drag that grows with the square of its speed) and by the strength of the tissue, which stops it in the end (`TISSUE`): with those two numbers a 9 mm full
 * jacket goes about 65 cm through ordnance gelatin and a hollow point about 28 cm, a .45 ACP about 60 cm and a .50 AE about a metre, near what the published gelatin tests give.
 */
export type BulletRound = {
  /** Bullet diameter, metres. */
  readonly calibre: number
  /** Energy when it reaches the skin, joules. */
  readonly energy: number
  /** Bullet mass, grams; left out, a pistol bullet of that diameter. */
  readonly grams?: number
  /** The kind of round (`fmj`, `hp`, `ap`...): a hollow point opens. */
  readonly ammo?: string
}

export type BulletWound = {
  /**
   * Radius of the hole where it went in, metres: the bullet's own, whatever its energy. Elastic skin closes behind the bullet, so the real defect is usually smaller than it
   * (https://webpath.med.utah.edu/TUTORIAL/GUNS/GUNINJ.html; 9 mm in pig belly skin measured 5.6 mm, https://pmc.ncbi.nlm.nih.gov/articles/PMC9576652); it is drawn at the
   * upper bound, the calibre, so it can still be seen from a few metres.
   */
  readonly entry: number
  /** Radius of the hole where it came out, metres; null when the bullet stayed in the body. */
  readonly exit: number | null
  /** Energy left in the body, joules. */
  readonly given: number
  /** How far it would go through flesh, metres. */
  readonly depth: number
}

const TISSUE = { density: 1040, drag: 0.5, strengthSpeed: 90 } as const
/** Times its own diameter a round opens to in flesh. */
const OPENS: Readonly<Record<string, number>> = { hp: 1.6, rimfire: 1.15, slug: 1.4, buck: 1.1 }
/** Sectional density of a pistol bullet, grams per square millimetre of its section: what a round of unknown mass is given. */
const PISTOL_GRAMS = 0.12
/** A bullet comes out tumbled or opened, pushing flesh ahead of it: this much wider than it is, and more with the energy it still has (times per joule), up to a limit. */
const EXIT_TEAR = { least: 1.4, perJoule: 1 / 700, most: 4.5 } as const

type Flight = { readonly kilograms: number; readonly opened: number; /** The length over which the drag takes the speed down by e, metres. */ readonly length: number; readonly speed2: number }
const flightOf = (round: BulletRound): Flight => {
  const radius = round.calibre / 2
  const kilograms = (round.grams ?? PISTOL_GRAMS * Math.PI * (radius * 1000) ** 2) / 1000
  const opened = OPENS[round.ammo ?? ''] ?? 1
  const section = Math.PI * (radius * opened) ** 2
  return { kilograms, opened, length: kilograms / (TISSUE.density * section * TISSUE.drag), speed2: (2 * round.energy) / kilograms }
}
const STOPS = TISSUE.strengthSpeed ** 2

/** What a round still has after `path` metres of flesh, joules. */
export const energyAfterFlesh = (round: BulletRound, path: number): number => {
  const { kilograms, length, speed2 } = flightOf(round)
  return Math.max(0, 0.5 * kilograms * ((speed2 + STOPS) * Math.exp(-path / length) - STOPS))
}

export const bulletWoundOf = (round: BulletRound, path: number | null): BulletWound => {
  const radius = round.calibre / 2
  const { opened, length, speed2 } = flightOf(round)
  const depth = length * Math.log((speed2 + STOPS) / STOPS)
  const through = path !== null && depth > path
  const left = through ? energyAfterFlesh(round, path) : 0
  return { entry: radius, exit: through ? radius * opened * Math.min(EXIT_TEAR.most, EXIT_TEAR.least + EXIT_TEAR.perJoule * left) : null, given: round.energy - left, depth }
}

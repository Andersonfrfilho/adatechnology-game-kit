/**
 * The blood of every game of the kit, in one place: the drops in the air, the pool, the stain, what runs down the skin, a wound's edge and the bite's. Nothing else writes a colour of blood or how much of
 * it a wound gives (`tests/blood-standard.test.ts` of each package that draws it). Design values, no source: a dark wine red that is still read as blood under the sun.
 */

/** How long the body it comes out of has been dead: of the living and one just dead, some days, weeks, dried out. */
export const BLOOD_AGES = ['fresh', 'recent', 'old', 'decrepit'] as const
export type BloodAgeId = (typeof BLOOD_AGES)[number]
/** `thin`: a film of it, light through it; `thick`: a pool or a drop's heart; `dry`: what is left; `dryThin`: the same at the rim. */
export type BloodColors = { readonly thin: number; readonly thick: number; readonly dry: number; readonly dryThin: number }

export const BLOOD: Readonly<Record<BloodAgeId, BloodColors>> = {
  fresh: { thin: 0x7a0a0e, thick: 0x2a0204, dry: 0x3b1d14, dryThin: 0x6a3626 },
  recent: { thin: 0x5a0c10, thick: 0x240506, dry: 0x2e1810, dryThin: 0x553021 },
  old: { thin: 0x3a1c12, thick: 0x1d0d08, dry: 0x2a160e, dryThin: 0x4a2a1c },
  decrepit: { thin: 0x1a1612, thick: 0x100d0b, dry: 0x1a1612, dryThin: 0x2e2822 },
}

/** How it shines: wet, but thick and dark, never a mirror of the sky. */
export const BLOOD_GLOSS = 0.4

/** What opens a body. `artery`: a throat or a thigh torn open. `severed`: what is lost at once as a part comes off; `stump`: how what is left of it bleeds on; `piece`: the part on the floor. */
export const BLOOD_WOUNDS = ['round', 'cut', 'blunt', 'bite', 'artery', 'severed', 'stump', 'piece'] as const
export type BloodWoundId = (typeof BLOOD_WOUNDS)[number]
export type BloodWound = {
  /** The spray in the air, times the effect's own amount: thrown back at what hit, and on along its way. */
  readonly back: number
  readonly along: number
  /** Litres at once, and then as it goes on bleeding: litres a second (falling to none) over that many seconds, a drop every so many. */
  readonly spilt: number
  readonly rate: number
  readonly seconds: number
  readonly every: number
  /** Thrown out in beats, one every `beat` seconds, weaker each time, for the first `seconds`; then it only runs. Left out: it only runs. */
  readonly spurts?: { readonly beat: number; readonly seconds: number }
}
export const BLOOD_OF: Readonly<Record<BloodWoundId, BloodWound>> = {
  round: { back: 2, along: 1, spilt: 0.02, rate: 0.012, seconds: 6, every: 0.35 },
  cut: { back: 2.4, along: 1, spilt: 0.03, rate: 0.012, seconds: 6, every: 0.35 },
  blunt: { back: 1, along: 0, spilt: 0, rate: 0, seconds: 0, every: 1 },
  bite: { back: 1.6, along: 0.5, spilt: 0.02, rate: 0.016, seconds: 7, every: 0.3 },
  artery: { back: 2.6, along: 1.2, spilt: 0.05, rate: 0.05, seconds: 6, every: 0.12 },
  severed: { back: 2.4, along: 1.4, spilt: 0.08, rate: 0.05, seconds: 7, every: 0.3 },
  stump: { back: 0, along: 0.7, spilt: 0, rate: 0.045, seconds: 22, every: 0.2, spurts: { beat: 0.75, seconds: 7 } },
  piece: { back: 0, along: 0, spilt: 0, rate: 0.02, seconds: 6, every: 0.3 },
}

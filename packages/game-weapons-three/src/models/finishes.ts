import type { ModelKit } from './kit'

/** The materials a handgun's metal and frame are coated with, by their name in the kit. */
export type CoatMaterial = keyof ModelKit['M'] & ('metal' | 'pistolSteel' | 'blackAlloy' | 'pistolPolymer' | 'poly' | 'inox' | 'inoxMatte' | 'nickel' | 'chrome' | 'gold' | 'olive' | 'tan' | 'greyPolymer')
/** What a finish changes: the slide (of a revolver, all its metal) and the frame. An absent part keeps the look the catalogue draws. */
export type Coat = { readonly slide?: CoatMaterial; readonly frame?: CoatMaterial }

export type WeaponFinish = 'black' | 'blued' | 'stainless' | 'two_tone' | 'nickel' | 'chrome' | 'gold' | 'tan' | 'olive' | 'grey'

/** The catalogue's own look: the finish listed first of every gun. */
const AS_DRAWN: Coat = {}
const BLACK: Coat = { slide: 'metal', frame: 'poly' }
const STAINLESS: Coat = { slide: 'inox', frame: 'inoxMatte' }

type Finishes = Readonly<Partial<Record<WeaponFinish, Coat>>>

/**
 * The finishes each handgun left its factory in, the drawn one first. Sources: Magnum Research's finish list (Desert Eagle), FN's 2021 all-tan model (Five-seveN), the HK
 * limited run in green, tan and grey (USP), the Walther P99 colorations (black, titanium slide, olive, tan), American Rifleman (Python) and Gun Digest (Model 29).
 * Not confirmed by a maker's list: the grey Glock frame, which half of the two-tone CZ 75 is the bright one, and the stainless P226 and M1911.
 */
const FINISHES: Readonly<Record<string, Finishes>> = {
  glock_17: { black: AS_DRAWN, tan: { frame: 'tan' }, olive: { frame: 'olive' }, grey: { frame: 'greyPolymer' } },
  glock_18: { black: AS_DRAWN },
  glock_19: { black: AS_DRAWN, tan: { frame: 'tan' }, olive: { frame: 'olive' }, grey: { frame: 'greyPolymer' } },
  beretta_92fs: { blued: AS_DRAWN, stainless: STAINLESS },
  sig_sauer_p226: { blued: AS_DRAWN, two_tone: { slide: 'inox', frame: 'blackAlloy' }, stainless: STAINLESS },
  cz_75: { blued: AS_DRAWN, two_tone: { slide: 'metal', frame: 'nickel' }, stainless: STAINLESS },
  colt_m1911: { blued: AS_DRAWN, stainless: STAINLESS, nickel: { slide: 'nickel', frame: 'nickel' } },
  makarov_pm: { blued: AS_DRAWN },
  fn_five_seven: { black: AS_DRAWN, tan: { slide: 'tan', frame: 'tan' } },
  desert_eagle_mark_xix: { chrome: AS_DRAWN, black: { slide: 'metal', frame: 'metal' }, stainless: { slide: 'inoxMatte', frame: 'inoxMatte' }, gold: { slide: 'gold', frame: 'gold' } },
  sig_sauer_p320: { tan: AS_DRAWN, black: BLACK },
  hk_usp: { black: AS_DRAWN, two_tone: { slide: 'inox' }, tan: { frame: 'tan' }, olive: { frame: 'olive' }, grey: { frame: 'greyPolymer' } },
  walther_p99: { olive: AS_DRAWN, black: BLACK, two_tone: { slide: 'inox', frame: 'poly' }, tan: { frame: 'tan' } },
  sw_686: { stainless: AS_DRAWN },
  sw_model_29: { blued: AS_DRAWN, nickel: { slide: 'nickel' } },
  colt_python: { blued: AS_DRAWN, nickel: { slide: 'nickel' }, stainless: { slide: 'inox' } },
}

/** The finishes a gun can be drawn in, its default first; none for the guns with a single look. */
export const finishesOf = (id: string): readonly WeaponFinish[] => Object.keys(FINISHES[id] ?? {}) as WeaponFinish[]
/** What a finish paints on a gun; undefined when the gun was never made in it. */
export const coatOf = (id: string, finish: WeaponFinish): Coat | undefined => FINISHES[id]?.[finish]

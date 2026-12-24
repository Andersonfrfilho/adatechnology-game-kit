import type { WeaponId } from './types'

/**
 * What a handgun is made of where the hands work it. The drawing, the body and the room read it from here: a gun with an exposed hammer is drawn with one and moves it, a gun without a
 * safety lever offers no action for it.
 */
export interface HandgunContract {
  /** `exposed`: seen and thumbed behind the slide; `concealed`: inside it; `none`: a striker. */
  readonly hammer: 'exposed' | 'concealed' | 'none'
  /** `single`: the trigger only lets the hammer go; `double_single`: it also cocks it when it is down; `striker`: a striker's own pull. */
  readonly trigger: 'single' | 'double_single' | 'striker'
  /** How the hammer stands with a round in the chamber and the gun ready: back, or down (the first pull raises it). */
  readonly ready: 'cocked' | 'down'
  /** Where the lever of the manual safety is, or null for a gun without one. */
  readonly safety: 'slide' | 'frame' | 'guard' | null
  /** The way that lever goes to put the gun on safe; null without one. */
  readonly safe: 'up' | 'down' | null
  /** The safety goes on only over a hammer that is back; absent: either way. */
  readonly safesOnlyCocked?: true
  /** On safe the slide does not move. */
  readonly locksSlide?: true
  /** The safety's lever is on both sides of the gun; otherwise on its left. */
  readonly ambidextrous: boolean
  /** What lowers the hammer (or the striker) without a shot: the safety's own lever, one of its own, a button; null when nothing does. */
  readonly decocker: 'safety' | 'lever' | 'button' | null
  /** Where the lever that chooses between one shot and a burst is, or null. */
  readonly selector: 'slide' | null
  /** `compact`: short and light enough (19 cm and 750 g at most) for a holster on the ankle too; `full`: the waist, the thigh or the vest. */
  readonly size: 'full' | 'compact'
  /** What the hands close on: how it sounds when it is worked follows from it. */
  readonly frame: 'steel' | 'alloy' | 'polymer'
  /** Where this was read; absent: from memory, still to be checked against the maker's manual. */
  readonly source?: string
}

const STRIKER = { size: 'full', frame: 'polymer', hammer: 'none', trigger: 'striker', ready: 'down', safety: null, safe: null, ambidextrous: false, decocker: null, selector: null } as const satisfies HandgunContract
const DOUBLE_SINGLE = { size: 'full', frame: 'steel', hammer: 'exposed', trigger: 'double_single', ready: 'down', safety: null, safe: null, ambidextrous: false, decocker: null, selector: null } as const satisfies HandgunContract

/** Every handgun of the arsenal, by id. One without an entry fails the contract's test. */
export const HANDGUNS: Readonly<Record<WeaponId, HandgunContract>> = {
  glock_17: { ...STRIKER, source: 'https://eu.glock.com/en/products/pistols/g17' },
  // semi-automatic with the lever up (one dot), automatic with it down (two)
  glock_18: { ...STRIKER, selector: 'slide', source: 'https://eu.glock.com/en/technology/full-auto' },
  glock_19: { ...STRIKER, size: 'compact', source: 'https://eu.glock.com/en/products/pistols/g19' },
  taurus_g2c: { ...STRIKER, size: 'compact', safety: 'frame', safe: 'up', source: 'https://manualsnet.com/taurus/g2c' },
  taurus_ts9: { ...STRIKER, safety: 'guard', safe: 'up', source: 'https://www.cbc.com.br/taurus-lanca-arma-desenvolvida-para-uso-policial-e-militar' },
  sig_sauer_p320: { ...STRIKER, source: 'https://www.sigsauer.com/p320-full-size.html' },
  walther_p99: { ...STRIKER, size: 'compact', decocker: 'button', source: 'https://www.ammoland.com/2023/09/walther-p99-as-pistol-review/' },
  beretta_92fs: { ...DOUBLE_SINGLE, safety: 'slide', safe: 'down', ambidextrous: true, decocker: 'safety', frame: 'alloy', source: 'https://www.manualowl.com/m/Beretta/92FS-INOX/Manual/347810?page=2' },
  sig_sauer_p226: { ...DOUBLE_SINGLE, decocker: 'lever', frame: 'alloy', source: 'https://www.sigsauer.com/media/sigsauer/resources/SIG_ClassicMiniManual_8501154Rev03_LR.pdf' },
  cz_75: { ...DOUBLE_SINGLE, safety: 'frame', safe: 'up', safesOnlyCocked: true, source: 'https://www.thefirearmblog.com/blog/2015/09/22/review-worlds-copied-pistol-cz-75b/' },
  taurus_pt100: { ...DOUBLE_SINGLE, safety: 'frame', safe: 'up', ambidextrous: true, decocker: 'safety', frame: 'alloy', source: 'https://www.shootingillustrated.com/content/taurus-pt-92/' },
  taurus_th380: { ...DOUBLE_SINGLE, size: 'compact', safety: 'frame', safe: 'up', decocker: 'safety', source: 'https://taurususa.com/company/news/taurus-introduces-the-new-th-semi-auto-pistol-series', frame: 'polymer' },
  makarov_pm: { ...DOUBLE_SINGLE, size: 'compact', safety: 'slide', safe: 'up', decocker: 'safety', source: 'https://gunrf.ru/rg_pistol_PM_eng.html' },
  hk_usp: { ...DOUBLE_SINGLE, safety: 'frame', safe: 'up', decocker: 'safety', source: 'https://hk-usa.com/wp-content/uploads/USP-Operators-Manual.pdf', frame: 'polymer' },
  colt_m1911: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'frame', safe: 'up', safesOnlyCocked: true, locksSlide: true, source: 'https://ibiblio.org/hyperwar/USA/ref/FM/PDFs/FM23-35.pdf' },
  desert_eagle_mark_xix: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'slide', safe: 'down', ambidextrous: true, source: 'https://joturvmcygdmpnhfsslu.supabase.co/storage/v1/object/public/gun-manuals/magnum-research/desert-eagle-2019.pdf' },
  fn_five_seven: { size: 'full', frame: 'polymer', hammer: 'concealed', trigger: 'single', ready: 'cocked', safety: 'guard', safe: 'up', ambidextrous: true, decocker: null, selector: null, source: 'https://fnamerica.wpenginepowered.com/wp-content/uploads/2020/06/2005_Five-seveN_OM_05.20201_V2.pdf' },
  // the arsenal's generic guns, drawn after the 92, the 1911, the CZ 75 and a service revolver
  pistol_9mm: { ...DOUBLE_SINGLE, safety: 'slide', safe: 'down', ambidextrous: true, decocker: 'safety', frame: 'polymer' },
  pistol_45: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'frame', safe: 'up', safesOnlyCocked: true, locksSlide: true },
  pistol_22: { ...DOUBLE_SINGLE, safety: 'frame', safe: 'up', safesOnlyCocked: true },
  revolver_357: DOUBLE_SINGLE,
  revolver_38: DOUBLE_SINGLE,
  taurus_82: { ...DOUBLE_SINGLE, source: 'https://en.wikipedia.org/wiki/Taurus_Model_82' },
  sw_686: { ...DOUBLE_SINGLE, source: 'https://www.handgunhero.com/compare/smith-wesson-model-686-4-vs-smith-wesson-model-29-6-5' },
  sw_model_29: { ...DOUBLE_SINGLE, source: 'https://www.thefirearmblog.com/blog/2024/05/10/tfb-review-smith-wesson-model-29-classic-6-5/' },
  colt_python: { ...DOUBLE_SINGLE, source: 'https://www.americanhunter.org/articles/2020/11/10/hardware-colt-python' },
}

export const handgunOf = (id: WeaponId): HandgunContract | null => HANDGUNS[id] ?? null

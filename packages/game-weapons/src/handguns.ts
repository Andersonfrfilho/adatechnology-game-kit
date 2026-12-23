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
  /** What lowers the hammer (or the striker) without a shot: the safety's own lever, one of its own, a button; null when nothing does. */
  readonly decocker: 'safety' | 'lever' | 'button' | null
  /** Where the lever that chooses between one shot and a burst is, or null. */
  readonly selector: 'slide' | null
  /** Where this was read; absent: from memory, still to be checked against the maker's manual. */
  readonly source?: string
}

const STRIKER = { hammer: 'none', trigger: 'striker', ready: 'down', safety: null, decocker: null, selector: null } as const satisfies HandgunContract
const DOUBLE_SINGLE = { hammer: 'exposed', trigger: 'double_single', ready: 'down', safety: null, decocker: null, selector: null } as const satisfies HandgunContract

/** Every handgun of the arsenal, by id. One without an entry fails the contract's test. */
export const HANDGUNS: Readonly<Record<WeaponId, HandgunContract>> = {
  glock_17: STRIKER,
  glock_18: { ...STRIKER, selector: 'slide' },
  glock_19: STRIKER,
  taurus_g2c: { ...STRIKER, safety: 'frame' },
  taurus_ts9: { ...STRIKER, safety: 'guard', source: 'https://www.cbc.com.br/taurus-lanca-arma-desenvolvida-para-uso-policial-e-militar' },
  sig_sauer_p320: STRIKER,
  walther_p99: { ...STRIKER, decocker: 'button', source: 'https://www.ammoland.com/2023/09/walther-p99-as-pistol-review/' },
  beretta_92fs: { ...DOUBLE_SINGLE, safety: 'slide', decocker: 'safety' },
  sig_sauer_p226: { ...DOUBLE_SINGLE, decocker: 'lever' },
  cz_75: { ...DOUBLE_SINGLE, safety: 'frame' },
  taurus_pt100: { ...DOUBLE_SINGLE, safety: 'frame', decocker: 'safety' },
  taurus_th380: { ...DOUBLE_SINGLE, safety: 'frame', decocker: 'safety', source: 'https://taurususa.com/company/news/taurus-introduces-the-new-th-semi-auto-pistol-series' },
  makarov_pm: { ...DOUBLE_SINGLE, safety: 'slide', decocker: 'safety' },
  hk_usp: { ...DOUBLE_SINGLE, safety: 'frame', decocker: 'safety' },
  colt_m1911: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'frame' },
  desert_eagle_mark_xix: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'slide' },
  fn_five_seven: { hammer: 'concealed', trigger: 'single', ready: 'cocked', safety: 'frame', decocker: null, selector: null },
  // the arsenal's generic guns, drawn after the 92, the 1911, the CZ 75 and a service revolver
  pistol_9mm: { ...DOUBLE_SINGLE, safety: 'slide', decocker: 'safety' },
  pistol_45: { ...DOUBLE_SINGLE, trigger: 'single', ready: 'cocked', safety: 'frame' },
  pistol_22: { ...DOUBLE_SINGLE, safety: 'frame' },
  revolver_357: DOUBLE_SINGLE,
  revolver_38: DOUBLE_SINGLE,
  taurus_82: DOUBLE_SINGLE,
  sw_686: DOUBLE_SINGLE,
  sw_model_29: DOUBLE_SINGLE,
  colt_python: DOUBLE_SINGLE,
}

export const handgunOf = (id: WeaponId): HandgunContract | null => HANDGUNS[id] ?? null

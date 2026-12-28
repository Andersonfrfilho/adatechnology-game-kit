import type { GunSide, MagazineGunContract, MagazineGunFact } from './magazine-gun'
import type { WeaponId } from './types'

/**
 * The contract of each automatic rifle and machine gun (`CLAUDE.md` §19 and §20): what the hands, the rule, the drawing, the sounds and the menu read about how it is worked. Capacity, modes, rate and
 * measures are the arsenal's (`firearms.json`), never repeated here; what goes on it is its `mounts`. A gun is told apart by these fields, never by its name nor by its class.
 */

/**
 * What the gun is. `assault_rifle`: an automatic rifle of an intermediate cartridge; `battle_rifle`: of a full rifle cartridge; `light_machine_gun`: carried and fed by one man; `general_machine_gun`: belt
 * fed in a full rifle cartridge, on its bipod or a mount; `heavy_machine_gun`: fired from a mount.
 */
export type AutomaticGunClass = 'assault_rifle' | 'battle_rifle' | 'light_machine_gun' | 'general_machine_gun' | 'heavy_machine_gun'

export const AUTOMATIC_GUN_CLASSES: readonly AutomaticGunClass[] = ['assault_rifle', 'battle_rifle', 'light_machine_gun', 'general_machine_gun', 'heavy_machine_gun']

export type AutomaticRifleFact = MagazineGunFact | 'closes'

export interface AutomaticRifleContract extends Omit<MagazineGunContract, 'sources'> {
  readonly class: AutomaticGunClass
  readonly feed: 'magazine'
  /** What sends home a bolt that is held behind: a catch on the gun, or its own handle (pulled and let go, or knocked out of its notch). Null: pending, or a gun whose bolt nothing holds. */
  readonly closes: 'catch' | 'handle' | null
  /** The handle can be hung in a notch with the bolt behind, by hand. */
  readonly handleNotch?: true
  /**
   * What chooses one shot or many when it is not the lever that puts the gun on safe: how far the trigger is pulled, or a second lever of its own. Absent: the same lever.
   */
  readonly modeBy?: 'trigger_pull' | 'second_lever'
  /** Where each fact was read; null: pending. */
  readonly sources: Readonly<Record<AutomaticRifleFact, string | null>>
}

export type BeltGunFact = 'bolt' | 'belt' | 'cover' | 'charging' | 'safety' | 'trigger' | 'barrel' | 'ejects' | 'links' | 'support'

/** A gun fed by a belt: the cover is raised, the belt laid in the feedway and the cover shut over it. It has no magazine to let go nor a bolt held open. */
export interface BeltGunContract {
  readonly class: AutomaticGunClass
  readonly feed: 'belt'
  /** `open`: the bolt waits behind and runs forward on the shot, so a gun that is ready holds nothing in the chamber and a reload never adds one. */
  readonly bolt: 'closed' | 'open' | null
  /** The side the belt comes in by, and whether its links part as it is fired (`parts`) or it stays whole and hangs out of the other side. A magazine goes in too: the 5.56 rifles' own, in a well of its own. */
  readonly belt: { readonly from: GunSide | null; readonly links: 'part' | 'stay'; readonly takesMagazine?: true }
  /** What lets the cover up: a catch at its rear, two of them, or no cover at all (the belt goes through a feeder). */
  readonly cover: 'rear_catch' | 'two_catches' | 'none' | null
  /** The handle that draws the bolt; `returned`: pushed forward again by hand before firing. Null: pending, or a gun without one (`trigger: 'electric'`). */
  readonly charging: { readonly side: GunSide; readonly reciprocates: boolean | null; readonly returned: boolean | null } | null
  /** `button`: through the grip, from side to side, with the way it goes to fire; `lever`: turned; `switch`: electric; `none`: no safety on the gun. */
  readonly safety: { readonly kind: 'button'; readonly fires: GunSide | null } | { readonly kind: 'lever'; readonly place: GunSide; readonly fires: 'up' | 'forward' } | { readonly kind: 'switch' | 'none' }
  /** `grip`: a trigger under a pistol grip; `thumbs`: between two spade grips; `electric`: a motor turns the barrels. */
  readonly trigger: 'grip' | 'thumbs' | 'electric'
  /** How a hot barrel comes off: forward by its carrying handle, out by the right of the jacket, screwed off (no field change). Null: pending. */
  readonly barrel: 'forward' | 'right_side' | 'screwed' | null
  /** The way the cases leave, and the way the links do (null: not read, or a belt that stays whole). */
  readonly ejects: GunSide | 'down' | null
  readonly links: GunSide | 'down' | null
  /** What it fires from: its own folding bipod, a tripod, or a mount (`heavy_machine_gun`: never from the shoulder). */
  readonly support: 'bipod' | 'tripod' | 'mount'
  /** Where each fact was read; null: pending. */
  readonly sources: Readonly<Record<BeltGunFact, string | null>>
}

/** One variant a way of feeding, told apart by `feed`. */
export type AutomaticGunContract = AutomaticRifleContract | BeltGunContract

const wiki = (page: string): string => `https://en.wikipedia.org/wiki/${page}`
const mf = (page: string): string => `https://modernfirearms.net/en/assault-rifles/${page}/`
/** US Army training circular of the M16 and M4 (a copy), and the technical manual of the M16A2 and M4. */
const TC_M4 = 'https://ryanmcbeth.substack.com/api/v1/file/1abf9b0e-c565-4956-9fec-d5ec082273fd.pdf'
const TM_M4 = 'https://archive.org/download/a2-m4-m4a1-technical/Army%20M16A2%20and%20M4%20manual.pdf'
const TAURUS_T4 = 'https://www.taurusexport.com/assets/files/content/products/t4_a23_14,5_eng_mlok.pdf'
const TAURUS_T4_AUTO = 'https://www.taurusexport.com/assets/files/content/downloads/spec_sheet_t4_5.56x45_75pol_.pdf'
const HK416 = mf('germany-assault-rifles/hk-416-eng')
const HK416_MAKER = 'https://www.heckler-koch.com/en/Products/Military%20and%20Law%20Enforcement/Assault%20rifles/HK416'
const G36 = mf('germany-assault-rifles/hk-g36-eng')
const G36_MAKER = 'https://www.heckler-koch.com/en/Products/Military%20and%20Law%20Enforcement/Assault%20rifles/G36'
/** IMBEL's manual of the IA2 5.56. */
const MANUAL_IA2 = 'https://web.archive.org/web/2024id_/https://www.imbel.gov.br/phocadownload/produtos/manuais/fz-ca/manual-fuzil-imbel-556-IA2.pdf'
const AUG = mf('austria-assault-rifles/steyr-aug-eng')
const MANUAL_FAMAS = 'https://www.forgottenweapons.com/wp-content/uploads/manuals/FAMAS%20F1%20manual%20English.pdf'
/** The maker's manual of the civil Tavor SAR: the same action and the same magazine. */
const MANUAL_TAVOR = 'https://iwi.us/wp-content/uploads/2024/01/IWI-Tavor-SAR-manual.pdf'
/** US Army operator's manual of the AK-47. */
const MANUAL_AK = 'https://en.wikisource.org/wiki/AK-47_Operator%27s_Manual'
const AK = mf('russia-assault-rifles/ak-akm-eng')
const AK_NO_CATCH = 'https://www.thefirearmblog.com/blog/2016/10/30/6-reasons-ak-47-reliable-rifle-world-guide-kalashnikovs-magic-aspiring-gun-designers-part-ii/'
const AK_RU = 'https://ru.wikipedia.org/wiki/%D0%90%D0%B2%D1%82%D0%BE%D0%BC%D0%B0%D1%82_%D0%9A%D0%B0%D0%BB%D0%B0%D1%88%D0%BD%D0%B8%D0%BA%D0%BE%D0%B2%D0%B0'
const AK74_RU = 'https://ru.wikipedia.org/wiki/%D0%90%D0%9A-74'
const AK12_RU = 'https://ru.wikipedia.org/wiki/%D0%90%D0%9A-12'
const AK12_TRIED = 'https://athlonoutdoors.com/article/kalashnikov-concern-ak-12-rifle/'
/** FN's manual of the FAL. */
const MANUAL_FAL = 'https://archive.org/download/MManuals/FnFalAssaultRifleManual.pdf'
const FAL = mf('belgium-assault-rifles/fn-fal-eng')
const G3 = mf('germany-assault-rifles/hk-g3-eng')
const MANUAL_G3 = 'https://archive.org/download/MManuals/HkG3AutomaticRifleCal7.62mmNato_text.pdf'
/** The maker's manual of the HK 91, the semi-automatic G3. */
const MANUAL_HK91 = 'https://archive.org/download/MManuals/Hk91.pdf'
/** A trial of a licensed copy of the G3 (PTR): no hold open, and the handle hung in its notch and slapped down. */
const G3_COPY = 'https://athlonoutdoors.com/article/k-stands-for-short-ptr-k3p/'
/** FN's owner's manual of the SCAR 16S and 17S. */
const MANUAL_SCAR = 'https://s3.amazonaws.com/files.ammunitiondepot.com/fn-firearms/carbines-discontinued/fn-scar-16s-17s-owners-manual-2016.pdf'

/** US Army field manual of the M249, M60 and M240B. */
const FM_MG = 'https://archive.org/download/milmanual-fm-3-22.68-crew-served-machine-guns-5.56-mm-and-7.62-mm/fm_3-22.68_crew_served_machine_guns_5.56-mm_and_7.62-mm.pdf'
const TM_M60 = 'https://www.airforcebase.net/uploads/marksmanship/TM_9-1005-224-10_Machine_Gun_M60_and_M60D_19850730.pdf'
const MANUAL_PK = 'http://www.forgottenweapons.com/wp-content/uploads/2012/12/PK-Series-manual-English-2005.pdf'
/** The Bundeswehr's manual of the MG3. */
const MANUAL_MG3 = 'https://upload.wikimedia.org/wikipedia/commons/b/bd/ZDv_3-14_Das_Maschinengewehr.pdf'
/** US intelligence bulletin on the MG 42, 1943. */
const MG42_1943 = 'https://www.lonesentry.com/manuals/german-infantry-weapons/mg42-machine-gun.html'
const MANUAL_M2 = 'https://archive.org/download/MManuals/UsArmyBrowiningMgCaliber50HbM21991.pdf'
const M134_REVIEW = 'https://smallarmsreview.com/?p=1652'

/** The M16 and what copies its controls. The side of the lever and of the button are the layout's, not said in the pages read: pending where no page says it. */
const AR = {
  class: 'assault_rifle',
  feed: 'magazine',
  bolt: 'closed',
  holdsOpen: true,
  charging: { side: 'rear', reciprocates: false },
  selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
  release: { kind: 'button', place: 'right' },
  seating: 'straight',
  ejects: 'right',
  closes: 'catch',
} as const satisfies Omit<AutomaticRifleContract, 'sources'>

const M16_SOURCES = {
  bolt: wiki('M4_carbine'), holdsOpen: TC_M4, charging: TM_M4, selector: TC_M4, release: null, seating: TC_M4, ejects: wiki('AR-15%E2%80%93style_rifle'), closes: TC_M4,
} as const
const T4_SOURCES = { bolt: null, holdsOpen: TAURUS_T4, charging: null, selector: TAURUS_T4_AUTO, release: null, seating: null, ejects: TAURUS_T4_AUTO, closes: null } as const

/** The Kalashnikovs: safe up, automatic in the middle, single shots down; nothing holds the bolt, so an empty reload always works the handle. The place of the catch is from memory (the page says only its kind). */
const KALASHNIKOV = {
  class: 'assault_rifle',
  feed: 'magazine',
  bolt: 'closed',
  holdsOpen: false,
  charging: { side: 'right', reciprocates: true },
  selector: { place: 'right', positions: ['safe', 'auto', 'semi'] },
  release: { kind: 'lever', place: 'behind_magazine' },
  seating: 'rock_in',
  ejects: 'right',
  closes: null,
} as const satisfies Omit<AutomaticRifleContract, 'sources'>
const AK_SOURCES = { bolt: MANUAL_AK, holdsOpen: AK_NO_CATCH, charging: AK, selector: wiki('AK-47'), release: null, seating: MANUAL_AK, ejects: AK_RU, closes: AK_NO_CATCH } as const

const G36_FAMILY: AutomaticRifleContract = {
  class: 'assault_rifle',
  feed: 'magazine',
  bolt: 'closed',
  holdsOpen: true,
  // over the receiver, turned to either side
  charging: { side: 'top', reciprocates: true },
  selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
  release: { kind: 'paddle', place: 'behind_magazine' },
  seating: null,
  ejects: 'right',
  closes: 'catch',
  sources: {
    bolt: wiki('Heckler_%26_Koch_G36'), holdsOpen: wiki('Heckler_%26_Koch_G36'), charging: G36, selector: wiki('Heckler_%26_Koch_G36'), release: wiki('Heckler_%26_Koch_G36'), seating: null, ejects: G36_MAKER,
    closes: wiki('Heckler_%26_Koch_G36'),
  },
}

const FAL_FAMILY: AutomaticRifleContract = {
  class: 'battle_rifle',
  feed: 'magazine',
  bolt: 'closed',
  holdsOpen: true,
  charging: { side: 'left', reciprocates: false },
  selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
  release: { kind: 'lever', place: 'behind_magazine' },
  seating: 'rock_in',
  ejects: 'right',
  closes: 'catch',
  sources: { bolt: MANUAL_FAL, holdsOpen: MANUAL_FAL, charging: FAL, selector: MANUAL_FAL, release: MANUAL_FAL, seating: MANUAL_FAL, ejects: MANUAL_FAL, closes: MANUAL_FAL },
}

/** One manual for both: the 16 is the 5.56, the 17 the 7.62. */
const SCAR: AutomaticRifleContract = {
  class: 'battle_rifle',
  feed: 'magazine',
  bolt: 'closed',
  holdsOpen: true,
  // on either side; drawn on the left
  charging: { side: 'left', reciprocates: true },
  // the manual is the semi-automatic's: safe, then single shots
  selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
  release: { kind: 'button', place: 'both' },
  seating: 'straight',
  ejects: 'right',
  closes: 'catch',
  sources: { bolt: null, holdsOpen: MANUAL_SCAR, charging: MANUAL_SCAR, selector: MANUAL_SCAR, release: MANUAL_SCAR, seating: MANUAL_SCAR, ejects: MANUAL_SCAR, closes: MANUAL_SCAR },
}

const MINIMI: BeltGunContract = {
  class: 'light_machine_gun',
  feed: 'belt',
  bolt: 'open',
  belt: { from: 'left', links: 'part', takesMagazine: true },
  cover: 'rear_catch',
  // from memory for the FN gun, read for the American one
  charging: { side: 'right', reciprocates: false, returned: true },
  // the page and the American manual disagree on the way the button goes
  safety: { kind: 'button', fires: 'left' },
  trigger: 'grip',
  barrel: 'forward',
  ejects: 'right',
  links: null,
  support: 'bipod',
  sources: {
    bolt: wiki('FN_Minimi'), belt: wiki('FN_Minimi'), cover: null, charging: null, safety: null, trigger: wiki('FN_Minimi'), barrel: wiki('FN_Minimi'), ejects: wiki('FN_Minimi'), links: null, support: wiki('FN_Minimi'),
  },
}

/** The general-purpose guns share the shape: open bolt, belt from the left, cover with its catch behind, handle on the right pushed home again, bipod. */
const GENERAL = {
  class: 'general_machine_gun',
  feed: 'belt',
  bolt: 'open',
  belt: { from: 'left', links: 'part' },
  cover: 'rear_catch',
  charging: { side: 'right', reciprocates: false, returned: true },
  trigger: 'grip',
  barrel: 'forward',
  ejects: 'down',
  links: 'right',
  support: 'bipod',
} as const satisfies Omit<BeltGunContract, 'safety' | 'sources'>

/** Every automatic rifle and machine gun of the arsenal, by id. One without an entry fails the contract's test. */
export const AUTOMATIC_GUNS: Readonly<Record<WeaponId, AutomaticGunContract>> = {
  // the manual draws the handle back and lets the bolt close; doing so after a change, instead of pressing the catch, is the owner's choice (2026-12-28)
  colt_m4a1: { ...AR, closes: 'handle', sources: { ...M16_SOURCES, closes: TM_M4 } },
  colt_m16a2: { ...AR, selector: { place: 'left', positions: ['safe', 'semi', 'burst'] }, sources: M16_SOURCES },
  hk416: { ...AR, sources: { bolt: null, holdsOpen: HK416, charging: HK416, selector: HK416, release: HK416, seating: null, ejects: HK416_MAKER, closes: null } },
  taurus_t4: { ...AR, sources: T4_SOURCES },
  imbel_ia2: {
    ...AR,
    charging: { side: 'left', reciprocates: false },
    // a paddle before the guard lets it go too
    release: { kind: 'button', place: 'right' },
    closes: null,
    sources: { bolt: MANUAL_IA2, holdsOpen: MANUAL_IA2, charging: mf('brazil-assault-rifles/imbel-ia2-5-56-eng'), selector: wiki('IMBEL_IA2'), release: MANUAL_IA2, seating: MANUAL_IA2, ejects: MANUAL_IA2, closes: null },
  },
  hk_g36: G36_FAMILY,
  hk_g36k: G36_FAMILY,
  hk_g36c: G36_FAMILY,
  steyr_aug_a1: {
    class: 'assault_rifle',
    feed: 'magazine',
    bolt: 'closed',
    holdsOpen: true,
    charging: { side: 'left', reciprocates: false },
    // a button through the stock over the grip is the safety; half the trigger is one shot, the whole of it automatic
    selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
    modeBy: 'trigger_pull',
    release: { kind: 'button', place: 'behind_magazine' },
    seating: null,
    ejects: 'right',
    closes: 'handle',
    sources: { bolt: wiki('Steyr_AUG'), holdsOpen: wiki('Steyr_AUG'), charging: wiki('Steyr_AUG'), selector: wiki('Steyr_AUG'), release: AUG, seating: null, ejects: AUG, closes: wiki('Steyr_AUG') },
  },
  famas: {
    class: 'assault_rifle',
    feed: 'magazine',
    bolt: 'closed',
    holdsOpen: false,
    charging: { side: 'top', reciprocates: null },
    // safe is the middle of the lever, one shot on one side of it and automatic on the other; a second lever under the stock limits the burst to three
    selector: { place: 'guard', positions: ['semi', 'safe', 'auto'] },
    release: { kind: 'lever', place: 'behind_magazine' },
    seating: 'rock_in_rear',
    // to the right or to the left, as the rifle is set up for its shooter: the drawn one is the right hander's
    ejects: 'right',
    closes: null,
    sources: {
      bolt: mf('france-assault-rifles/famas-eng'), holdsOpen: MANUAL_FAMAS, charging: 'https://www.shootingillustrated.com/articles/2018/9/13/classic-guns-french-famas-bullpup-rifle', selector: MANUAL_FAMAS, release: null,
      seating: MANUAL_FAMAS, ejects: MANUAL_FAMAS, closes: MANUAL_FAMAS,
    },
  },
  iwi_tavor: {
    class: 'assault_rifle',
    feed: 'magazine',
    bolt: 'closed',
    holdsOpen: true,
    charging: { side: 'left', reciprocates: false },
    selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'lever', place: 'ahead_of_magazine' },
    seating: 'straight',
    ejects: 'right',
    closes: 'catch',
    sources: {
      bolt: MANUAL_TAVOR, holdsOpen: MANUAL_TAVOR, charging: mf('israel-assault-rifles/tavor-tar-21-eng'), selector: wiki('IWI_Tavor'), release: MANUAL_TAVOR, seating: MANUAL_TAVOR, ejects: MANUAL_TAVOR,
      closes: 'https://www.shootingillustrated.com/articles/2014/9/15/iwi-us-tavor-sar',
    },
  },
  l85a2: {
    class: 'assault_rifle',
    feed: 'magazine',
    bolt: 'closed',
    holdsOpen: true,
    charging: { side: 'right', reciprocates: true },
    // a button through the gun over the trigger is the safety; single shots or automatic is a lever on the left, behind the magazine
    selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
    modeBy: 'second_lever',
    release: { kind: 'button', place: 'left' },
    seating: 'straight',
    ejects: 'right',
    closes: 'catch',
    sources: { bolt: null, holdsOpen: wiki('SA80'), charging: wiki('SA80'), selector: 'https://cartalana.com/006-01.php', release: wiki('SA80'), seating: null, ejects: wiki('SA80'), closes: wiki('SA80') },
  },
  ak_47: { ...KALASHNIKOV, sources: AK_SOURCES },
  akm: { ...KALASHNIKOV, sources: { ...AK_SOURCES, bolt: wiki('AKM') } },
  ak_74: { ...KALASHNIKOV, sources: { ...AK_SOURCES, bolt: wiki('AK-74'), ejects: AK74_RU } },
  aks_74u: { ...KALASHNIKOV, sources: { ...AK_SOURCES, bolt: wiki('AKS-74U'), ejects: AK74_RU } },
  ak_12: {
    ...KALASHNIKOV,
    selector: { place: 'right', positions: ['safe', 'auto', 'burst', 'semi'] },
    sources: { bolt: null, holdsOpen: AK12_RU, charging: AK12_TRIED, selector: AK12_RU, release: null, seating: null, ejects: null, closes: AK12_RU },
  },
  rpk: { ...KALASHNIKOV, class: 'light_machine_gun', sources: { ...AK_SOURCES, bolt: wiki('RPK') } },
  fn_fal: FAL_FAMILY,
  fn_parafal: FAL_FAMILY,
  hk_g3a3: {
    class: 'battle_rifle',
    feed: 'magazine',
    bolt: 'closed',
    holdsOpen: false,
    charging: { side: 'left', reciprocates: false },
    selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'button', place: 'right' },
    seating: 'straight',
    ejects: 'right',
    closes: 'handle',
    handleNotch: true,
    sources: { bolt: MANUAL_HK91, holdsOpen: G3_COPY, charging: G3, selector: G3, release: MANUAL_HK91, seating: MANUAL_HK91, ejects: MANUAL_G3, closes: G3_COPY },
  },
  fn_scar_h: SCAR,
  fn_scar_l: { ...SCAR, class: 'assault_rifle' },
  fn_minimi: MINIMI,
  fn_minimi_para: MINIMI,
  fn_m249: {
    ...MINIMI,
    sources: { bolt: FM_MG, belt: FM_MG, cover: null, charging: FM_MG, safety: FM_MG, trigger: wiki('FN_Minimi'), barrel: FM_MG, ejects: FM_MG, links: null, support: FM_MG },
  },
  pkm: {
    ...GENERAL,
    // the other way round: the belt comes from the right and the cases leave by the left
    belt: { from: 'right', links: 'stay' },
    safety: { kind: 'lever', place: 'left', fires: 'forward' },
    ejects: 'left',
    links: null,
    sources: { bolt: MANUAL_PK, belt: MANUAL_PK, cover: MANUAL_PK, charging: MANUAL_PK, safety: MANUAL_PK, trigger: MANUAL_PK, barrel: MANUAL_PK, ejects: wiki('PK_machine_gun'), links: null, support: wiki('PK_machine_gun') },
  },
  m60: {
    ...GENERAL,
    safety: { kind: 'lever', place: 'left', fires: 'up' },
    ejects: null,
    links: null,
    sources: { bolt: FM_MG, belt: FM_MG, cover: TM_M60, charging: FM_MG, safety: FM_MG, trigger: TM_M60, barrel: TM_M60, ejects: null, links: null, support: TM_M60 },
  },
  fn_mag: {
    ...GENERAL,
    cover: 'two_catches',
    // the M240B is this gun: what was read for it stands here as pending
    safety: { kind: 'button', fires: 'left' },
    sources: { bolt: wiki('FN_MAG'), belt: wiki('FN_MAG'), cover: null, charging: null, safety: null, trigger: wiki('FN_MAG'), barrel: null, ejects: wiki('FN_MAG'), links: wiki('FN_MAG'), support: wiki('FN_MAG') },
  },
  fn_m240b: {
    ...GENERAL,
    cover: 'two_catches',
    safety: { kind: 'button', fires: 'left' },
    sources: {
      bolt: FM_MG, belt: FM_MG, cover: FM_MG, charging: FM_MG, safety: FM_MG, trigger: wiki('FN_MAG'), barrel: FM_MG, ejects: FM_MG, links: wiki('FN_MAG'), support: 'https://fnamerica.com/products/machine-guns/fn-m240b/',
    },
  },
  mg3: {
    ...GENERAL,
    // it takes the parting links of the others too
    belt: { from: 'left', links: 'stay' },
    safety: { kind: 'button', fires: 'right' },
    barrel: 'right_side',
    sources: {
      bolt: MANUAL_MG3, belt: MANUAL_MG3, cover: MANUAL_MG3, charging: MANUAL_MG3, safety: MANUAL_MG3, trigger: MANUAL_MG3, barrel: MANUAL_MG3, ejects: wiki('MG_3_machine_gun'), links: wiki('MG_3_machine_gun'),
      support: MANUAL_MG3,
    },
  },
  mg42: {
    ...GENERAL,
    belt: { from: 'left', links: 'stay' },
    safety: { kind: 'button', fires: 'right' },
    barrel: 'right_side',
    links: null,
    sources: { bolt: wiki('MG_42'), belt: MG42_1943, cover: MG42_1943, charging: MG42_1943, safety: MG42_1943, trigger: MG42_1943, barrel: MG42_1943, ejects: wiki('MG_42'), links: null, support: MG42_1943 },
  },
  browning_m2: {
    class: 'heavy_machine_gun',
    feed: 'belt',
    bolt: 'closed',
    belt: { from: 'left', links: 'part' },
    cover: 'rear_catch',
    charging: { side: 'right', reciprocates: null, returned: false },
    safety: { kind: 'none' },
    trigger: 'thumbs',
    barrel: 'screwed',
    ejects: 'down',
    links: null,
    support: 'tripod',
    sources: {
      bolt: wiki('M2_Browning'), belt: MANUAL_M2, cover: MANUAL_M2, charging: null, safety: wiki('M2_Browning'), trigger: wiki('M2_Browning'), barrel: wiki('M2_Browning'), ejects: MANUAL_M2, links: null, support: MANUAL_M2,
    },
  },
  m134: {
    class: 'heavy_machine_gun',
    feed: 'belt',
    bolt: null,
    belt: { from: null, links: 'part' },
    cover: 'none',
    charging: null,
    safety: { kind: 'switch' },
    trigger: 'electric',
    barrel: null,
    ejects: null,
    links: null,
    support: 'mount',
    sources: {
      bolt: null, belt: 'https://dillonaero.com/products/m134d/', cover: M134_REVIEW, charging: null, safety: 'https://upload.wikimedia.org/wikipedia/commons/e/e0/TM-9-1005-298-34.pdf', trigger: M134_REVIEW, barrel: null,
      ejects: null, links: null, support: M134_REVIEW,
    },
  },
}

export const automaticGunOf = (weapon: WeaponId): AutomaticGunContract | null => AUTOMATIC_GUNS[weapon] ?? null

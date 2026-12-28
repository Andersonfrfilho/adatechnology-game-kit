import type { MagazineGunContract, MagazineGunFact } from './magazine-gun'
import type { WeaponId } from './types'

/** Where the support hand holds it: its own forend or front grip, the strap under the muzzle, the magazine that is the lower forend (Bizon). */
export type SupportPlace = 'forend' | 'front_grip' | 'strap' | 'magazine'

/** What holds it from firing besides the selector: a lever under the palm, the bolt handle turned or caught in a notch, one of its own. */
export type SubmachineGunSafety = 'grip' | 'handle' | 'trigger' | 'lever'

/** One submachine gun: the common contract and what is its own. */
export interface SubmachineGunContract extends MagazineGunContract {
  readonly safeties: readonly SubmachineGunSafety[]
  readonly support: SupportPlace | null
  readonly sources: Readonly<Record<MagazineGunFact | 'support', string | null>>
}

const PENDING = { bolt: null, holdsOpen: null, charging: null, selector: null, release: null, seating: null, ejects: null, support: null } as const
/** Every fact read in one place, but for those said otherwise. */
const from = (url: string, others: Partial<SubmachineGunContract['sources']> = {}): SubmachineGunContract['sources'] => ({
  bolt: url, holdsOpen: url, charging: url, selector: url, release: url, seating: url, ejects: url, support: url, ...others,
})
const photo = (file: string): string => `https://commons.wikimedia.org/wiki/File:${file}`

const UZI = 'https://en.wikipedia.org/wiki/Uzi'
const UZI_MANUAL = 'https://archive.org/download/MManuals/UziSmgOperationManualCal9mmParabellum_text.pdf'
const MAC = 'https://en.wikipedia.org/wiki/MAC-10'
const MP9_MANUAL = 'https://bt-ag.ch/wp-content/uploads/manuals/waffen/en/TM-MP9-EN.pdf'
const MPX_MANUAL = 'https://manualsnet.com/sig-sauer/mpx'
const BIZON = 'https://en.wikipedia.org/wiki/PP-19_Bizon'
const VZ61 = 'https://en.wikipedia.org/wiki/%C5%A0korpion'
const VZ61_MANUAL = 'https://csa.co.cz/files/files/texty/1639562589_sa_vz_61_pistol_instructions_manual.pdf'
const MP40 = 'https://en.wikipedia.org/wiki/MP40'
const MP40_MANUAL = 'https://lonesentry.com/manuals/german-infantry-weapons/mp40-machine-pistol.html'
const PPSH = 'https://en.wikipedia.org/wiki/PPSh-41'
const PPSH_REVIEW = 'https://athlonoutdoors.com/article/soviet-ppsh-41-submachine-gun/'
const THOMPSON = 'https://smallarmsreview.com/?p=37511'

/** Every submachine gun of the arsenal, by id. One without an entry fails the contract's test, but for those still pending there. */
export const SUBMACHINE_GUNS: Readonly<Record<WeaponId, SubmachineGunContract>> = {
  uzi: {
    bolt: 'open',
    // the manual says it stays behind "in certain cases" only: no hold-open to count on, and nothing says how often
    holdsOpen: null,
    charging: { side: 'top', reciprocates: false },
    selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'button', place: null },
    seating: 'straight',
    ejects: 'right',
    safeties: ['grip'],
    support: null,
    sources: from(UZI_MANUAL, { bolt: UZI, holdsOpen: null, charging: UZI, ejects: photo('Uzi_of_the_israeli_armed_forces.jpg'), support: null }),
  },
  mini_uzi: {
    bolt: 'open', holdsOpen: null, charging: null, selector: null, release: null, seating: 'straight', ejects: null, safeties: [], support: null,
    sources: { ...PENDING, bolt: UZI, seating: UZI },
  },
  mac_10: {
    bolt: 'open',
    holdsOpen: null,
    charging: { side: 'top', reciprocates: null },
    selector: null,
    release: { kind: 'lever', place: 'heel' },
    seating: 'straight',
    ejects: 'right',
    // the handle turned a quarter holds the bolt; a slide of its own before the trigger guard
    safeties: ['handle', 'lever'],
    support: 'strap',
    sources: from(MAC, { holdsOpen: null, selector: null, release: 'https://smallarmsreview.com/?p=21016', ejects: photo('MAC10.jpg') }),
  },
  bt_mp9: {
    bolt: 'closed',
    holdsOpen: true,
    charging: { side: 'rear', reciprocates: null },
    selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'button', place: 'both' },
    seating: 'straight',
    ejects: 'right',
    safeties: ['trigger'],
    support: 'front_grip',
    sources: from(MP9_MANUAL),
  },
  sig_mpx: {
    bolt: 'closed',
    holdsOpen: null,
    charging: { side: 'rear', reciprocates: false },
    selector: { place: 'both', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'button', place: 'both' },
    seating: null,
    ejects: null,
    safeties: [],
    support: null,
    sources: from(MPX_MANUAL, { holdsOpen: null, seating: null, ejects: null, support: null }),
  },
  pp19_bizon: {
    bolt: 'closed',
    holdsOpen: null,
    charging: { side: 'right', reciprocates: null },
    // the Kalashnikov's lever: up safe, the middle automatic, down semi-automatic
    selector: { place: 'right', positions: ['safe', 'auto', 'semi'] },
    release: { kind: 'paddle', place: 'behind_magazine' },
    seating: 'rock_in',
    ejects: null,
    safeties: [],
    support: 'magazine',
    sources: from(BIZON, { holdsOpen: null, charging: photo('PP-19_Bizon_right_view.jpg'), ejects: null }),
  },
  vz61: {
    bolt: 'closed',
    holdsOpen: true,
    charging: { side: 'both', reciprocates: null },
    selector: { place: 'left', positions: ['safe', 'semi', 'auto'] },
    release: { kind: 'button', place: null },
    seating: null,
    ejects: 'up',
    safeties: [],
    support: null,
    sources: from(VZ61, { charging: VZ61_MANUAL, release: VZ61_MANUAL, seating: null, ejects: VZ61_MANUAL, support: null }),
  },
  mp40: {
    bolt: 'open',
    holdsOpen: null,
    charging: { side: 'left', reciprocates: null },
    selector: { place: 'none', positions: ['auto'] },
    release: { kind: 'button', place: 'left' },
    seating: null,
    ejects: null,
    safeties: ['handle'],
    support: 'forend',
    sources: from(MP40, { holdsOpen: null, selector: MP40_MANUAL, release: photo('MP_40_AYF_2.JPG'), seating: null, ejects: null }),
  },
  ppsh_41: {
    bolt: 'open',
    holdsOpen: null,
    charging: null,
    // a slide before the trigger: back semi-automatic, ahead automatic; the only safety is on the bolt handle
    selector: { place: 'guard', positions: ['semi', 'auto'] },
    release: { kind: 'paddle', place: 'behind_magazine' },
    seating: null,
    ejects: 'up',
    safeties: ['handle'],
    support: 'forend',
    sources: from(PPSH, { holdsOpen: null, charging: null, selector: PPSH_REVIEW, release: PPSH_REVIEW, seating: null, support: PPSH_REVIEW }),
  },
  thompson_m1a1: {
    bolt: null, holdsOpen: null, charging: { side: 'right', reciprocates: null }, selector: null, release: null, seating: null, ejects: null, safeties: [], support: null,
    sources: { ...PENDING, charging: THOMPSON },
  },
}

export const submachineGunOf = (id: WeaponId): SubmachineGunContract | null => SUBMACHINE_GUNS[id] ?? null

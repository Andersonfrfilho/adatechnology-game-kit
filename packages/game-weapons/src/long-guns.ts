/**
 * The contract of each long gun the mannequin's hands operate (`CLAUDE.md` §19): how its action is worked and how it is fed. Read by the hands (`game-weapons-three`) and by the rule.
 * A gun not here is only held and fired. Each fact says where it was read (`sources`); capacity and measures are the arsenal's (`firearms.json`), never repeated here.
 */
/** What has to be read somewhere before it counts as true. */
export type LongGunFact = 'mechanism' | 'feed' | 'loading' | 'safety' | 'release' | 'capacity' | 'dimensions'

/** What every long gun with a contract has, however its action is worked. */
interface LongGunBase {
  /** Hands it takes (owner: never a shot, a reload, a racking or a blow with one): who has a hand or an arm that cannot serve does not use it. */
  readonly hands: 2
  /** Where each fact was read; null: pending, not read in a manual or a maker's page. */
  readonly sources: Readonly<Record<LongGunFact, string | null>>
  /** Looking the gun over (key N): both hands keep it, muzzle away from the body and from people, the receiver turned to the eyes on one side and then on the other. */
  readonly inspect: { readonly sides: readonly ('ejection' | 'loading')[] }
  /** Putting it away and bringing it back (key J): it hangs from its own sling, which stays on the gun. `back`: across the back; `front`: hanging before the chest, the hands free. */
  readonly carry: { readonly sling: true; readonly stowed: 'back'; readonly ready: 'front' }
  /**
   * Its safety (key B). At the rear of the trigger guard, a button through it, pushed by the trigger finger; on top of the rear of the receiver, one that slides back to safe and ahead to fire, under the
   * thumb of the hand on the grip. The model says where on the gun it is and how far it goes (`ModelParts.safetyButton`).
   */
  readonly safety: { readonly button: 'rear_of_trigger_guard'; readonly finger: 'index' } | { readonly button: 'top_of_receiver'; readonly finger: 'thumb' }
  /**
   * The blow with the butt (key G), both hands staying on the gun: seconds, whole; when the butt is drawn (`raised`), when it lands and when it leaves what it met (`off`), seconds into it; the speed it lands
   * with, m/s. CHOSEN moments and an estimated speed.
   */
  readonly butt: { readonly seconds: number; readonly raised: number; readonly lands: number; readonly off: number; readonly speed: number }
}

export interface PumpGunDef extends LongGunBase {
  /** The action: the forend is pulled back and pushed forward after each shot, carrying the bolt with it. */
  readonly mechanism: 'pump'
  /** A tube under the barrel, one round at a time through the port under the receiver. */
  readonly feed: 'tube'
  /** How rounds go in: into the tube one by one, pressed against the carrier under the receiver; a single round with the chamber empty, by the ejection port of the open action. */
  readonly loading: { readonly tube: 'under_receiver'; readonly chamber: 'ejection_port' }
  /**
   * Seeing whether a round is in the chamber (key Z): the action is unlocked and the forend eased back just enough to see brass in the ejection port, then pushed home; the
   * finger stays off the trigger. Never by the muzzle.
   */
  readonly check: {
    readonly through: 'ejection_port'
    /** Share of the whole stroke the forend comes back: the round in the chamber is seen and stays in the gun. */
    readonly open: number
    /** What frees the forend of a cocked gun, on the left of the trigger guard, pressed by a finger of the hand on the grip: before the guard, or right behind it (`ModelParts.actionRelease`). */
    readonly release: 'front_of_trigger_guard' | 'rear_of_trigger_guard'
  }
}

/** One variant a mechanism, told apart by `mechanism`: a self-loader, a break action or a lever comes in as another one, with what its hands do instead of the forend's stroke. */
export type LongGunDef = PumpGunDef

/** Remington's owner's manual of the Model 870, form RD 7058 (safety p. 7, action bar lock p. 8, loading p. 10-11). */
const MANUAL_870 = 'https://www.rem870.com/remington_model_870_manual.pdf'
/** Mossberg's owner's manual of the 500 and 590 (safety p. 5, action lock lever p. 6, capacity p. 8, loading p. 8-9). It does not say which finger works them. */
const MANUAL_MOSSBERG = 'https://resources.mossberg.com/hubfs/manuals/103855-Pump-Action-Firearms-002.pdf'
/** CBC's owner's manual of the Pump Military 3.0 (safety and forend lock p. 6, loading p. 7-8, measures and capacity p. 26). */
const MANUAL_CBC = 'https://cbc.com.br/wp-content/uploads/2023/10/020.0049-Manual-Pump-Military-3.pdf'

/** What the pump guns fed by a tube share: the same action and the same port, handled alike. */
const TUBE_PUMP = {
  mechanism: 'pump',
  hands: 2,
  feed: 'tube',
  loading: { tube: 'under_receiver', chamber: 'ejection_port' },
  inspect: { sides: ['ejection', 'loading'] },
  carry: { sling: true, stowed: 'back', ready: 'front' },
  butt: { seconds: 1.05, raised: 0.34, lands: 0.5, off: 0.57, speed: 5 },
} as const
const CROSS_BUTTON = { button: 'rear_of_trigger_guard', finger: 'index' } as const
const TOP_BUTTON = { button: 'top_of_receiver', finger: 'thumb' } as const

export const LONG_GUNS: Readonly<Record<string, LongGunDef>> = {
  remington_870: {
    ...TUBE_PUMP,
    // the manual's tube takes four 2 3/4 in shells; the arsenal's six is a longer tube not read anywhere. It states no measures.
    sources: { mechanism: MANUAL_870, feed: MANUAL_870, loading: MANUAL_870, safety: MANUAL_870, release: MANUAL_870, capacity: null, dimensions: null },
    check: { through: 'ejection_port', open: 0.3, release: 'front_of_trigger_guard' },
    safety: CROSS_BUTTON,
  },
  mossberg_500: {
    ...TUBE_PUMP,
    // the manual states no measures
    sources: { mechanism: MANUAL_MOSSBERG, feed: MANUAL_MOSSBERG, loading: MANUAL_MOSSBERG, safety: MANUAL_MOSSBERG, release: MANUAL_MOSSBERG, capacity: MANUAL_MOSSBERG, dimensions: null },
    check: { through: 'ejection_port', open: 0.3, release: 'rear_of_trigger_guard' },
    safety: TOP_BUTTON,
  },
  mossberg_590: {
    ...TUBE_PUMP,
    // the manual gives six in all; the arsenal's eight in the tube is the 20 in gun, not read in an open page
    sources: { mechanism: MANUAL_MOSSBERG, feed: MANUAL_MOSSBERG, loading: MANUAL_MOSSBERG, safety: MANUAL_MOSSBERG, release: MANUAL_MOSSBERG, capacity: null, dimensions: null },
    check: { through: 'ejection_port', open: 0.3, release: 'rear_of_trigger_guard' },
    safety: TOP_BUTTON,
  },
  cbc_pump_military_3_0: {
    ...TUBE_PUMP,
    sources: { mechanism: MANUAL_CBC, feed: MANUAL_CBC, loading: MANUAL_CBC, safety: MANUAL_CBC, release: MANUAL_CBC, capacity: MANUAL_CBC, dimensions: MANUAL_CBC },
    check: { through: 'ejection_port', open: 0.3, release: 'front_of_trigger_guard' },
    safety: CROSS_BUTTON,
  },
}

export const longGunOf = (weapon: string): LongGunDef | null => LONG_GUNS[weapon] ?? null

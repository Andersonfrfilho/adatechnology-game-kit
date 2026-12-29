/**
 * The contract of each long gun the mannequin's hands operate (`CLAUDE.md` §19): how its action is worked and how it is fed. Read by the hands (`game-weapons-three`) and by the rule.
 * A gun not here is only held and fired. Each fact says where it was read (`sources`); capacity and measures are the arsenal's (`firearms.json`), never repeated here.
 */
/** What has to be read somewhere before it counts as true. */
export type LongGunFact = 'mechanism' | 'feed' | 'loading' | 'safety' | 'release' | 'capacity' | 'dimensions'

export interface LongGunDef {
  /** The action: the forend is pulled back and pushed forward after each shot, carrying the bolt with it. */
  readonly mechanism: 'pump'
  /** A tube under the barrel, one round at a time through the port under the receiver. */
  readonly feed: 'tube'
  /** How rounds go in: into the tube one by one, pressed against the carrier under the receiver; a single round with the chamber empty, by the ejection port of the open action. */
  readonly loading: { readonly tube: 'under_receiver'; readonly chamber: 'ejection_port' }
  /** Where each fact was read; null: pending, not read in a manual or a maker's page. */
  readonly sources: Readonly<Record<LongGunFact, string | null>>
  /** Looking the gun over (key N): both hands keep it, muzzle away from the body and from people, the receiver turned to the eyes on one side and then on the other. */
  readonly inspect: { readonly sides: readonly ('ejection' | 'loading')[] }
  /**
   * Seeing whether a round is in the chamber (key Z): the action is unlocked and the forend eased back just enough to see brass in the ejection port, then pushed home; the
   * finger stays off the trigger. Never by the muzzle.
   */
  readonly check: {
    readonly through: 'ejection_port'
    /** Share of the whole stroke the forend comes back: the round in the chamber is seen and stays in the gun. */
    readonly open: number
    /** The button that frees the forend of a cocked gun, pressed by the trigger hand's finger. */
    readonly release: 'front_of_trigger_guard'
  }
  /** Putting it away and bringing it back (key J): it hangs from its own sling, which stays on the gun. `back`: across the back; `front`: hanging before the chest, the hands free. */
  readonly carry: { readonly sling: true; readonly stowed: 'back'; readonly ready: 'front' }
  /** Its safety (key B): a button through the receiver at the rear of the trigger guard, pushed by the trigger finger. */
  readonly safety: { readonly button: 'rear_of_trigger_guard'; readonly finger: 'index' }
  /**
   * The blow with the butt (key G), both hands staying on the gun: seconds, whole; when the butt is drawn (`raised`), when it lands and when it leaves what it met (`off`), seconds into it; the speed it lands
   * with, m/s. CHOSEN moments and an estimated speed.
   */
  readonly butt: { readonly seconds: number; readonly raised: number; readonly lands: number; readonly off: number; readonly speed: number }
}

/** Remington's owner's manual of the Model 870, form RD 7058 (safety p. 7, action bar lock p. 8, loading p. 10-11). */
const MANUAL_870 = 'https://www.rem870.com/remington_model_870_manual.pdf'

export const LONG_GUNS: Readonly<Record<string, LongGunDef>> = {
  remington_870: {
    mechanism: 'pump',
    feed: 'tube',
    loading: { tube: 'under_receiver', chamber: 'ejection_port' },
    // the manual's tube takes four 2 3/4 in shells; the arsenal's six is a longer tube not read anywhere. It states no measures.
    sources: { mechanism: MANUAL_870, feed: MANUAL_870, loading: MANUAL_870, safety: MANUAL_870, release: MANUAL_870, capacity: null, dimensions: null },
    inspect: { sides: ['ejection', 'loading'] },
    check: { through: 'ejection_port', open: 0.3, release: 'front_of_trigger_guard' },
    carry: { sling: true, stowed: 'back', ready: 'front' },
    safety: { button: 'rear_of_trigger_guard', finger: 'index' },
    butt: { seconds: 1.05, raised: 0.34, lands: 0.5, off: 0.57, speed: 5 },
  },
}

export const longGunOf = (weapon: string): LongGunDef | null => LONG_GUNS[weapon] ?? null

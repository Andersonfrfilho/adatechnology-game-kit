import { barrelMassOf, decayHeat } from './heat'
import { isReloadable } from './reload'
import { magazineGunOf } from './magazine-gun-of'
import type { Magazine, MagazineBelt, OldMagazine } from './magazine-belt'
import { magazineSpecOf } from './magazines'
import { CHANGES_MAGAZINES, KEEPS_CHAMBERED } from './reload-stages'
import { defaultMeleeHands } from './melee-grip'
import { createRng } from './rng'
import type { FirearmAction, AmmoDef, AmmoKind, AmmoQualityDef, CaliberDef, ConditionDef, ExplosiveDef, FaultId, FireMode, ReloadKind, TriggerResult, Vec3, WeaponAction, WeaponDef, WeaponEvent, WeaponPhase, WeaponRules } from './types'
import { EPS, FAULT_RNG_SALT, FUSE_RNG_SALT, findById } from './weapon-shared'
import type { Scheduled, WeaponStateInit } from './weapon-shared'

const DEFAULT_THROWABLES = 3

/** State and clock of one weapon: ammunition, phases, scheduled events and reload settling. Commands and firing are layered on top. */
export abstract class WeaponCore {
  readonly def: WeaponDef
  readonly caliber: CaliberDef | null
  reserve: number
  oldMagazine: OldMagazine = 'keep'
  protected belt: MagazineBelt | null = null
  protected inGun: Magazine | null = null
  mode: FireMode
  protected _ammo: number
  protected _capacity: number
  /** What the weapon does now: the numbers of the def with the effects of the accessories on it (the def's own action when there are none). */
  protected action: WeaponAction
  protected readonly rng: () => number
  protected readonly initialReserve: number
  protected readonly rules: WeaponRules
  protected readonly faultRng: () => number
  protected readonly fuseRng: () => number
  /** Metres of safety fuse set by the host; replaces the `fuseLength` of the explosive. */
  protected fuseLengthOverride: number | undefined
  protected readonly explosive: ExplosiveDef | null

  protected clock = 0
  /** Time already advanced by the other of update / trigger in the same frame (so calling both does not count `dt` twice). */
  protected pend: { src: 'update' | 'trigger'; amt: number } | null = null
  protected readyAt = 0
  /** The hands a melee weapon is swung in. */
  protected _hands: 1 | 2
  protected latched = false
  /**
   * A throwable whose pin is pulled: the clock its fuse starts at, its whole fuse and the aim of the last frame it was held. One lit by hand starts its fuse when it catches (`start`
   * after the lighting, `lit` false until then).
   */
  protected cook: { readonly start: number; readonly fuse: number; lit: boolean; origin: Vec3; direction: Vec3 } | null = null

  /** How many times slower than the weapon's own what takes a hand to the belt goes, a reload or an accessory put on: what holds the weapon says it (lying on the belly, hurt); 1 is its own. A tube takes it anew at every round. */
  beltPace = 1
  protected _reloading = false
  /** An empty tube is being filled, or was and was left: what is in it is not in the chamber until the action is worked. */
  protected _unchambered = false
  /** The reload under way is only the stroke the tube was owed. */
  protected _chambering = false
  protected reloadEnd = 0
  /** Seconds per round while a one-by-one reload runs; null when the magazine goes in at once. */
  protected loadStep: number | null = null
  /** The `beltPace` that is planned at. */
  protected loadPace = 1
  /** Seconds of the action worked after the last round of an empty tube. */
  protected reloadTail = 0
  protected _locked = false
  /** The bolt was left behind by hand, in the notch of its handle (`holdOpen`). */
  protected _heldOpen = false
  protected reloadKind: ReloadKind = 'tactical'
  protected drawEnd = 0
  protected _phase: WeaponPhase | null = null
  protected _fault: FaultId | null = null
  protected _clearing = false
  protected _safety: boolean
  protected _hammerCocked = false
  /** A double-action pull on its way to the shot (`trigger` answered `pulling`), with the aim the shot will leave along and the seconds it takes. */
  protected pull: { readonly due: number; readonly seconds: number; origin: Vec3; direction: Vec3; readonly source: string | undefined } | null = null
  /** What that pull did, until the host takes it (`followPull`). */
  protected pullDone: TriggerResult | null = null
  protected _heat = 0
  protected _condition: ConditionDef
  protected _ammoQuality: AmmoQualityDef
  /** Kind of round loaded; undefined = the calibre's own. */
  protected _ammoKind: AmmoKind | undefined
  protected readonly ammoTable: ReadonlyMap<string, AmmoDef> | undefined
  /** Times of the shots that still count for the noise of a burst. */
  protected recentShots: number[] = []
  protected events: WeaponEvent[] = []
  protected scheduled: Scheduled[] = []

  /** Degrees an arm that shakes adds to the spread (`WeaponStance`). */
  protected unsteadyDeg = 0
  /** Bloom degrees at `extraClock`. */
  protected extra = 0
  protected extraClock = 0

  constructor(init: WeaponStateInit) {
    this.def = init.def
    this.caliber = init.caliber
    this.action = init.def.action
    this._hands = defaultMeleeHands(init.def.id)
    this.rules = init.rules
    this.rng = createRng(init.seed)
    this.faultRng = createRng((init.seed ^ FAULT_RNG_SALT) >>> 0)
    this.fuseRng = createRng((init.seed ^ FUSE_RNG_SALT) >>> 0)
    this.explosive = init.explosive ?? null
    this.ammoTable = init.ammo
    this._ammoKind = init.ammoKind ?? (init.snapshot?.ammoKind as AmmoKind | undefined)
    this._safety = init.rules.startSafe
    this._condition = findById(init.rules.conditions, init.condition ?? init.rules.defaultCondition, 'condition')
    this._ammoQuality = findById(init.rules.ammoQualities, init.ammoQuality ?? init.rules.defaultAmmoQuality, 'ammo quality')
    const a = this.action
    this.mode = a.kind === 'firearm' ? a.modes[0] ?? 'single' : 'single'
    switch (a.kind) {
      case 'firearm':
      case 'launcher':
        this._capacity = a.magazine
        break
      case 'flame':
      case 'heat':
        this._capacity = a.fuel
        break
      case 'extinguisher':
        this._capacity = a.charge
        break
      case 'throwable':
        this._capacity = a.count ?? DEFAULT_THROWABLES
        break
      default:
        this._capacity = 0
    }
    this._ammo = this._capacity
    this.initialReserve = init.reserve ?? (isReloadable(a) ? a.magazine * 3 : 0)
    this.reserve = this.initialReserve
  }

  get ammo(): number {
    return this._ammo
  }
  get capacity(): number {
    return this._capacity
  }
  /** True while a throwable's pin is pulled and the trigger is held. */
  get cooking(): boolean {
    return this.cook !== null
  }
  get reloading(): boolean {
    return this._reloading
  }
  /** A round is in the chamber: false with the weapon empty, with a tube loaded whose stroke is still owed, and in a gun that fires from an open bolt. */
  get chambered(): boolean {
    return this._ammo > 0 && !this._unchambered && magazineGunOf(this.def.id)?.bolt !== 'open'
  }

  get locked(): boolean {
    return this._locked
  }
  get phase(): WeaponPhase | null {
    const phase = this._phase
    return phase && this.clock < phase.end - EPS ? phase : null
  }
  get fault(): FaultId | null {
    return this._fault
  }
  get clearing(): boolean {
    return this._clearing
  }
  get hands(): 1 | 2 {
    return this._hands
  }

  get safety(): boolean {
    return this._safety
  }
  /** Whether the hammer is thumbed back for a single-action shot (a revolver only). */
  get hammerCocked(): boolean {
    return this._hammerCocked
  }
  /** How far a double-action pull has gone, 0 to 1 at the shot; null when the trigger has nothing on its way. */
  get pulling(): number | null {
    const pull = this.pull
    return pull ? Math.min(1, Math.max(0, 1 - (pull.due - this.clock) / pull.seconds)) : null
  }
  /** Loses the pull on its way, and what it did that nobody took: the gun left the hand (put away, dropped, taken) or is at other work. */
  dropPull(): void {
    this.pull = null
    this.pullDone = null
    this.scheduled = this.scheduled.filter((item) => item.tag !== 'pull')
  }
  /** Kg of steel that heat up with the shots. */
  protected get barrelMass(): number {
    return barrelMassOf(this.def, this.rules.heat)
  }
  get heat(): number {
    return this._heat
  }
  get heatLevel(): number {
    return Math.min(1, this._heat / this.rules.heat.displayMax)
  }
  get condition(): string {
    return this._condition.id
  }
  get ammoKind(): AmmoKind | undefined {
    return this._ammoKind ?? this.caliber?.kind
  }
  get ammoQuality(): string {
    return this._ammoQuality.id
  }
  get spread(): number {
    if (this.action.kind !== 'firearm') return 0
    return this.action.spreadDeg + this.extraAt(this.clock) + this.unsteadyDeg
  }

  protected extraAt(t: number): number {
    if (this.action.kind !== 'firearm') return 0
    const rec = this.action.recoveryDegPerS ?? 4
    return Math.max(0, this.extra - rec * Math.max(0, t - this.extraClock))
  }

  // --- time -----------------------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    const d = Math.max(0, dt)
    let eff = d
    if (this.pend && this.pend.src === 'trigger') {
      eff = Math.max(0, d - this.pend.amt)
      this.pend = null
    } else {
      this.pend = { src: 'update', amt: d }
    }
    this.advance(eff)
    this.settle(this.clock)
  }

  protected emit(event: WeaponEvent): void {
    this.events.push(event)
  }

  protected schedule(item: Scheduled): void {
    const index = this.scheduled.findIndex((other) => other.at > item.at)
    if (index < 0) this.scheduled.push(item)
    else this.scheduled.splice(index, 0, item)
  }

  drain(): WeaponEvent[] {
    const drained = this.events.sort((a, b) => a.at - b.at)
    this.events = []
    return drained
  }

  protected advance(seconds: number): void {
    if (seconds <= 0) return
    this._heat = decayHeat(this._heat, seconds, this.barrelMass, this.rules.heat)
    this.clock += seconds
  }

  /** Complete what falls at or before `t`: scheduled events and the reload steps. */
  protected settle(t: number): void {
    while (this.scheduled[0] && this.scheduled[0].at <= t + EPS) {
      const item = this.scheduled.shift() as Scheduled
      item.apply?.()
      if (item.event) this.emit(item.event)
    }
    const a = this.action
    if (!isReloadable(a)) return
    while (this._reloading && this.reloadEnd <= t + EPS) {
      const doneAt = this.reloadEnd
      if (this.loadStep !== null) {
        if (this.reserve > 0 && this._ammo < this._capacity) {
          this._ammo += 1
          this.reserve -= 1
          this.emit({ type: 'feed', at: doneAt })
        }
        if (this._ammo >= this._capacity || this.reserve <= 0) {
          // an empty tube: the action is worked after the last round, then the reload is over
          this.loadStep = null
          if (this.reloadTail > 0) {
            this.reloadEnd = doneAt + this.reloadTail
            this.reloadTail = 0
          } else this.finishReload(doneAt)
        } else {
          // a revolver is loaded in one motion, planned whole as it begins
          if (a.family !== 'revolver') this.repace(doneAt)
          this.reloadEnd += this.loadStep
        }
      } else if (this._chambering) {
        // only the stroke was owed: nothing goes in
        this.finishReload(doneAt)
      } else if (this.reloadKind === 'in_hand') {
        // the round the hand held: in, the reserve untouched
        this._ammo = Math.min(this._capacity, this._ammo + 1)
        this.finishReload(doneAt)
      } else {
        this.fillFrom(doneAt)
        this.finishReload(doneAt)
      }
    }
  }

  /** The rounds still to go in, and what comes after them, at the pace of the body now: it lay down, or got up, since the one that went in at `at` was begun. */
  private repace(at: number): void {
    const times = this.beltPace / this.loadPace
    if (times === 1 || this.loadStep === null) return
    this.loadPace = this.beltPace
    this.loadStep *= times
    this.reloadTail *= times
    const moved = (then: number): number => at + (then - at) * times
    if (this._phase) this._phase = { ...this._phase, end: moved(this._phase.end) }
    this.scheduled = this.scheduled
      .map((item) => (item.tag === 'reload' ? { ...item, at: moved(item.at), ...(item.event ? { event: { ...item.event, at: moved(item.event.at) } } : {}) } : item))
      .sort((a, b) => a.at - b.at)
  }

  /** Rounds in the chamber that stay there while the magazine is out. */
  protected inChamber(): number {
    return this.roomFor(this._ammo) - this._capacity
  }

  /** The magazine in the gun as it is now; null: none, or its magazines are not counted one by one. */
  get magazine(): Magazine | null {
    return this.inGun && { ...this.inGun, rounds: Math.max(0, this._ammo - this.inChamber()) }
  }

  /** From now on its magazines are those of `belt`, each with its number, and `reserve` is the rounds in them; null: loose rounds again. The one in the gun gets a number too. Only a gun that changes magazines. */
  carry(belt: MagazineBelt | null): boolean {
    const a = this.action
    if (belt && (a.kind !== 'firearm' || !a.family || !CHANGES_MAGAZINES.has(a.family) || this._reloading)) return false
    this.belt = belt
    const spec = this.caliber ? magazineSpecOf([this.def.id], this.caliber, this._capacity) : { fits: [this.def.id], capacity: this._capacity }
    // a gun restored from a snapshot has its magazine, number and all
    this.inGun = belt && belt.number({ ...spec, ...this.inGun, rounds: Math.max(0, this._ammo - this.inChamber()) })
    this.countBelt()
    return true
  }

  protected countBelt(): void {
    if (this.belt) this.reserve = this.belt.carried.reduce((sum, { rounds, fits }) => sum + (fits.includes(this.def.id) ? rounds : 0), 0)
  }

  /** The magazine in the gun comes out: on the belt or on the ground, with what is left in it. */
  protected takeOut(at: number): void {
    const old = this.magazine
    this._ammo = this.inChamber()
    this.inGun = null
    if (!old || !this.belt) return
    const to = this.oldMagazine === 'keep' && old.rounds > 0 ? 'belt' : 'ground'
    if (to === 'belt') this.belt.put(old)
    this.emit({ type: 'magazine_out', magazine: old, to, at })
  }

  /** The reload puts its rounds in: loose ones from the reserve, or the next magazine of the belt in the place of the one in the gun. */
  protected fillFrom(at: number): void {
    if (!this.belt) {
      const take = Math.min(this.roomFor(this._ammo) - this._ammo, this.reserve)
      this._ammo += take
      this.reserve -= take
      return
    }
    // chosen before the old one is back on the belt, or it could be the fullest there
    const next = this.belt.next(this.def.id)
    if (next) {
      this.belt.take(next.number)
      this.takeOut(at)
      this.inGun = next
      this._capacity = next.capacity
      this._ammo += next.rounds
    }
    this.countBelt()
  }

  /** The slide or the bolt stays behind after the last round: every pistol's, and a long gun's whose contract says so. */
  protected staysOpen(action: FirearmAction): boolean {
    return action.family === 'pistol' || magazineGunOf(this.def.id)?.holdsOpen === true
  }

  /** The most rounds in it with `loaded` in it now: its magazine, and the one in the chamber where that stays in it. */
  protected roomFor(loaded: number): number {
    const { action } = this
    const isKept = action.kind === 'firearm' && action.family !== undefined && (KEEPS_CHAMBERED.has(action.family) || magazineGunOf(this.def.id)?.bolt === 'closed') && !this._heldOpen
    return this._capacity + (loaded > 0 && isKept ? 1 : 0)
  }

  protected finishReload(at: number): void {
    this._reloading = false
    // a round put in from the hand does not work the action
    if (this.reloadKind !== 'in_hand') this._unchambered = false
    this._chambering = false
    this._locked = this._heldOpen = false
    this.emit({ type: 'reload', phase: 'end', kind: this.reloadKind, at })
  }

  protected stopReload(at: number): void {
    this._reloading = false
    this._phase = null
    this.scheduled = this.scheduled.filter((item) => item.tag !== 'reload')
    this.emit({ type: 'reload', phase: 'end', kind: this.reloadKind, at })
  }

  release(): void {
    this.latched = false
  }
}

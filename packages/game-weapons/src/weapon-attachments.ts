import type { AttachmentDef, AttachmentId, FittedAttachment, MountKind, StockState, WeaponSnapshot } from './attachment-types'
import { isToggled, resolveLoadout } from './attachment-effects'
import type { Loadout } from './attachment-effects'
import { canFit, canInstallWith } from './attachments'
import type { CanFit } from './attachments'
import { createRng } from './rng'
import type { FitOptions, FitResult, ReloadRequest, WeaponEvent, WeaponState, WeaponStance } from './types'
import { WeaponCommands } from './weapon-commands'
import { BREAK_RNG_SALT, EPS, UNDERBARREL_SEED_SALT } from './weapon-shared'
import type { WeaponStateInit } from './weapon-shared'

const NO_ATTACHMENTS: ReadonlyMap<AttachmentId, AttachmentDef> = new Map()

const copyOf = (part: FittedAttachment): FittedAttachment => ({ ...part })

/** What is on the weapon: fitting and removing accessories, the stock, how it is held, and the numbers all of that changes. */
export abstract class WeaponAttachments extends WeaponCommands {
  protected fitted: FittedAttachment[]
  protected load: Loadout
  protected stockState: StockState = 'extended'
  protected aiming = false
  protected supportedStance = false
  /** In one hand with another weapon in the other (`rules.dualWield`). */
  protected dualStance = false
  protected loneStance = false
  /** Magazine changes so far: a dual coupler makes every second one fast. */
  protected reloadCount = 0
  protected readonly catalogue: ReadonlyMap<AttachmentId, AttachmentDef>
  protected readonly isCompatible: WeaponStateInit['isCompatible']
  protected readonly breakRng: () => number
  protected under: WeaponState | null = null
  /** The accessory the launcher state belongs to. */
  private underOwner: AttachmentId | null = null
  /** Launchers whose accessory is off the weapon, by accessory id, with the clock they were put away at: the same accessory brings its own rounds back (grenades are conserved). */
  private readonly shelvedLaunchers = new Map<AttachmentId, { readonly state: WeaponState; readonly at: number }>()
  protected underActive = false
  /** Seconds the weapon has run since the launcher under the barrel was last brought up to its clock (it idles while the rifle is in use). */
  protected underBehind = 0
  private readonly makeUnderbarrel: WeaponStateInit['makeUnderbarrel']
  private readonly seed: number

  constructor(init: WeaponStateInit) {
    super(init)
    this.catalogue = init.attachments ?? NO_ATTACHMENTS
    this.isCompatible = init.isCompatible
    this.makeUnderbarrel = init.makeUnderbarrel
    this.seed = init.seed
    this.breakRng = createRng((init.seed ^ BREAK_RNG_SALT) >>> 0)
    this.fitted = (init.snapshot?.attachments ?? init.def.fitted ?? []).map(copyOf)
    if (init.snapshot) this.stockState = init.snapshot.stock
    this.fitted = this.fitted.map((part) => (part.shotsLeft === undefined ? this.withDurability(part) : part))
    this.load = this.resolve()
    this.applyLoad()
    this.syncUnderbarrel(init.snapshot?.underbarrel)
    if (init.snapshot) this.applySnapshot(init.snapshot)
  }

  get underbarrel(): WeaponState | null {
    return this.under
  }
  get underbarrelActive(): boolean {
    return this.underActive
  }

  get attachments(): readonly FittedAttachment[] {
    return this.fitted.map(copyOf)
  }
  get mass(): number {
    return this.load.mass
  }
  get aimSeconds(): number {
    return this.load.aimSeconds
  }
  get suppressed(): boolean {
    return this.load.suppressed
  }
  get stock(): StockState {
    return this.stockState
  }

  private resolve(): Loadout {
    const supported = this.supportedStance
    return resolveLoadout(this.def, this.fitted, this.catalogue, { aiming: this.aiming, supported, stock: this.stockState, caliber: this.caliber, rules: this.rules, dualWield: this.dualStance, oneHanded: this.loneStance })
  }

  /** Takes the numbers of the accessories on the weapon: the action, the capacity (what no longer fits goes back to the reserve) and the draw time. */
  protected applyLoad(): void {
    this.load = this.resolve()
    this.action = this.load.action
    // counted one by one, it holds what the magazine in it holds
    if (this.belt) return
    const capacity = this.action.kind === 'firearm' ? this.action.magazine : this._capacity
    if (capacity === this._capacity) return
    this._capacity = capacity
    const most = this.roomFor(this._ammo)
    if (this._ammo <= most) return
    this.reserve += this._ammo - most
    this._ammo = most
  }

  /** Makes the launcher state when a fitted accessory is one; when it comes off the state is kept for that accessory, and a re-fit gets it back as it was. */
  private syncUnderbarrel(snapshot?: WeaponSnapshot): void {
    const owner = this.fitted.find((part) => this.catalogue.get(part.id)?.launcher !== undefined)
    const launcher = owner ? this.catalogue.get(owner.id)?.launcher : undefined
    if (!owner || launcher === undefined || !this.makeUnderbarrel) {
      this.shelveUnderbarrel()
      this.underActive = false
      return
    }
    if (this.underOwner === owner.id) return
    this.shelveUnderbarrel()
    const kept = this.shelvedLaunchers.get(owner.id)
    this.shelvedLaunchers.delete(owner.id)
    this.under = kept?.state ?? this.makeUnderbarrel(launcher, (this.seed ^ UNDERBARREL_SEED_SALT) >>> 0, snapshot)
    this.underOwner = owner.id
    this.underBehind = this.clock - (kept?.at ?? 0)
    this.flushUnderbarrel()
  }

  private shelveUnderbarrel(): void {
    if (this.under && this.underOwner !== null) this.shelvedLaunchers.set(this.underOwner, { state: this.under, at: this.clock })
    this.under = null
    this.underOwner = null
  }

  /** Brings the idle launcher up to the clock of the weapon (its phases and events keep the same time). */
  private flushUnderbarrel(): void {
    if (!this.under) return
    if (this.underBehind > 0) {
      this.under.update(this.underBehind)
      this.under.update(0)
    }
    this.underBehind = 0
  }

  protected advance(seconds: number): void {
    super.advance(seconds)
    if (!this.underActive) this.underBehind += Math.max(0, seconds)
  }

  update(dt: number): void {
    super.update(dt)
    if (this.underActive) this.under?.update(dt)
  }

  drain(): WeaponEvent[] {
    const own = super.drain()
    const launcher = this.under?.drain() ?? []
    return launcher.length === 0 ? own : [...own, ...launcher].sort((a, b) => a.at - b.at)
  }

  refill(): void {
    super.refill()
    this.under?.refill()
  }

  useUnderbarrel(on: boolean): boolean {
    if (!this.under || on === this.underActive || this.isWorking() || this._reloading || this.under.reloading) return false
    const seconds = this.rules.attachments.switchSeconds
    this.emit({ type: 'underbarrel', on, at: this.clock })
    const apply = (): void => {
      if (on) this.flushUnderbarrel()
      this.underActive = on
    }
    if (seconds <= EPS) {
      apply()
      return true
    }
    this._phase = { id: 'switch', start: this.clock, end: this.clock + seconds }
    this.schedule({ at: this.clock + seconds, apply })
    return true
  }

  /** The weapon is busy fitting, folding or switching: nothing else answers. */
  protected workGate(): boolean {
    return this.isWorking()
  }

  private applySnapshot(snapshot: WeaponSnapshot): void {
    this.inGun = snapshot.magazine ?? null
    if (this.inGun) this._capacity = this.inGun.capacity
    this._ammo = Math.min(snapshot.ammo, this.roomFor(snapshot.ammo))
    this.reserve = snapshot.reserve
    this.mode = snapshot.mode
    this._unchambered = snapshot.unchambered ?? false
  }

  private withDurability(part: FittedAttachment): FittedAttachment {
    const shots = this.catalogue.get(part.id)?.durability?.shots
    if (!shots) return part
    return { ...part, shotsLeft: shots[0] + Math.floor(this.breakRng() * (shots[1] - shots[0] + 1)) }
  }

  protected isWorking(): boolean {
    const phase = this.phase
    return phase !== null && (phase.id === 'fit' || phase.id === 'stock' || phase.id === 'switch')
  }

  protected drawDuration(): number {
    return super.drawDuration() * this.load.drawFactor
  }

  canFit(id: AttachmentId, mount?: MountKind): CanFit {
    const attachment = this.catalogue.get(id)
    if (!attachment) return { ok: false, reason: 'no_mount' }
    return canFit(this.def, attachment, this.fitted, { caliber: this.caliber, catalogue: this.catalogue, isCompatible: this.isCompatible }, mount)
  }

  /** Starts the work: the phase and the event now, the change when the phase ends. */
  private startWork(action: 'fit' | 'remove', attachment: AttachmentDef, mount: MountKind, apply: () => void): FitResult {
    const seconds = this.rules.attachments.fitSeconds[attachment.install] * this.beltPace
    this.emit({ type: 'attachment', action, id: attachment.id, mount, at: this.clock })
    if (seconds <= EPS) {
      apply()
      return { ok: true, seconds: 0 }
    }
    this._phase = { id: 'fit', start: this.clock, end: this.clock + seconds }
    this.schedule({ at: this.clock + seconds, apply })
    return { ok: true, seconds }
  }

  fit(id: AttachmentId, options: FitOptions = {}): FitResult {
    const attachment = this.catalogue.get(id)
    if (!attachment) return { ok: false, reason: 'unknown' }
    if (this.isWorking() || this._reloading) return { ok: false, reason: 'busy' }
    if (!canInstallWith(options.install ?? 'field', attachment.install)) return { ok: false, reason: 'install' }
    const check = canFit(this.def, attachment, this.fitted, { caliber: this.caliber, catalogue: this.catalogue, isCompatible: this.isCompatible }, options.mount)
    if (!check.ok) return check
    return this.startWork('fit', attachment, check.mount, () => {
      this.fitted.push(this.withDurability({ id, mount: check.mount, ...(attachment.optic?.switched ? { on: true } : {}) }))
      this.applyLoad()
      this.syncUnderbarrel()
    })
  }

  remove(id: AttachmentId, options: FitOptions = {}): FitResult {
    const part = this.fitted.find((candidate) => candidate.id === id)
    const attachment = this.catalogue.get(id)
    if (!part || !attachment) return { ok: false, reason: 'not_fitted' }
    if (part.integral === true || attachment.removable === false) return { ok: false, reason: 'fixed' }
    if (this.isWorking() || this._reloading) return { ok: false, reason: 'busy' }
    if (!canInstallWith(options.install ?? 'field', attachment.install)) return { ok: false, reason: 'install' }
    return this.startWork('remove', attachment, part.mount, () => {
      this.fitted = this.fitted.filter((candidate) => candidate !== part)
      this.applyLoad()
      this.syncUnderbarrel()
    })
  }

  toggle(id: AttachmentId): boolean | null {
    const index = this.fitted.findIndex((part) => part.id === id)
    const def = this.catalogue.get(id)
    const part = this.fitted[index]
    if (!part || !def || !isToggled(def)) return null
    const on = part.on !== true
    // legs come out only over something to stand on
    if (on && def.legs && !this.supportedStance) return null
    this.fitted[index] = { ...part, on }
    this.emit({ type: 'toggle', id, on, at: this.clock })
    this.applyLoad()
    return on
  }

  setStock(state: StockState): boolean {
    const kind = this.def.stock?.kind
    if (kind === undefined || kind === 'fixed' || kind === 'none' || state === this.stockState || this.isWorking() || this._reloading) return false
    const seconds = this.rules.stock.seconds
    this.emit({ type: 'stock', state, kind, at: this.clock })
    const apply = (): void => {
      this.stockState = state
      this.applyLoad()
    }
    if (seconds <= EPS) {
      apply()
      return true
    }
    this._phase = { id: 'stock', start: this.clock, end: this.clock + seconds }
    this.schedule({ at: this.clock + seconds, apply })
    return true
  }

  setStance(stance: WeaponStance): void {
    const aiming = stance.aiming ?? this.aiming
    const supported = stance.supported ?? this.supportedStance
    const dual = stance.dualWield ?? this.dualStance
    const lone = stance.oneHanded ?? this.loneStance
    this.unsteadyDeg = stance.unsteadyDeg ?? this.unsteadyDeg
    // a weapon in each hand is held out, never to the eye
    const aimed = dual ? false : aiming
    if (aimed === this.aiming && supported === this.supportedStance && dual === this.dualStance && lone === this.loneStance) return
    this.aiming = aimed
    this.supportedStance = supported
    this.dualStance = dual
    this.loneStance = lone
    if (!supported) this.foldLegs()
    this.applyLoad()
  }

  /** The legs go back in when what they stood on is gone. */
  private foldLegs(): void {
    this.fitted.forEach((part, index) => {
      if (part.on !== true || !this.catalogue.get(part.id)?.legs) return
      this.fitted[index] = { ...part, on: false }
      this.emit({ type: 'toggle', id: part.id, on: false, at: this.clock })
    })
  }

  snapshot(): WeaponSnapshot {
    const launcher = this.under?.snapshot()
    return {
      id: this.def.id,
      attachments: this.fitted.map(copyOf),
      stock: this.stockState,
      ammo: this._ammo,
      reserve: this.reserve,
      mode: this.mode,
      condition: this._condition.id,
      ammoQuality: this._ammoQuality.id,
      ...(this._ammoKind !== undefined ? { ammoKind: this._ammoKind } : {}),
      ...(this._unchambered ? { unchambered: true } : {}),
      ...(this.magazine ? { magazine: this.magazine } : {}),
      ...(launcher ? { underbarrel: launcher } : {}),
    }
  }

  /** A home-made accessory wears out with the shots: when the drawn number is spent it breaks and comes off. */
  protected wearAttachments(at: number): void {
    if (!this.fitted.some((part) => part.shotsLeft !== undefined)) return
    let broke = false
    this.fitted = this.fitted.flatMap((part) => {
      if (part.shotsLeft === undefined) return [part]
      if (part.shotsLeft > 1) return [{ ...part, shotsLeft: part.shotsLeft - 1 }]
      this.emit({ type: 'attachment', action: 'break', id: part.id, mount: part.mount, at })
      broke = true
      return []
    })
    if (broke) this.applyLoad()
  }

  reload(request: ReloadRequest = 'auto'): boolean {
    if (this.isWorking()) return false
    if (this.underActive && this.under) return this.under.reload(request)
    const base = this.action
    const factor = this.load.secondReloadFactor
    const isFast = factor !== 1 && this.reloadCount % 2 === 1 && base.kind === 'firearm'
    if (isFast && base.kind === 'firearm') this.action = { ...base, reload: base.reload * factor, ...(base.timings ? { timings: { ...base.timings, reload: base.timings.reload * factor, ...(base.timings.reloadEmpty === undefined ? {} : { reloadEmpty: base.timings.reloadEmpty * factor }) } } : {}) }
    const started = super.reload(request)
    this.action = base
    if (started) this.reloadCount += 1
    return started
  }
}


import { ammoId } from './ammo'
import { clearSeconds, drawSeconds } from './fire'
import { handgunOf } from './handguns'
import { hasHandleNotch } from './handle-notch'
import { magazineGunOf } from './magazine-gun-of'
import { canChangeMeleeHands } from './melee-grip'
import { ACTION_DELAY_SECONDS, ACTION_WORK_SECONDS, isReloadable, pacedReload, planChambering, planReload, reloadStages } from './reload'
import { EMPTIES, FILLS, LOADS_THEN_WORKS, RELOAD_STAGES } from './reload-stages'
import type { AmmoKind, FireMode, ReloadRequest, ReloadStageId } from './types'
import { WeaponCore } from './weapon-core'
import { EPS, findById } from './weapon-shared'

/** How much longer a reload is when the old magazine goes back on the belt instead of to the ground: a choice of the game's, no figure was read for it. */
const KEEP_OLD_PACE = 1.35

/** Commands that change the state of a weapon: safety, fault clearing, condition, draw, reload, fire mode and refill. */
export abstract class WeaponCommands extends WeaponCore {
  setHands(hands: 1 | 2): 1 | 2 {
    if (canChangeMeleeHands(this.def.id)) this._hands = hands
    return this._hands
  }

  setSafety(on: boolean): boolean {
    if (!isReloadable(this.action) || on === this._safety) return this._safety
    // a handgun without a lever for it (a Glock, a revolver) has nothing to put on safe
    if (on && handgunOf(this.def.id)?.safety === null) return false
    this._safety = on
    this.emit({ type: 'safety', on, at: this.clock })
    return on
  }

  /** Thumbs the hammer back (single action) or lets it down by hand; only a revolver has a hammer to work, and not while it is busy. Returns whether it is cocked now. */
  setHammer(cocked: boolean): boolean {
    const a = this.action
    if (a.kind !== 'firearm' || a.family !== 'revolver' || this._reloading || this.pull || this._fault || this._clearing || this._safety || this.clock < this.drawEnd - EPS) return this._hammerCocked
    if (cocked === this._hammerCocked) return cocked
    this._hammerCocked = cocked
    this.emit({ type: 'hammer', cocked, at: this.clock })
    return cocked
  }

  /** The action worked by hand with a round in the chamber: it leaves the gun unfired and the next one feeds. False with nothing to throw, or while the weapon is busy. */
  rackByHand(): boolean {
    const a = this.action
    if (a.kind !== 'firearm' || this._ammo <= 0 || this._reloading || this._fault || this._clearing || this.clock < this.drawEnd - EPS) return false
    // an open bolt is already behind: drawing its handle moves nothing and throws nothing
    if (magazineGunOf(this.def.id)?.bolt === 'open') return false
    // left behind in its notch the bolt has nothing to throw: let go, it takes the next round
    if (this._heldOpen) {
      this.holdOpen(false)
      return false
    }
    // nothing chambered: the stroke puts a round there and throws none out
    if (this._unchambered) {
      this._unchambered = false
      return false
    }
    this._ammo -= 1
    this._hammerCocked = false
    if (this._ammo === 0 && this.staysOpen(a)) this._locked = true
    return true
  }

  holdOpen(on: boolean): boolean {
    if (this.action.kind !== 'firearm' || !hasHandleNotch(this.def.id) || this._heldOpen === on) return false
    if (this._reloading || this._fault || this._clearing || this.clock < this.drawEnd - EPS) return false
    this._heldOpen = on
    if (on && this.chambered) this._ammo -= 1
    this._unchambered = on && this._ammo > 0
    this._hammerCocked = false
    this._locked = on
    return true
  }

  clearFault(): boolean {
    const fault = this._fault
    if (!fault || this._clearing) return false
    const endAt = this.clock + clearSeconds(this.action, this.rules)
    this._clearing = true
    this._phase = { id: 'clear', start: this.clock, end: endAt }
    this.emit({ type: 'clear', fault, phase: 'start', at: this.clock })
    const finish = (): void => {
      this._fault = null
      this._clearing = false
      if (fault === 'misfire') this._ammo = Math.max(0, this._ammo - 1) // the dud is ejected
    }
    this.schedule({ at: endAt, event: { type: 'clear', fault, phase: 'end', at: endAt }, apply: finish })
    return true
  }

  setCondition(id: string): void {
    this._condition = findById(this.rules.conditions, id, 'condition')
  }

  setAmmoQuality(id: string): void {
    this._ammoQuality = findById(this.rules.ammoQualities, id, 'ammo quality')
  }

  setAmmoKind(kind: AmmoKind): void {
    const cal = this.caliber
    if (!cal) throw new Error(`game-weapons: "${this.def.id}" has no calibre to load`)
    if (!this.ammoTable?.has(ammoId(cal.id, kind))) throw new Error(`game-weapons: no ammo "${ammoId(cal.id, kind)}" in the table`)
    this._ammoKind = kind
  }

  setFuseLength(metres: number | undefined): void {
    this.fuseLengthOverride = metres
  }

  /** Seconds to put the weapon in hand. */
  protected drawDuration(): number {
    return drawSeconds(this.action, this.rules)
  }

  draw(): void {
    this.dropPull()
    const seconds = this.drawDuration()
    this.drawEnd = this.clock + seconds
    this._phase = { id: 'draw', start: this.clock, end: this.drawEnd }
    this.emit({ type: 'draw', phase: 'start', at: this.clock })
    this.schedule({ at: this.drawEnd, event: { type: 'draw', phase: 'end', at: this.drawEnd } })
  }

  reload(request: ReloadRequest = 'auto'): boolean {
    const a = this.action
    const held = request === 'in_hand'
    if (a.kind === 'throwable') {
      if (this._ammo >= this._capacity || (!held && this.reserve <= 0)) return false
      this._ammo += 1
      if (!held) this.reserve -= 1
      return true
    }
    if (!isReloadable(a) || this._reloading || this._fault || this._clearing || this.clock < this.drawEnd - EPS) return false
    // a round from the hand needs room for it, not a reserve
    if (this.belt) {
      // one with more in it than the one in the gun, or any the player chose
      this.countBelt()
      const next = this.belt.next(this.def.id)
      if (held || !next || (next.rounds <= (this.magazine?.rounds ?? 0) && !this.belt.isChosen(next.number))) return false
    } else if (held ? this._ammo >= this._capacity : (this._ammo >= this._capacity && !this._locked) || this.reserve <= 0) return false
    const asked = planReload(a, this._ammo, this._capacity, this.reserve, request)
    if (a.kind === 'firearm' && a.family && LOADS_THEN_WORKS.has(a.family) && this._ammo === 0 && asked.step !== null) this._unchambered = true
    // topping up a tube that was left unchambered ends with the stroke too
    const owed = this._unchambered && asked.step !== null && asked.tail === 0 ? ACTION_DELAY_SECONDS + ((a.kind === 'firearm' ? a.timings?.cycle : undefined) ?? ACTION_WORK_SECONDS) : 0
    const plan = pacedReload(owed ? { ...asked, total: asked.total + owed, tail: owed } : asked, this.beltPace * (this.keepsOld() ? KEEP_OLD_PACE : 1))
    this.dropPull()
    this._reloading = true
    this._hammerCocked = false
    this.loadStep = plan.step
    this.loadPace = this.beltPace
    this.reloadTail = plan.tail
    this.reloadKind = plan.kind
    this.reloadEnd = this.clock + plan.first
    this._phase = { id: 'reload', start: this.clock, end: this.clock + plan.total }
    this.emit({ type: 'reload', phase: 'start', kind: plan.kind, at: this.clock, ...(plan.step === null ? {} : { rounds: plan.rounds }) })
    const stages = reloadStages(a, plan, this.clock)
    const closing = owed && a.family ? RELOAD_STAGES[a.family].empty.find((entry) => entry.stage !== 'round_in') : undefined
    if (closing) stages.push({ stage: closing.stage, at: this.clock + plan.total - plan.tail + ACTION_DELAY_SECONDS * this.beltPace })
    for (const { stage, at } of stages) this.schedule({ at, tag: 'reload', event: { type: 'reload_stage', stage, at } })
    return true
  }

  /** The change going to start puts the old magazine away: it takes longer. */
  private keepsOld(): boolean {
    return this.belt !== null && this.oldMagazine === 'keep' && (this.magazine?.rounds ?? 0) > 0
  }

  /**
   * The trigger on a tube with rounds in it and none chambered: the loading stops where it is and the action is worked first. A gun left like that and drawn again starts here as an empty reload,
   * with no round fed.
   */
  protected chamber(at: number): void {
    const a = this.action
    if (a.kind !== 'firearm') return
    const { seconds, closesAt, stage } = planChambering(a)
    const wasLoading = this._reloading
    this.scheduled = this.scheduled.filter((item) => item.tag !== 'reload')
    this._reloading = true
    this._hammerCocked = false
    this.loadStep = null
    this.reloadTail = 0
    this._chambering = true
    this.reloadKind = wasLoading ? this.reloadKind : 'empty'
    this.reloadEnd = at + seconds * this.beltPace
    this._phase = { id: 'reload', start: at, end: this.reloadEnd }
    if (!wasLoading) this.emit({ type: 'reload', phase: 'start', kind: this.reloadKind, at })
    if (stage) this.schedule({ at: at + closesAt * this.beltPace, tag: 'reload', event: { type: 'reload_stage', stage, at: at + closesAt * this.beltPace } })
  }

  letGo(): boolean {
    if (!this._reloading) return false
    if (this._chambering) {
      // only the stroke was owed: nothing goes in, and with the action not closed the round is still not in the chamber
      this._unchambered = this.scheduled.some(({ tag, event }) => tag === 'reload' && event?.type === 'reload_stage')
      this._chambering = false
    } else if (this.loadStep === null && this.reloadKind !== 'in_hand') {
      const left = this.scheduled.flatMap(({ tag, event }) => (tag === 'reload' && event?.type === 'reload_stage' ? [event.stage] : []))
      const { action } = this
      const stages = isReloadable(action) && action.family ? RELOAD_STAGES[action.family][this.reloadKind] : []
      const passed = (of: ReadonlySet<ReloadStageId>): boolean => stages.some(({ stage }) => of.has(stage)) && !left.some((stage) => of.has(stage))
      // where the loading is a single step, `round_in` only opens it: the rounds are in once the closing stage has come
      const opensLoading = isReloadable(action) && action.family !== undefined && (action.family === 'bolt' || LOADS_THEN_WORKS.has(action.family))
      const closing = stages.find(({ stage }) => stage !== 'round_in' && stage !== 'bolt_open')?.stage
      if (opensLoading ? closing !== undefined && !left.includes(closing) : passed(FILLS)) {
        this.fillFrom(this.clock)
        this._locked = this._heldOpen = false
      } else if (passed(EMPTIES)) {
        if (this.belt) this.takeOut(this.clock)
        else this._ammo = this.inChamber()
        this.countBelt()
      }
    }
    this.stopReload(this.clock)
    return true
  }

  cycleMode(): FireMode {
    if (this.action.kind !== 'firearm') return this.mode
    const modes = this.action.modes
    const i = modes.indexOf(this.mode)
    this.mode = modes[(i + 1) % modes.length] ?? this.mode
    this.emit({ type: 'mode', mode: this.mode, at: this.clock })
    return this.mode
  }

  refill(): void {
    const empty = this._ammo <= 0
    this._ammo = this._capacity
    this.reserve = this.initialReserve
    this.belt?.refill()
    this.countBelt()
    this._reloading = false
    this._unchambered = false
    this._chambering = false
    this._locked = this._heldOpen = false
    this._fault = null
    this._clearing = false
    this.dropPull()
    this._phase = null
    this.scheduled = []
    this.readyAt = this.clock
    this.latched = false
    this.cook = null
    this.extra = 0
    // a stack of throwables found again with the hand empty: the first is drawn before it can be thrown
    if (empty && this.action.kind === 'throwable' && this._ammo > 0) this.draw()
  }
}

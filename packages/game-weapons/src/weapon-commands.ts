import { ammoId } from './ammo'
import { clearSeconds, drawSeconds } from './fire'
import { handgunOf } from './handguns'
import { canChangeMeleeHands } from './melee-grip'
import { isReloadable, pacedReload, planReload, reloadStages } from './reload'
import { EMPTIES, FILLS, LOADS_THEN_WORKS, RELOAD_STAGES } from './reload-stages'
import type { AmmoKind, FireMode, ReloadRequest, ReloadStageId } from './types'
import { WeaponCore } from './weapon-core'
import { EPS, findById } from './weapon-shared'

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
    if (a.kind !== 'firearm' || a.family !== 'revolver' || this._reloading || this._fault || this._clearing || this._safety || this.clock < this.drawEnd - EPS) return this._hammerCocked
    if (cocked === this._hammerCocked) return cocked
    this._hammerCocked = cocked
    this.emit({ type: 'hammer', cocked, at: this.clock })
    return cocked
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
    if (held ? this._ammo >= this._capacity : (this._ammo >= this._capacity && !this._locked) || this.reserve <= 0) return false
    const plan = pacedReload(planReload(a, this._ammo, this._capacity, this.reserve, request), this.beltPace)
    this._reloading = true
    this._hammerCocked = false
    this.loadStep = plan.step
    this.reloadTail = plan.tail
    this.reloadKind = plan.kind
    this.reloadEnd = this.clock + plan.first
    this._phase = { id: 'reload', start: this.clock, end: this.clock + plan.total }
    this.emit({ type: 'reload', phase: 'start', kind: plan.kind, at: this.clock })
    for (const { stage, at } of reloadStages(a, plan, this.clock)) this.schedule({ at, tag: 'reload', event: { type: 'reload_stage', stage, at } })
    return true
  }

  letGo(): boolean {
    if (!this._reloading) return false
    // round by round, what is in is in
    if (this.loadStep === null && this.reloadKind !== 'in_hand') {
      const left = this.scheduled.flatMap(({ tag, event }) => (tag === 'reload' && event?.type === 'reload_stage' ? [event.stage] : []))
      const { action } = this
      const stages = isReloadable(action) && action.family ? RELOAD_STAGES[action.family][this.reloadKind] : []
      const passed = (of: ReadonlySet<ReloadStageId>): boolean => stages.some(({ stage }) => of.has(stage)) && !left.some((stage) => of.has(stage))
      // where the loading is a single step, `round_in` only opens it: the rounds are in once the closing stage has come
      const opensLoading = isReloadable(action) && action.family !== undefined && (action.family === 'bolt' || LOADS_THEN_WORKS.has(action.family))
      const closing = stages.find(({ stage }) => stage !== 'round_in' && stage !== 'bolt_open')?.stage
      if (opensLoading ? closing !== undefined && !left.includes(closing) : passed(FILLS)) {
        const take = Math.min(this.roomFor(this._ammo) - this._ammo, this.reserve)
        this._ammo += take
        this.reserve -= take
        this._locked = false
      } else if (passed(EMPTIES)) this._ammo = this.roomFor(this._ammo) - this._capacity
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
    this._reloading = false
    this._locked = false
    this._fault = null
    this._clearing = false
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

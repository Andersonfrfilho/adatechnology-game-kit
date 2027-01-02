import { ammoIgnition, resolveLoad } from './ammo'
import { isDudWithoutJam, rollFault } from './faults'
import { manualCycleSeconds, planRounds, weaponNoise, weaponSpeed } from './fire'
import { doubleActionSecondsOf, handgunOf } from './handguns'
import { burstNoise, heatPerRound } from './heat'
import { REVOLVER_CLOSE_SECONDS, REVOLVER_SEATED_SHARE, handBackSeconds } from './reload'
import { normalize, sampleCone } from './rng'
import type { CaliberDef, FaultId, FirearmAction, Shot, TriggerResult, Vec3, WeaponRules } from './types'
import { WeaponAttachments } from './weapon-attachments'
import { BLOOM_CAP, EPS, result } from './weapon-shared'

// frames of one pull follow each other closely; a longer gap means the trigger was let go and the barrels start from rest again
const SPIN_PULL_GAP = 0.1

/** Pulling the trigger of a firearm: rounds, faults, heat, bloom and noise. */
export abstract class WeaponFirearm extends WeaponAttachments {
  /** Semi-style gating: a held trigger that already fired does nothing until `release()` or a new pull (`held` false). */
  private spinSince: number | undefined
  private spinFrameEnd = Number.NEGATIVE_INFINITY
  private lastRoundAt = Number.NEGATIVE_INFINITY
  /** When the hand that was loading a pump gun is back on its forend: the action is not worked before. */
  private handBackAt = Number.NEGATIVE_INFINITY

  /** When the barrels of a rotary gun are at speed: `upSeconds` after the pull began, and at once while they still spin from the last round. */
  private spunUpAt(spin: FirearmAction['spin'], start: number, end: number): number {
    if (!spin || start - this.lastRoundAt <= spin.holdSeconds + EPS) return 0
    if (this.spinSince === undefined || start - this.spinFrameEnd > SPIN_PULL_GAP) this.spinSince = start
    this.spinFrameEnd = end
    return this.spinSince + spin.upSeconds
  }

  protected oncePerPull(held: boolean): boolean {
    if (!held) this.latched = false
    if (this.latched) return false
    this.latched = true
    return true
  }

  protected fireFirearm(a: FirearmAction, origin: Vec3, dir: Vec3, start: number, end: number, held: boolean, source?: string): TriggerResult {
    if (this._reloading) {
      if (this.loadStep !== null && this._ammo > 0 && !this._unchambered) {
        // a round already in its chamber stays in it
        if (a.family === 'revolver' && this.reloadEnd - start <= (1 - REVOLVER_SEATED_SHARE) * this.loadStep && this.reserve > 0 && this._ammo < this._capacity) {
          this._ammo += 1
          this.reserve -= 1
          this.emit({ type: 'feed', at: start })
        }
        if (a.family === 'pump') this.handBackAt = start + handBackSeconds({ share: 1 - (this.reloadEnd - start) / this.loadStep, perRound: this.loadStep / this.loadPace, pace: this.beltPace })
        this.stopReload(start) // a round-by-round reload is interrupted by the trigger
        // an open cylinder is closed before anything is fired
        if (a.family === 'revolver') this.readyAt = start + REVOLVER_CLOSE_SECONDS * this.beltPace
      }
      else {
        if (this.loadStep !== null && this._ammo > 0) this.chamber(start)
        return result('reloading')
      }
    } else if (this._heldOpen) {
      // the bolt is behind in its notch: the trigger finds nothing in front of it
      if (!this.oncePerPull(held)) return result('cooldown')
      this.emit({ type: 'empty', at: start })
      return result('empty')
    } else if (this._unchambered && this._ammo > 0) {
      this.chamber(start)
      return result('reloading')
    }
    // a click while the trigger is on its way is that same pull: taken, so that held on it does not pull again after the shot
    if (this.pull) {
      this.oncePerPull(held)
      return result('pulling')
    }
    if (this.mode !== 'auto' && !this.oncePerPull(held)) return result('cooldown')
    const seconds = this._hammerCocked ? 0 : doubleActionSecondsOf(handgunOf(this.def.id))
    if (seconds > 0) return this.startPull(seconds, origin, dir, start, source)
    if (this._ammo <= 0) {
      // the trigger held down on an empty weapon falls once, not at every frame
      if (this.mode === 'auto' && !this.oncePerPull(held)) return result('cooldown')
      this.emit({ type: 'empty', at: start })
      return result('empty')
    }

    const t0 = Math.max(start, this.readyAt, this.spunUpAt(a.spin, start, end))
    if (t0 > end + EPS) return result('cooldown')

    return this.discharge(a, origin, dir, start, t0, end, source)
  }

  /** The trigger starts on its way; the shot (or the click on an empty chamber) comes `seconds` later on the weapon's clock, and no sooner than its cadence. */
  private startPull(seconds: number, origin: Vec3, dir: Vec3, start: number, source?: string): TriggerResult {
    if (this.readyAt > start + seconds + EPS) return result('cooldown')
    const due = Math.max(start + seconds, this.readyAt)
    this.pull = { due, seconds, origin, direction: dir, source }
    this.schedule({ at: due, tag: 'pull', apply: () => this.letOff() })
    return result('pulling')
  }

  /** The end of a double-action pull. */
  private letOff(): void {
    const pull = this.pull
    const a = this.action
    if (!pull || a.kind !== 'firearm') return
    this.pull = null
    if (this._ammo <= 0) {
      this.emit({ type: 'empty', at: pull.due })
      this.pullDone = result('empty')
    } else this.pullDone = this.discharge(a, pull.origin, pull.direction, pull.due, pull.due, pull.due, pull.source)
  }

  /** What the pull that ended did, once; while it is still on its way, `origin` and `direction` are where the shot will leave along. */
  followPull(origin?: Vec3, direction?: Vec3): TriggerResult | null {
    const done = this.pullDone
    this.pullDone = null
    if (this.pull && origin && direction) {
      this.pull.origin = origin
      this.pull.direction = normalize(direction)
    }
    return done
  }

  /** The rounds of one pull, from `t0`; `start` is where its `roundTimes` count from. */
  private discharge(a: FirearmAction, origin: Vec3, dir: Vec3, start: number, t0: number, end: number, source?: string): TriggerResult {
    const res = result('ok')
    const times = planRounds(a, this.mode, this._ammo, t0, end)
    let lastAt = t0
    for (const t of times) {
      const fault = rollFault({ def: this.def, caliber: this.caliber, condition: this._condition, ammoQuality: this._ammoQuality, heat: this._heat, rules: this.faultRules(), random: this.faultRng })
      if (fault === 'misfire') {
        this.misfire(a, t, start, res)
        lastAt = t
        break
      }
      this.fireOne(this.action.kind === 'firearm' ? this.action : a, origin, dir, t, res, source)
      res.roundTimes.push(t - start)
      res.rounds += 1
      lastAt = t
      if (fault) {
        this.jam(fault, t, res)
        break
      }
    }
    if (res.shots.length === 0) res.status = res.fault ? 'fault' : 'misfire'
    else this.emit({ type: 'shot', shots: res.shots.length, rounds: res.rounds, mode: this.mode, at: t0, ...(res.suppressed ? { suppressed: true } : {}) })
    if (res.rounds > 0) {
      this.lastRoundAt = lastAt
      this.spinSince = undefined
      this.afterRounds(a, lastAt)
    }
    return res
  }

  /** The rules with the chance of a fault scaled by the accessories (a drum magazine jams more); the very rules when nothing scales it. */
  private faultRules(): WeaponRules {
    const factor = this.load.faultFactor
    if (factor === 1) return this.rules
    return { ...this.rules, faultChance: (context) => this.rules.faultChance(context) * factor }
  }

  protected jam(fault: FaultId, at: number, res: TriggerResult): void {
    this._fault = fault
    res.fault = fault
    this.emit({ type: 'fault', fault, at })
  }

  protected misfire(a: FirearmAction, at: number, start: number, res: TriggerResult): void {
    if (!isDudWithoutJam(a, 'misfire')) {
      this.jam('misfire', at, res)
      return
    }
    this._ammo -= 1
    res.rounds += 1
    res.roundTimes.push(at - start)
    this.emit({ type: 'misfire', at })
  }

  /** Cooldown, the cycle of a manual action and the pistol slide that stays back on the last round. */
  protected afterRounds(a: FirearmAction, lastAt: number): void {
    const work = manualCycleSeconds(a, this.mode)
    if (work > 0) {
      const cycle = work + Math.max(0, this.handBackAt - lastAt)
      this.readyAt = Math.max(this.readyAt, lastAt + cycle)
      this._phase = { id: 'cycle', start: lastAt, end: lastAt + cycle }
      this.emit({ type: 'cycle', phase: 'start', at: lastAt })
      this.schedule({ at: lastAt + cycle, event: { type: 'cycle', phase: 'end', at: lastAt + cycle } })
    }
    if (this._ammo === 0 && this.staysOpen(a)) this._locked = true
  }

  protected fireOne(a: FirearmAction, origin: Vec3, dir: Vec3, t: number, res: TriggerResult, source?: string): void {
    const cal = this.caliber as CaliberDef
    const isFirstRound = res.shots.length === 0
    // the load in the weapon: a round of the table may weigh and leave at other numbers than the calibre's own
    const load = this.ammoTable ? resolveLoad(cal, this.ammoTable, this._ammoKind) : null
    const speed = load && load.speed !== cal.muzzleSpeed ? weaponSpeed(a, cal, this.def.bowDraw) * (load.speed / cal.muzzleSpeed) : weaponSpeed(a, cal, this.def.bowDraw)
    const grams = load ? load.grams : cal.bulletGrams
    const energy = 0.5 * (grams / 1000) * speed * speed
    const drag = cal.dragPer100m ?? 0.1
    const energyAt = (distance: number): number => {
      const f = Math.pow(1 - drag, Math.max(0, distance) / 100)
      return energy * f * f
    }
    const bloomNow = this.extraAt(t)
    const spread = a.spreadDeg + bloomNow + this.unsteadyDeg
    const aim = sampleCone(dir, spread, this.rng)
    const pellets = cal.pellets ?? 1
    const pelletSpread = pellets > 1 ? a.pelletSpreadDeg ?? 0.8 : 0
    for (let p = 0; p < pellets; p++) {
      const shot: Shot = {
        origin: [origin[0], origin[1], origin[2]],
        direction: sampleCone(aim, pelletSpread, this.rng),
        energy,
        caliber: cal.diameter,
        caliberId: cal.id,
        speed,
        mass: grams,
        energyAt,
        pellet: p,
        weapon: this.def.id,
      }
      if (source !== undefined) shot.source = source
      // an arrow, a bolt or a slingshot ball is slow enough to fly an arc the host follows
      if (cal.kind === 'arrow' || cal.kind === 'bolt' || cal.kind === 'ball') shot.flies = true
      if (load) {
        shot.ammo = load.kind
        shot.penetration = { ...load.penetration }
        if (load.def.incendiary) shot.incendiary = true
        if (load.def.tracer) shot.tracer = true
        shot.ignition = ammoIgnition(load.def, this.rules.ignition)
      }
      res.shots.push(shot)
    }
    this._ammo -= 1
    this._hammerCocked = false
    this._heat = Math.min(this.rules.heat.cap, this._heat + heatPerRound({ action: a, caliber: cal, energy: energy * pellets, barrelMass: this.barrelMass, rules: this.rules.heat }) * this.load.heatFactor)
    this.readyAt = t + 60 / a.rpm
    this.extra = Math.min(bloomNow + (a.bloomDeg ?? 0), a.spreadDeg * (BLOOM_CAP - 1))
    this.extraClock = t
    res.recoil = [res.recoil[0] + a.recoil[0], res.recoil[1] + (this.rng() * 2 - 1) * a.recoil[1]]
    const { window } = this.rules.noiseBurst
    this.recentShots = this.recentShots.filter((shotAt) => shotAt > t - window)
    res.noise = burstNoise(weaponNoise(a, cal), this.recentShots.length, this.rules.noiseBurst)
    this.recentShots.push(t)
    if (!this.load.suppressed) delete res.suppressed
    else if (isFirstRound) res.suppressed = true
    this.wearAttachments(t)
  }

}

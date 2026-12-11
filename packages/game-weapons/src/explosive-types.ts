import type { BlastCasing, ExplosionChain } from '@adatechnology/game-contracts'

import type { DataSource } from './types'

export type ExplosiveId = string

/** What sets an explosive off: its own timer, hitting something, a bullet, fire, a trip wire, a remote detonator, or another blast nearby. */
export type ExplosiveTrigger = 'timer' | 'impact' | 'shot' | 'fire' | 'wire' | 'remote' | 'explosion'

/** Chain reaction of an explosive that sits in the world (fuel barrel, car tank, gas pump); `game-destruction` reads it from `explodes.chain`. */
export type ExplosiveChain = ExplosionChain

/** The wire a placed charge stretches: from the charge, `length` metres out at `angleDeg` from the way it faces, `height` metres above where it sits. */
export interface ExplosiveTripwire {
  /** Metres. */
  readonly length: number
  /** Degrees from the facing of the charge, counter-clockwise seen from above (default 0: straight ahead). */
  readonly angleDeg?: number
  /** Metres above the charge (default 0.15: shin height). */
  readonly height?: number
}

/**
 * What a world explosive holds and how it behaves once the shell is punctured or its valve is opened (a pressure vessel: the P13 cylinder). `game-destruction` reads `fluid`,
 * `liters` and `pressurized` from `PartSpec.contains`; the host plays the timings (Laboratório de Explosões, `SC.p13` L894-911).
 */
export interface ExplosiveLeak {
  /** What escapes (`gas`: flammable, it lights from a spark, a flame or a blast). */
  readonly fluid: string
  /** Litres of it at the start (13 kg of liquid propane at 0.54 kg per litre is about 24 l). */
  readonly liters: number
  readonly pressurized: boolean
  /** Seconds from the first leak to the jet catching fire as a torch when nothing lit it before (the lab: the white jet runs 0.8 s, then it lights). */
  readonly igniteDelay: number
  /** Seconds the white jet hisses and shoves the vessel before it lights (the lab's 0 to 0.8 s). */
  readonly hissSeconds?: number
}

/** What is left of the vessel after the blast: the torn shell flies off trailing fire (the lab: `vy` 13 m/s, a fire trail for about 1.8 s). */
export interface ExplosiveShell {
  /** Metres per second, upwards. */
  readonly launchSpeed: number
  /** Seconds the flying shell trails fire. */
  readonly trailSeconds: number
}

/** What a smoke canister gives off instead of a blast: the colour of the smoke and how long it burns (the real burn varies by lot, so it is a range). */
export interface ExplosiveSmoke {
  /** `0xRRGGBB` of the smoke. */
  readonly color: number
  /** Seconds the filling burns once the fuse has lit it, between the two ends. */
  readonly seconds: readonly [number, number]
}

/** A sustainer motor that fires in flight, after the round left the tube: it pushes along the way the round flies. */
export interface ExplosiveMotor {
  /** Seconds after the launch at which it lights. */
  readonly ignition: number
  /** Seconds it burns. */
  readonly burn: number
  /** Newtons of thrust while it burns. */
  readonly thrust: number
}

/** A tracer element in the round's tail (the AT4's fin assembly): it lights with the launch and burns `burn` seconds, a bright point to follow the flight by. */
export interface ExplosiveTracer {
  /** Seconds it burns from the launch. */
  readonly burn: number
}

/**
 * How a launched round flies through the air (approximate, from the public numbers of each munition): the air slows it (drag of a body `diameter` across, coefficient
 * `drag`), a sustainer motor may push it for a while, a tracer may mark its path, and a fuze may set it off in the air after `selfDestruct` seconds. With it, a round
 * shot up slows, turns and falls back.
 */
export interface ExplosiveFlight {
  /** Kilograms of the round in flight. */
  readonly mass: number
  /** Metres across the body: the reference area of the drag. */
  readonly diameter: number
  /** Drag coefficient of the body. */
  readonly drag: number
  /** Absent: the motor burns out in the tube (or there is none, a recoilless round). */
  readonly motor?: ExplosiveMotor
  /** Absent: the round carries no tracer (only a munition whose sources name one has it). */
  readonly tracer?: ExplosiveTracer
  /** Seconds after the launch at which the fuze's self-destruct sets it off in the air; absent: it has none, it goes off only on what it hits. */
  readonly selfDestruct?: number
}

export interface ExplosiveDef {
  readonly id: ExplosiveId
  readonly name?: string
  readonly kind: 'fragmentation' | 'blast' | 'incendiary' | 'directional' | 'flash' | 'shaped_charge' | 'fuel' | 'smoke'
  /** Radius in metres inside which everything dies. */
  readonly lethalRadius: number
  /** Radius in metres of the wounding area (damage falls with distance). */
  readonly injuryRadius: number
  readonly cone?: { readonly halfAngleDeg: number; readonly length: number }
  /** Joules. */
  readonly energy: number
  /**
   * Kilograms of TNT equivalent of the charge (the explosive's mass times its relative effectiveness; for a gas bottle or a tank, the equivalent of its burst). The blast wave that pushes a
   * body is read from it (`knockOf` of `game-contracts`); without it the body takes the charge from `energy`.
   */
  readonly tnt?: number
  /**
   * The metal case that breaks into fragments (the destruction world throws them: Mott's distribution of `mass` in `fragments` pieces, Gurney's first speed from `chargeMass` and the explosive's `gurneyVelocity`).
   * Estimates from the public specifications of each munition (the M67's body is about 190 g round 180 g of Composition B); without it the blast is the wave alone.
   */
  readonly casing?: BlastCasing
  /** What the blast tears down: 0 nothing, 1 light, 2 walls, 3 structures. */
  readonly destructionLevel: 0 | 1 | 2 | 3
  /** Audible distance in metres. */
  readonly noise: number
  /** Seconds from arming to the blast; fixed. Overridden by `fuseLength` with `burnRate`, or by `fuseRange`. */
  readonly fuse?: number
  /** Seconds from arming to the blast, sampled per throw between the two ends (a flashbang: 1.0 to 2.3 s from the lever). */
  readonly fuseRange?: readonly [number, number]
  /**
   * Metres the projectile flies before its fuze arms, sampled per shot between the two ends (the M406 40 mm grenade: 14 to 27 m, from the spin
   * that unlocks the rotor). Short of it an impact is a dud. Absent: the launcher's `minArmDistance`.
   */
  readonly armRange?: readonly [number, number]
  /** How it flies once launched (drag, sustainer motor, self-destruct); absent: no drag, and it self-destructs after `rules.explosives.selfDestructSeconds`. */
  readonly flight?: ExplosiveFlight
  /** Metres of safety fuse; with `burnRate` it gives the fuse in seconds, so a longer fuse builds a delayed trap. */
  readonly fuseLength?: number
  /** Seconds the safety fuse takes to burn one metre (about 131 s/m). */
  readonly burnRate?: number
  /** Scatter of the burn rate as a fraction, sampled per throw (0.1 = ±10%). */
  readonly burnTolerance?: number
  /**
   * Lit by hand before it is thrown (a molotov's rag): the pull starts the lighting, which takes `seconds`; let go before it catches and nothing is thrown. Once lit, its
   * `fuseLength` burns at `burnRate` as a safety fuse does, and held past that the fire reaches what it holds in the hand. It still bursts on impact when thrown.
   * `flame` is the width (m) of the fire on the lit rag, in the hand and in flight, `smoke` the puffs a second of soot it gives off, and `with` the weapon id of what lights it
   * (the arsenal's `lighter`), brought to the rag by the free hand.
   */
  readonly ignition?: { readonly seconds: number; readonly flame: number; readonly smoke: number; readonly with: string }
  /** What it is filled with (a molotov's fuel): a liquid of `game-fluids` and how many litres, drawn in its vessel while it is in the hand and in flight. */
  readonly contents?: { readonly liquid: string; readonly liters: number }
  readonly stunSeconds?: number
  /** A smoke canister: it makes smoke for `seconds` and does not explode (energy and radii are 0). */
  readonly smoke?: ExplosiveSmoke
  readonly fire?: { temperature: number; radius: number; seconds: number }
  readonly triggers?: readonly ExplosiveTrigger[]
  readonly chain?: ExplosiveChain
  /** A world explosive that is a pressure vessel (the P13 cylinder): the gas it holds and when a leak catches fire. Absent: a bullet only primes it. */
  readonly leak?: ExplosiveLeak
  /** What is left of the vessel after the blast (see `ExplosiveShell`). */
  readonly shell?: ExplosiveShell
  /** The trip wire of an explosive with the `wire` trigger; without it the one in `rules.explosives.tripwire` is used. */
  readonly tripwire?: ExplosiveTripwire
  /** Kilograms. */
  readonly mass?: number
  readonly sources?: readonly DataSource[]
}

import { hexToRgb } from '../color'
import type { VfxCore } from '../core'
import type { Glow } from '../pools/glows'
import { addGlow } from '../spawn'
import type { Carrier } from '../workshop/carrier'
import type { FlashLight, FlashLightPool } from '../workshop/waves'
import type { TrailFollow } from './trail-types'

/**
 * A tracer burning in the tail of a round (an AT4's fin assembly): a hot point of light, 30 cm across its halo close by and never under `minAngle` of the view far
 * away (a bright point still reads as a few pixels at 1 km, as the eye sees it), with a small steady light around it. It lives `life` seconds (the tracer's burn).
 */
export const TRACER_DEFAULTS = { life: 3, radius: 0.3, intensity: 3, minAngle: 0.01, light: 4, reach: 12, color: 0xff5a24 } as const

export interface TracerInit {
  readonly follow: TrailFollow
  readonly life?: number
  readonly radius?: number
  readonly intensity?: number
  readonly color?: number
}

export interface Tracer {
  readonly handle: number
  readonly follow: TrailFollow
  /** The live point its halo follows (the halo's `follow`): a halo whose `follow` is no longer this was taken by the pool. */
  readonly point: { x: number; y: number; z: number }
  readonly glow: Glow
  readonly carrier: Carrier
  readonly light: FlashLight | undefined
}

/** Lights a tracer at where `follow` says the round is now; its light rides on the round as a muzzle flash rides on the gun (`Carrier`). */
export function addTracer(core: VfxCore, lights: FlashLightPool, init: TracerInit, handle: number): Tracer {
  const start = init.follow() ?? [0, 0, 0]
  const point = { x: start[0], y: start[1], z: start[2] }
  const life = init.life ?? TRACER_DEFAULTS.life
  const color = init.color ?? TRACER_DEFAULTS.color
  const glow = addGlow(core, { follow: point, s: init.radius ?? TRACER_DEFAULTS.radius, i: init.intensity ?? TRACER_DEFAULTS.intensity, life, color: hexToRgb(color), curve: 0, minAngle: TRACER_DEFAULTS.minAngle })
  const carrier: Carrier = { origin: [point.x, point.y, point.z], orientation: undefined }
  const light = lights.flash(carrier.origin, color, TRACER_DEFAULTS.light, life, TRACER_DEFAULTS.reach, true, true)
  if (light) light.carried = { carrier, local: [0, 0, 0] }
  return { handle, follow: init.follow, point, glow, carrier, light }
}

/** Puts the tracer out: its halo ends on the next glow step and its light goes dark (if the pool has not lent it to another flash since). */
export function endTracer(tracer: Tracer): void {
  if (tracer.glow.follow === tracer.point) tracer.glow.life = tracer.glow.t
  if (tracer.light?.carried?.carrier === tracer.carrier) tracer.light.intensity = 0
}

/** Moves every tracer to where its round is now, before the glows and lights step; drops the one whose round is gone, whose burn is over or whose halo the pool took. */
export function updateTracers(tracers: Tracer[]): void {
  for (let index = tracers.length - 1; index >= 0; index--) {
    const tracer = tracers[index]!
    const at = tracer.glow.follow === tracer.point && tracer.glow.t < tracer.glow.life ? tracer.follow() : null
    if (!at) {
      endTracer(tracer)
      tracers.splice(index, 1)
      continue
    }
    tracer.point.x = at[0]
    tracer.point.y = at[1]
    tracer.point.z = at[2]
    tracer.carrier.origin = [at[0], at[1], at[2]]
  }
}

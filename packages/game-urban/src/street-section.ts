// The cross-section of a street, as data: roadway, gutter (sarjeta), kerb (guia), the sidewalk (passeio) with its service and free strips, and the lowered kerb with its access ramp at a vehicle gate.
// Pure, no three.js: `game-urban-three` draws from it and the host (`game-kit-scene`) puts it on the ground. Levels are metres over the sidewalk surface (0); `d` is the distance across the section from the
// kerb's face, positive toward the lots (the kerb and the sidewalk), negative toward the road (the gutter).

import { DEFAULT_NETWORK_RULES } from './networks/rules'

export type StreetSectionRules = {
  /** The sidewalk's width from the kerb's face to the lot line, the kerb stone included, metres. */
  readonly sidewalk: number
  /** The free strip (faixa livre): the clear walking width beside the lot line, flat, metres at least. */
  readonly freeWidth: number
  readonly kerbWidth: number
  /** The kerb stone's height over the road: the sidewalk stands at the kerb's top. */
  readonly kerbHeight: number
  /** How far a lowered kerb's top stands over the road, metres. */
  readonly loweredReveal: number
  /** The wings (abas) of an access ramp: this far outside each side of the gate's opening, the ramp tapers to the sidewalk. */
  readonly flare: number
  readonly gutter: {
    /** From the kerb's face into the road. */
    readonly width: number
    readonly thickness: number
    /** The gutter's slope across it, toward the kerb (it is a triangular channel: the water runs along its bottom, at the kerb). */
    readonly crossFall: number
    /** The least slope of its bottom along the street, toward an inlet. */
    readonly minSlope: number
  }
}

/**
 * Sources of the numbers:
 * - `sidewalk` 2.00 m, `freeWidth` 1.20 m, `kerbHeight` 0.12 m: the owner's decision of 13/12/2026 (a 2.00 m sidewalk, the road 12 cm under it, the project `projeto-muro-calcada.md` section 2); the free strip is the
 *   NBR 9050:2020 6.12.3 minimum (1.20 m clear, flat), which leaves a service strip (faixa de serviço, next to the kerb) of 0.80 m, over the 0.70 m the standard recommends.
 * - `gutter` (sarjeta): 0.50 m wide and 10 cm thick of concrete, the transversal slope of its type A, 3 %: SUDECAP/PBH, Caderno de Encargos, cap. 19 "Drenagem", item 19.17 (3rd ed., 2008). Its least slope along the street is the network rules' (`minSlope.storm_gutter`, 0.5 %), the same the storm network is validated by.
 * - `loweredReveal` 5 mm: NBR 9050:2020 6.12.7 asks the lowered kerb flush with the road (here it is a vehicle access, by analogy).
 * - `flare` 0.50 m, `kerbWidth` 0.15 m: the project's own numbers (the wings follow 6.12.7 by analogy; the kerb stone is the 15 cm of `game-urban-three`).
 * The access ramp stays in the service strip, so its fall (12 cm over the strip's depth, about 18 %) is steeper than the 8.33 % NBR 9050 gives a pedestrian ramp: a vehicle access cannot be gentler inside 0.80 m, the owner's choice.
 */
export const STREET_SECTION_RULES: StreetSectionRules = {
  sidewalk: 2,
  freeWidth: 1.2,
  kerbWidth: 0.15,
  kerbHeight: 0.12,
  loweredReveal: 0.005,
  flare: 0.5,
  gutter: { width: 0.5, thickness: 0.1, crossFall: 0.03, minSlope: DEFAULT_NETWORK_RULES.minSlope.storm_gutter },
}

export type SectionBandId = 'gutter' | 'kerb' | 'service' | 'free'
export type SectionBand = { readonly id: SectionBandId; readonly d0: number; readonly d1: number }

export type StreetSection = {
  readonly rules: StreetSectionRules
  /** From the kerb's face to the free strip: the kerb stone and the service strip beside it. */
  readonly serviceWidth: number
  /** The strips across the section, in order from the road. */
  readonly bands: readonly SectionBand[]
  readonly levels: {
    readonly sidewalk: 0
    /** The road's surface, at the gutter's outer edge. */
    readonly roadway: number
    readonly kerbTop: number
    /** The top of a lowered kerb. */
    readonly loweredTop: number
    /** The gutter's bottom at the kerb's face. */
    readonly gutterAtKerb: number
  }
  /** The surface at `d` across the section (gutter, kerb, sidewalk; beyond the gutter, the road's). */
  levelAt(d: number): number
}

/** The section of a street: the bands and the levels the rules give. Throws when the sidewalk has no room for a free strip and a service strip deeper than the kerb. */
export function streetSection(rules: StreetSectionRules = STREET_SECTION_RULES): StreetSection {
  const serviceWidth = rules.sidewalk - rules.freeWidth
  if (!(serviceWidth > rules.kerbWidth)) throw new RangeError(`a sidewalk of ${rules.sidewalk} m with a free strip of ${rules.freeWidth} m has no service strip deeper than the kerb (${rules.kerbWidth} m)`)
  const roadway = -rules.kerbHeight
  const gutterAtKerb = roadway - rules.gutter.crossFall * rules.gutter.width
  return {
    rules,
    serviceWidth,
    bands: [
      { id: 'gutter', d0: -rules.gutter.width, d1: 0 },
      { id: 'kerb', d0: 0, d1: rules.kerbWidth },
      { id: 'service', d0: rules.kerbWidth, d1: serviceWidth },
      { id: 'free', d0: serviceWidth, d1: rules.sidewalk },
    ],
    levels: { sidewalk: 0, roadway, kerbTop: 0, loweredTop: roadway + rules.loweredReveal, gutterAtKerb },
    levelAt: (d) => (d <= -rules.gutter.width ? roadway : d < 0 ? roadway - rules.gutter.crossFall * (rules.gutter.width + d) : 0),
  }
}

/**
 * How far the gutter's flow line stands over its lowest point at x: it falls at the least slope toward the nearest inlet, so it is lowest (0) at the inlet (boca de lobo) and rises with the distance to it.
 * Throws without an inlet: a gutter that drains nowhere is not a gutter.
 */
export function gutterRiseAt(x: number, inlets: readonly number[], section: StreetSection = streetSection()): number {
  if (inlets.length === 0) throw new RangeError('a gutter needs an inlet to fall to')
  return section.rules.gutter.minSlope * Math.min(...inlets.map((inlet) => Math.abs(x - inlet)))
}

export type DrivewayZone = {
  /** `apron`: the ramp across the gate's opening; `flare`: a wing at one of its sides, tapering to the sidewalk. */
  readonly kind: 'apron' | 'flare'
  /** x0, d0, x1, d1: along the street and across the section. */
  readonly rect: readonly [x0: number, d0: number, x1: number, d1: number]
}

export type Driveway = {
  readonly x0: number
  readonly x1: number
  /** The lowered kerb stone: flat at `top` across the opening, tapering to the full kerb over `flare` metres outside each side. */
  readonly kerb: { readonly x0: number; readonly x1: number; readonly d0: number; readonly d1: number; readonly top: number; readonly flare: number }
  readonly zones: readonly DrivewayZone[]
  /** The surface over the sidewalk at (x along the street, d across the section from the kerb's face); `d` from 0 to the sidewalk's width. */
  levelAt(x: number, d: number): number
}

/**
 * The lowered kerb (guia rebaixada) and access ramp of a vehicle gate opening from `x0` to `x1`: the kerb stone lowered to the road across the opening, the ramp from the lowered stone up to the sidewalk's level across the
 * service strip (never the free strip, never the road), its wings tapering to the sidewalk outside each side; no step anywhere (the surface is continuous). The gutter is not touched: it runs on, across the opening.
 */
export function drivewayOf(span: { readonly x0: number; readonly x1: number }, section: StreetSection = streetSection()): Driveway {
  const { x0, x1 } = span
  if (!(x1 > x0)) throw new RangeError(`a gate opening needs x1 > x0, got ${x0}..${x1}`)
  const { flare, kerbWidth } = section.rules
  const { serviceWidth } = section
  const top = section.levels.loweredTop
  const levelAt = (x: number, d: number): number => {
    const outside = Math.max(x0 - x, x - x1, 0)
    const taper = Math.max(0, 1 - outside / flare)
    if (d <= kerbWidth) return top * taper
    if (d >= serviceWidth) return 0
    return top * taper * (1 - (d - kerbWidth) / (serviceWidth - kerbWidth))
  }
  return {
    x0,
    x1,
    kerb: { x0, x1, d0: 0, d1: kerbWidth, top, flare },
    zones: [
      { kind: 'flare', rect: [x0 - flare, kerbWidth, x0, serviceWidth] },
      { kind: 'apron', rect: [x0, kerbWidth, x1, serviceWidth] },
      { kind: 'flare', rect: [x1, kerbWidth, x1 + flare, serviceWidth] },
    ],
    levelAt,
  }
}

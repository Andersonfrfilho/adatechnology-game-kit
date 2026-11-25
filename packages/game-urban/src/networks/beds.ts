// Planting beds (canteiros) on the sidewalk along a straight street: one every few metres on each side, a strip a metre wide beside the kerb, none where a pole, a gate or a connection stands.

export const PLANTING_BED = { width: 0.8, offset: 0.15, every: 10, length: 3, clear: 2.2 } as const

type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

/** The beds of one street: `frame` is the street (its stretch along x, the z of its axis, half its road width) and `avoid` the x of what a bed keeps clear of, per side (side 0 is the kerb with the smaller z). */
export function planBeds({ x0, x1, axisZ, halfRoad, avoid }: { readonly x0: number; readonly x1: number; readonly axisZ: number; readonly halfRoad: number; readonly avoid: readonly (readonly [number, 0 | 1])[] }): Rect[] {
  const { width, offset, every, length, clear } = PLANTING_BED
  const beds: Rect[] = []
  for (const side of [0, 1] as const) {
    const toward = side === 0 ? -1 : 1
    const edge = axisZ + toward * halfRoad
    const near = avoid.filter((entry) => entry[1] === side).map((entry) => entry[0])
    for (let x = Math.ceil(x0 / every) * every; x < x1; x += every) {
      if (near.some((other) => Math.abs(other - x) < clear + length / 2)) continue
      const a = edge + toward * offset
      const b = a + toward * width
      beds.push([x - length / 2, Math.min(a, b), x + length / 2, Math.max(a, b)])
    }
  }
  return beds
}

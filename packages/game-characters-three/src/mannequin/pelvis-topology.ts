/**
 * The topology of the lower trunk's cage (pelvis.ts): a pair of trousers. Only indices live here, no geometry and no dependency, so that the build step that generates the
 * subdivision stencils (scripts/gen-pelvis-stencils.ts) and the builder read the same layout.
 *
 * Cage vertices, in this order: the trunk's rows (rowsT rows of MC vertices, from the top ring down to the split ring), the saddle (SADDLE vertices in the midplane), and for each
 * thigh its rows under its first ring (rowsL rows of NC vertices). The first ring of each thigh is the split ring's half (F, the front midline, to B, the back midline) and the saddle.
 */
/** Cage vertices around a thigh ring, and around a trunk ring (the trunk's half plus the saddle is a thigh ring). */
export const NC = 12
export const MC = 16
export const SADDLE = NC - MC / 2 - 1
/** Levels of Catmull-Clark the cage is subdivided by: a thigh ring then has NC * 2 ** LEVELS vertices (THIGH_SEGMENTS in mannequin.ts). */
export const LEVELS = 2

export const topologyKey = (rowsT: number, rowsL: number): string => `${rowsT}x${rowsL}`

export const cageLayout = (rowsT: number, rowsL: number) => {
  const T = (r: number, j: number): number => r * MC + (((j % MC) + MC) % MC)
  const saddle = (s: number): number => rowsT * MC + s
  const thighBase = (h: number): number => rowsT * MC + SADDLE + h * rowsL * NC
  // the first ring of each thigh, in the loft's order (k = 0 straight ahead, turning towards +x): the left takes trunk j = k + 1 for k = 11, 0..7 and the saddle (front, bottom, back)
  // at k = 10, 9, 8; the right trunk j = 8 + (k - 5) for k = 5..11, 0, 1 and the saddle at k = 2, 3, 4
  const firstRing = (h: number): number[] =>
    Array.from({ length: NC }, (_, k) => {
      if (h === 0) return k >= 8 && k <= 10 ? saddle(10 - k) : T(rowsT - 1, (k + 1) % NC)
      return k >= 2 && k <= 4 ? saddle(k - 2) : T(rowsT - 1, 8 + (((k - 5) % NC) + NC) % NC)
    })
  const L = (h: number, i: number, k: number): number => (i === 0 ? firstRing(h)[((k % NC) + NC) % NC]! : thighBase(h) + (i - 1) * NC + (((k % NC) + NC) % NC))
  return { T, saddle, L, firstRing, count: rowsT * MC + SADDLE + 2 * rowsL * NC }
}

/** The cage's quads (four vertex indices each) and its structured grids (trunk rows, each thigh's rows from its first ring), by cage index. */
export const cageFaces = (rowsT: number, rowsL: number) => {
  const { T, L, count } = cageLayout(rowsT, rowsL)
  const quads: number[] = []
  for (let r = 0; r < rowsT - 1; r++) for (let j = 0; j < MC; j++) quads.push(T(r, j), T(r + 1, j), T(r + 1, j + 1), T(r, j + 1))
  for (const h of [0, 1]) for (let i = 0; i < rowsL; i++) for (let k = 0; k < NC; k++) quads.push(L(h, i, k), L(h, i + 1, k), L(h, i + 1, k + 1), L(h, i, k + 1))
  const trunk = Array.from({ length: rowsT }, (_, r) => Array.from({ length: MC }, (_, j) => T(r, j)))
  const thighs = [0, 1].map((h) => Array.from({ length: rowsL + 1 }, (_, i) => Array.from({ length: NC }, (_, k) => L(h, i, k))))
  return { quads, count, trunk, thighs }
}

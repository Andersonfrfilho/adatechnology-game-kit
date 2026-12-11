/** The water under the eye: a liquid's surface over (x, z), as the terrain answers it (`Terrain.waterAt`: a pool, a pond, a flooded street). */
export type WaterHere = { readonly liquid: string; readonly level: number }
export type WaterAt = (x: number, z: number) => WaterHere | null

/** What an eye under a liquid's surface sees: the liquid's colour all round and the far side lost within `far` metres. */
export type UnderwaterView = { readonly color: number; readonly near: number; readonly far: number }

/** Clear pool water: a blue-green that swallows what is past about 8 m; any other liquid looks as murky water does. */
export const UNDERWATER_VIEWS: Readonly<Record<string, UnderwaterView>> = {
  water: { color: 0x2c7d96, near: 0.3, far: 8 },
  murky: { color: 0x3b4a35, near: 0.1, far: 2.5 },
}

/** The view of an eye at `eye` under a surface `waterAt` reports, null over it (or with no water there). Pure. */
export function underwaterViewAt(waterAt: WaterAt, eye: { readonly x: number; readonly y: number; readonly z: number }): UnderwaterView | null {
  const water = waterAt(eye.x, eye.z)
  if (!water || eye.y >= water.level) return null
  return UNDERWATER_VIEWS[water.liquid] ?? (UNDERWATER_VIEWS.murky as UnderwaterView)
}

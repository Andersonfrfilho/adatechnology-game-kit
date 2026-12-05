import type { ItemKit } from '../kit'

/** A material for a print or label lying on a surface (a thin box or a skin of a cylinder): pushed forward with polygon offset, so the GPU orders it over the surface instead of flickering. */
export const decalMaterial = (M: ItemKit['M'], color: number, tag = 'paper'): ReturnType<ItemKit['M']> => M(color, tag, { roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })

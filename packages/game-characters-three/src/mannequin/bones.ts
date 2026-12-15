/** The anatomy bench builds up from the skeleton to the complete mannequin. */
export type BodyLevel = { readonly id: string; readonly skin: number; readonly bones: boolean; readonly muscles: boolean; readonly organs?: boolean; readonly hardware: boolean; readonly hair: boolean }

export const BODY_LEVELS: readonly BodyLevel[] = [
  { id: 'skeleton', skin: 0, bones: true, muscles: false, hardware: false, hair: false },
  { id: 'muscles', skin: 0, bones: true, muscles: true, hardware: false, hair: false },
  { id: 'organs', skin: 0, bones: true, muscles: false, organs: true, hardware: false, hair: false },
  { id: 'combined', skin: 0, bones: true, muscles: true, organs: true, hardware: false, hair: false },
  { id: 'skin', skin: 1, bones: false, muscles: false, hardware: true, hair: true },
]

/** The SDK also supports the translucent overlay for diagnostic callers. */
export const TRANSLUCENT_LEVEL: BodyLevel = { id: 'skin_translucent', skin: 0.3, bones: true, muscles: false, hardware: false, hair: false }

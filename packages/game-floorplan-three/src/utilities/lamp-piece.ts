/** A lighting point's fitting with its socket, kg: a plafon is about 0.4, a lampholder with its bulb 0.15. */
export const LAMP_MASS = 0.3

/** The piece of the house a lighting point is (its socket from the rough-in and the fitting in it): one id for both, so they hang and fall together. */
export const lampPieceId = (lightId: string): string => 'lamp:' + lightId

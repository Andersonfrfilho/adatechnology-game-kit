import type { PartSpec } from '@adatechnology/game-contracts'

/** One box a furniture builder drew, read back as a destruction part (`furnitureSpec`). */
export interface Drawn {
  id: string
  key: string
  /** Destruction material of this box when it is not the one of its key (the boards of a case: `hollowCases`). */
  material?: string
  shape: PartSpec['shape']
  position: [number, number, number]
  rotation: [number, number, number] | null
  color: number
  /** Cloth over the part's faces (`PartSpec.layers`). */
  layers?: PartSpec['layers']
  min: [number, number, number]
  max: [number, number, number]
  /** The moving part of the kit it was drawn in (`K.part`: a lid, a lever), when it was. */
  group?: string
}

import type { IronSightLook } from './pistol-sights'
import type * as THREE from 'three'
import type { GuardShape } from './pistol-guard'

export interface PistolStyle {
  rf: number
  ga: number
  /** Width of the grip over its panels, metres: under the pistol's overall width, which its levers or slide stop give. */
  gw: number
  grip: 'panel' | 'rubber'
  guard: GuardShape
  rail?: number
  sight: IronSightLook
  port: number
  frame: 'poly' | 'metal'
  frontSer?: number
  hammer?: 'spur'
  inset?: number
}

export const STYLES: Record<string, PistolStyle> = {
  taurus: { rf: 0.16, ga: -0.3, gw: 0.030, grip: 'panel', guard: 'square', rail: 1, sight: 'dots', port: 0.18, frontSer: 1, frame: 'poly' },
  g2c: { rf: 0.2, ga: -0.3, gw: 0.030, grip: 'panel', guard: 'soft', rail: 0, sight: 'dots', port: 0.17, frame: 'poly' },
  pt100: { rf: 0.25, ga: -0.27, gw: 0.034, grip: 'rubber', guard: 'recurve', hammer: 'spur', sight: 'dots', port: 0.17, frame: 'metal' },
  cz: { rf: 0.32, ga: -0.3, gw: 0.033, grip: 'rubber', guard: 'round', hammer: 'spur', sight: 'dots', port: 0.15, inset: 1, frame: 'metal' },
}

export type Material = THREE.Material

export interface PistolSize {
  length: number
  height: number
  width: number
}

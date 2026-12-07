import type { MeshStandardMaterial, Texture } from 'three'

import type { ThreeLib } from './three-lib'

/** What a body of liquid looks like: colour `0xRRGGBB`, opacity 0..1 and gloss 0..1 (`LiquidDef` of `game-fluids` has them). */
export type LiquidLook = { readonly color: number; readonly opacity: number; readonly gloss: number }

/** The three.js the liquid material needs: `MeshStandardMaterial`. */
export type LiquidMaterialThree = Pick<ThreeLib, 'MeshStandardMaterial'>

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/**
 * The material of a volume of liquid (water in a glass, a sink, a pot, a handful in the cupped hands): its colour and opacity, a gloss that reflects the scene's
 * environment (`envMap`, else `scene.environment`). Every body of a liquid the kit draws takes it from here, so water is one material wherever it is.
 */
export function liquidBodyMaterial(THREE: LiquidMaterialThree, look: LiquidLook, envMap: Texture | null = null): MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    metalness: 0,
    color: look.color,
    opacity: look.opacity,
    transparent: look.opacity < 0.999,
    roughness: clamp(1 - look.gloss * 0.9, 0.04, 1),
    envMapIntensity: 0.5 + look.gloss * 0.9,
    depthWrite: look.opacity >= 0.999,
  })
  if (envMap) material.envMap = envMap
  return material
}

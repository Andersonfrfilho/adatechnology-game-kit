import { SustainedFires as LastingFires } from '@adatechnology/game-contracts'
import type { ActiveEmitter } from '@adatechnology/game-interactables'

import type { ParticleEffects } from './routed-particles'

/** Whether the host draws this kind itself, as one lasting fire per emitter, instead of one sprite per particle. */
export const isSustainedKind = (kind: ActiveEmitter['kind']): boolean => kind === 'fire' || kind === 'smoke'

/** The household's burning emitters as the SDK's lasting fires (`SustainedFires` of `game-contracts`, which the vehicles share): one fire or plume per emitter. */
export class SustainedFires {
  private readonly fires: LastingFires

  constructor(effects: () => ParticleEffects | undefined) {
    this.fires = new LastingFires(effects)
  }

  begin(): void {
    this.fires.begin()
  }

  burn(emitter: ActiveEmitter): void {
    this.fires.burn({ key: `${emitter.object}:${emitter.id}`, kind: emitter.kind === 'smoke' ? 'smoke' : 'fire', pos: emitter.pos, size: emitter.size, intensity: emitter.intensity })
  }

  settle(): void {
    this.fires.settle()
  }

  clear(): void {
    this.fires.clear()
  }
}

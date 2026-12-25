import type { ModelKit } from '../kit'
import type { PistolTrace } from '../pistol-traced'
import { CZ75 } from './cz75'
import { DESERT_EAGLE } from './desert-eagle'
import { GLOCK_17, GLOCK_19 } from './glock'
import { M1911 } from './m1911'
import { MAKAROV } from './makarov'
import { P226 } from './p226'
import { P320 } from './p320'
import { P99 } from './p99'
import { USP } from './usp'

type Material = keyof ModelKit['M']
type Look = { readonly trace: PistolTrace; readonly slide: Material; readonly frame: Material; readonly grip: Material }

/** The pistols drawn from the trace of a photograph, by the design `data/models.json` names, with the materials of their default finish. */
export const TRACED: Readonly<Record<string, Look>> = {
  g17: { trace: GLOCK_17, slide: 'pistolSteel', frame: 'pistolPolymer', grip: 'pistolPolymer' },
  g19: { trace: GLOCK_19, slide: 'pistolSteel', frame: 'pistolPolymer', grip: 'pistolPolymer' },
  m1911: { trace: M1911, slide: 'pistolSteel', frame: 'metal', grip: 'wood' },
  cz75: { trace: CZ75, slide: 'pistolSteel', frame: 'metal', grip: 'rubber' },
  p226: { trace: P226, slide: 'pistolSteel', frame: 'metal', grip: 'rubber' },
  makarov: { trace: MAKAROV, slide: 'pistolSteel', frame: 'metal', grip: 'bake' },
  desert_eagle: { trace: DESERT_EAGLE, slide: 'chrome', frame: 'chrome', grip: 'rubber' },
  usp: { trace: USP, slide: 'pistolSteel', frame: 'poly', grip: 'poly' },
  p99: { trace: P99, slide: 'pistolSteel', frame: 'olive', grip: 'olive' },
  p320: { trace: P320, slide: 'pistolSteel', frame: 'tan', grip: 'tan' },
}

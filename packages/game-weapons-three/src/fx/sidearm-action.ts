import type { AccessoryAction } from './sidearm-accessories'
import type { HammerAction } from './sidearm-hammer'
import type { LeverAction } from './sidearm-levers'
import type { BoltAction } from './magazine-gun-bolt'
import type { SlideAction } from './sidearm-slide'

export type SidearmAction = 'reload' | 'reload_empty' | 'holster' | 'draw' | SlideAction | HammerAction | LeverAction | AccessoryAction | BoltAction | 'whip'

/**
 * The tool in a hand as the modules read it (`HostTool` of game-contracts): its rounds, mode, accessories, the hands a melee weapon is held in (`meleeGripOf`) and how far a throw
 * or a bow is charged (`charge-hold.ts`), which the body shows.
 */
import { meleeGripOf } from '@adatechnology/game-weapons'
import type { WeaponState } from '@adatechnology/game-weapons'
import type { HostTool } from '@adatechnology/game-contracts'

export const hostTool = (id: string, state: WeaponState, charge?: number): HostTool => ({
  weapon: id,
  category: state.def.category,
  ammo: state.ammo,
  capacity: state.capacity,
  reserve: state.reserve,
  reloading: state.reloading,
  ...(state.def.action.kind === 'firearm' ? { chambered: state.chambered } : {}),
  mode: state.mode,
  ...(state.fault ? { fault: state.fault } : {}),
  safety: state.safety,
  heat: state.heatLevel,
  attachments: state.attachments.map((part) => ({ id: part.id, mount: part.mount, ...(part.integral ? { integral: true } : {}), ...(part.on === undefined ? {} : { on: part.on }) })),
  stock: state.stock,
  suppressed: state.suppressed,
  underbarrelActive: state.underbarrelActive,
  mass: state.mass,
  aimSeconds: state.aimSeconds,
  ...(meleeGripOf(id) ? { hands: state.hands } : {}),
  ...(charge === undefined ? {} : { charge }),
  ...(state.pulling === null ? {} : { pulling: state.pulling }),
})

import { joinParts } from './join-parts'
import type { RifleContext } from './rifle-context'
import type * as THREE_NS from 'three'

/** The ejection port of a pump gun: its length, height (a share of the receiver's: a 12 gauge shell goes through it) and how thick the walls round the cavity are, metres. */
const PORT = { length: 0.05, share: 0.46, wall: 0.004 } as const
/** The bolt's face plate: how deep it is and how far under the receiver's face it lies, so that drawn back it goes inside the wall. */
const BOLT = { depth: 0.005, under: 0.001 } as const
/** The elevator seen on the floor of the cavity: how thick, and how far into the floor, metres. */
const ELEVATOR = { thick: 0.0022, sunk: 0.0005 } as const
/** The same seen from under it too, through the loading port: farther out of the plane of the receiver's own under face. */
const ELEVATOR_BARE = { thick: 0.0037, sunk: 0.002 } as const
/** The loading port under the receiver, open up to the elevator: how far its two ends are behind the front of the receiver, and its width, metres. A 12 gauge shell goes in lengthwise. */
const LOAD_PORT = { rear: 0.101, front: 0.023, width: 0.0225 } as const

/**
 * The receiver of a pump gun with its ejection port really open: the walls round a cavity, the elevator on its floor and, over the port, the bolt, which goes back with the forend and leaves the
 * chamber in sight (`ModelParts.chamber`: the base of the shell in it, at the breech of the barrel).
 */
export function buildPumpReceiver({ kit, group, parts, options: o, receiverStart, receiverEnd: x1, receiverHeight: hR, receiverWidth: wR, barrelY: by, length: L, barrelLength: Bl }: RifleContext, material: THREE_NS.Material, portX: number): void {
  const { M, box } = kit
  const x0 = receiverStart + (o.tail ?? 0)
  const half = (hR * PORT.share) / 2, top = by + half, bottom = by - half
  const from = portX - PORT.length / 2, to = portX + PORT.length / 2
  // the walls never move apart: one mesh
  const shell = kit.group()
  group.add(shell)
  box(shell, x1 - x0, hR / 2 - top, wR, material, (x0 + x1) / 2, (hR / 2 + top) / 2, 0)
  const under = (start: number, end: number, width: number, z: number): void => void box(shell, end - start, bottom + hR / 2, width, material, (start + end) / 2, (bottom - hR / 2) / 2, z)
  const opens = x1 - LOAD_PORT.rear, shuts = x1 - LOAD_PORT.front, rail = (wR - LOAD_PORT.width) / 2
  if (o.loadPort) {
    under(x0, opens, wR, 0)
    under(shuts, x1, wR, 0)
    for (const side of [-1, 1]) under(opens, shuts, rail, side * (wR - rail) / 2)
  } else under(x0, x1, wR, 0)
  box(shell, x1 - x0, top - bottom, PORT.wall, material, (x0 + x1) / 2, by, PORT.wall / 2 - wR / 2)
  for (const [start, end] of [[x0, from], [to, x1]] as const) box(shell, end - start, top - bottom, wR - PORT.wall, material, (start + end) / 2, by, PORT.wall / 2)
  joinParts(kit, shell, { family: parts.family, glow: [] }, `pump-receiver:${[x0, x1, hR, wR, by, portX].join(':')}${o.loadPort ? ':port' : ''}`)
  const { thick, sunk } = o.loadPort ? ELEVATOR_BARE : ELEVATOR
  const elevator = o.loadPort ? { long: shuts - opens + 0.002, at: (opens + shuts) / 2 } : { long: PORT.length - 0.002, at: portX }
  box(group, elevator.long, thick, wR - PORT.wall * 2, M.steel, elevator.at, bottom - sunk + thick / 2, 0)
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  box(bolt, PORT.length - 0.0006, top - bottom - 0.0006, BOLT.depth, M.steelL, portX, by, wR / 2 - BOLT.under - BOLT.depth / 2)
  // the breech of the barrel, or just inside the front of the port where the barrel starts ahead of it
  parts.chamber = kit.mark(group, Math.min(to + 0.008, Math.max(portX, L - Bl)), by, 0)
}

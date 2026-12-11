import { it } from 'vitest'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

const TYPES = (process.env.PROBE_TYPES ?? 'outhouse,well,wood_stove,camp_stove,camp_table,fountain,gourmet_counter,fireplace,bbq').split(',')
const DISTANCES = (process.env.PROBE_D ?? '0.8,2,4').split(',').map(Number)

type Def = { energy?: number; lethalRadius?: number; injuryRadius?: number; tnt?: number }

it('probe: what a C4 and a grenade do to each piece', async () => {
  const lines: string[] = []
  for (const charge of (process.env.PROBE_C ?? 'c4,m67').split(',')) {
    for (const distance of DISTANCES) {
      for (const type of TYPES) {
        const room = makeRoom({ scenery: { table: null, shelf: null } })
        room.loadModule(await householdArea())
        const piece = room.spawn(type, [0, 0, -8], 0)
        runFor(room, 0.2)
        const before = new Set(room.world.ids())
        const total = room.world.state(piece.objectId)?.parts.length ?? 0
        const def = room.arsenal.explosives.get(charge) as unknown as Def
        const point: [number, number, number] = [piece.root.position.x + distance, 0.3, piece.root.position.z]
        const reach = Math.max(def.lethalRadius ?? 3, def.injuryRadius ?? 3)
        room.world.explode(point, def.energy ?? 0, reach, 'player', { ...room.blast(), charge: { tnt: def.tnt ?? 0.1 } })
        runFor(room, 1)
        const mine = [piece.objectId, ...room.world.ids().filter((id) => !before.has(id))]
        const parts = mine.flatMap((id) => room.world.state(id)?.parts ?? [])
        const broken = parts.filter((part) => part.status === 'broken').length
        const damaged = parts.filter((part) => part.status === 'damaged').length
        const hp = parts.reduce((sum, part) => sum + ((part as { hp?: number }).hp ?? 0), 0)
        lines.push(`${charge} d=${distance} ${type}: parts ${total}→${parts.length} in ${mine.length} objs, broken ${broken}, damaged ${damaged}, intact ${parts.length - broken - damaged}`)
      }
    }
  }
  console.log(lines.join('\n'))
}, 900_000)

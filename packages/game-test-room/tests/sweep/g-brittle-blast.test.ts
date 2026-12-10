/**
 * Varredura do grupo G (lista de defeitos §8.4, "fogão a lenha: nem tiro nem explosão fazem nada"). Uma placa frágil (ferro fundido, louça) quebra no limite
 * elástico (Biggs, `mu = 1`): no código antigo ela precisava fletir a própria espessura vezes o multiplicador de ductilidade antes de romper, e o C4 a 0,8 m não
 * quebrava nenhuma das 19 partes do fogão a lenha (a placa de 2 cm pedia 5 010 J e a onda dava 153 J). Toda peça da casa com ferro fundido perde partes de ferro
 * com o C4 a 0,8 m; a 2 m a pressão refletida (529 kPa) fica abaixo da resistência da placa (1 031 kPa) e nada quebra. E nenhuma peça com material frágil
 * que não seja vidro (ferro fundido, louça, pedra, tijolo, concreto) perde parte desse material com uma granada a 5 m. O vidro fica fora: a 5 m a granada dá
 * 28,5 kPa refletidos, acima dos 3,4 a 14 kPa em que vidraças quebram nos ensaios, e o espelho do armário de banheiro quebra.
 */
import { describe, expect, it } from 'vitest'
import { makeRoom } from '../helpers'
import { householdArea, householdItems, runFor } from '../support/household-room'

const BRITTLE_BUT_GLASS = new Set(['cast_iron', 'ceramic', 'stone', 'brick', 'concrete', 'plaster', 'mortar', 'cobble', 'paver'])
const CAST_IRON = 'cast_iron'

type Charge = { readonly energy?: number; readonly lethalRadius?: number; readonly injuryRadius?: number; readonly tnt?: number }
type Area = Awaited<ReturnType<typeof householdArea>>

/** The parts of `material` (or any brittle one) a piece loses with `charge` set off `distance` metres beside it, at 0.3 m from the floor. */
const brokenBy = (area: Area, type: string, shot: { readonly charge: string; readonly distance: number }, materials: ReadonlySet<string>): number => {
  const room = makeRoom({ scenery: { table: null, shelf: null } })
  room.loadModule(area)
  const piece = room.spawn(type, [0, 0, -8], 0)
  runFor(room, 0.2)
  const before = new Set(room.world.ids())
  const def = room.arsenal.explosives.get(shot.charge) as unknown as Charge
  const point: [number, number, number] = [piece.root.position.x + shot.distance, 0.3, piece.root.position.z]
  room.world.explode(point, def.energy ?? 0, Math.max(def.lethalRadius ?? 3, def.injuryRadius ?? 3), 'player', { ...room.blast(), charge: { tnt: def.tnt ?? 0.1 } })
  runFor(room, 1)
  const parts = [piece.objectId, ...room.world.ids().filter((id) => !before.has(id))].flatMap((id) => room.world.state(id)?.parts ?? [])
  return parts.filter((part) => part.status === 'broken' && materials.has(part.material)).length
}

/** The household pieces with a part of one of `materials`. */
const piecesOf = async (area: Area, materials: ReadonlySet<string>): Promise<readonly string[]> => {
  const types: string[] = []
  for (const item of await householdItems()) {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    room.loadModule(area)
    const piece = room.spawn(item.id, [0, 0, -8], 0)
    if ((room.world.state(piece.objectId)?.parts ?? []).some((part) => materials.has(part.material))) types.push(item.id)
  }
  return types
}

describe('grupo G: placa frágil quebra no limite elástico sob explosão', () => {
  it('toda peça com ferro fundido perde partes de ferro com o C4 a 0,8 m, e nenhuma a 2 m', async () => {
    const area = await householdArea()
    const iron = new Set([CAST_IRON])
    const types = await piecesOf(area, iron)
    expect(types, 'peças com ferro fundido').toContain('wood_stove')
    for (const type of types) {
      // no código antigo: 0 de 19 partes do fogão a lenha a 0,8 m
      expect(brokenBy(area, type, { charge: 'c4', distance: 0.8 }, iron), `${type}: C4 a 0,8 m`).toBeGreaterThan(0)
      expect(brokenBy(area, type, { charge: 'c4', distance: 2 }, iron), `${type}: C4 a 2 m`).toBe(0)
    }
  }, 600_000)

  it('nenhuma peça com material frágil que não seja vidro perde parte dele com uma granada a 5 m', async () => {
    const area = await householdArea()
    const types = await piecesOf(area, BRITTLE_BUT_GLASS)
    expect(types.length, 'peças com material frágil que não é vidro').toBeGreaterThanOrEqual(12)
    const wrong = types.filter((type) => brokenBy(area, type, { charge: 'm67', distance: 5 }, BRITTLE_BUT_GLASS) > 0)
    expect(wrong).toEqual([])
  }, 600_000)
})

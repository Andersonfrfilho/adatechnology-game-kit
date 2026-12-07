/**
 * Varredura do grupo D (docs/checklist-ajustes.md §5, "pia destruída: sobra uma base fina sem apoio de pé segurando a torneira"; regra §12). O encanamento (ralo,
 * sifão) pende da cuba e da parede e não segura nada: no código antigo a montagem colava o sifão na cuba e no rodapé como qualquer peça que encosta, e com o
 * gabinete quebrado a cuba, a tira do tampo e a torneira ficavam no ar presas só pelo sifão. Todo tipo da casa com cuba desenha o ralo como encaixe
 * (`HouseholdApi.fitting`), e, quebrado tudo menos o que é preso ao chão, os canos e o que eles tocam, nada do que os canos tocam fica no ar.
 */
import { describe, expect, it } from 'vitest'
import { createHouseholdAssemblies } from '@adatechnology/game-interactables-household'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

const SECONDS = 4

describe('grupo D: o encanamento não segura a cuba', () => {
  it('toda peça da casa com encanamento: sem o gabinete, o que só os canos tocam cai', async () => {
    const assemblies = createHouseholdAssemblies()
    const area = await householdArea()
    const types = new Set(assemblies.household('en').types.map((def) => def.id))
    // as peças que desenham encanamento (a pia da cozinha, a do banheiro, as bancadas gourmet); no código antigo nenhuma: o ralo era peça de carga
    const basins = area.items('en').filter((item) => types.has(item.id) && assemblies.assemble('en', item.id).pieces.some((piece) => piece.fitting))
    expect(basins.map((item) => item.id).length, 'peças com encanamento desenhado como encaixe').toBeGreaterThanOrEqual(4)
    const wrong: string[] = []
    for (const item of basins) {
      const { destructible } = assemblies.assemble('en', item.id)
      const fittingIds = new Set(assemblies.assemble('en', item.id).pieces.filter((piece) => piece.fitting).map((piece) => piece.id))
      const hosts = new Set(destructible.joints.flatMap((joint) => (fittingIds.has(joint.a) && !fittingIds.has(joint.b) ? [joint.b] : fittingIds.has(joint.b) && !fittingIds.has(joint.a) ? [joint.a] : [])))
      const anchored = new Set(destructible.parts.filter((part) => part.anchored).map((part) => part.id))
      // o que se une direto a uma peça presa (o fundo do gabinete no rodapé) tem apoio próprio: só conta o que os canos são o único caminho a segurar
      for (const joint of destructible.joints) if (!joint.tears && (anchored.has(joint.a) || anchored.has(joint.b))) hosts.delete(anchored.has(joint.a) ? joint.b : joint.a)
      const room = makeRoom({ scenery: { table: null, shelf: null } })
      room.loadModule(area)
      const piece = room.spawn(item.id, [0, 0, -8], 0)
      runFor(room, 0.2)
      const ownerOf = (partId: string): string | undefined => room.world.ids().find((objectId) => room.world.state(objectId)?.parts.some((part) => part.id === partId))
      for (const part of destructible.parts) {
        if (anchored.has(part.id) || fittingIds.has(part.id) || hosts.has(part.id)) continue
        for (let blow = 0; blow < 16; blow++) {
          const owner = ownerOf(part.id)
          if (!owner || room.world.part(owner, part.id)?.status === 'broken') break
          room.world.hitPart(owner, part.id, { type: 'blunt', point: [piece.root.position.x, 1, piece.root.position.z], energy: 3e7, radius: 1 })
        }
        runFor(room, 0.05)
      }
      runFor(room, SECONDS)
      // presa = no mesmo grupo de uma parte presa ao chão, ainda inteira: o mundo a segura onde está
      const held = [...hosts].filter((partId) => {
        if (anchored.has(partId)) return false
        const owner = ownerOf(partId)
        const state = owner ? room.world.state(owner) : undefined
        if (!state || state.parts.find((part) => part.id === partId)?.status === 'broken') return false
        const group = state.groups.find((members) => members.includes(partId)) ?? []
        return group.some((member) => anchored.has(member) && state.parts.find((part) => part.id === member)?.status !== 'broken')
      })
      if (held.length > 0) wrong.push(`${item.id}: presas no ar só pelo encanamento: ${held.join(', ')}`)
    }
    expect(wrong, `${wrong.length} de ${basins.length} peças com cuba:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})

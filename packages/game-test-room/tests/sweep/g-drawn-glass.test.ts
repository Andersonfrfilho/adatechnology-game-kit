/**
 * Varredura do grupo G (lista de defeitos §8.4.3, "fogão a lenha: nem tiro nem explosão fazem nada"). O vidro desenhado dentro de uma parte móvel (a janela da porta
 * do fogão a lenha) era uma parte só com o ferro da porta: o `specFromObject3D` junta as malhas da mesma parte e fica com o material da maior, e um tiro de 9 mm na
 * janela só riscava ferro fundido. A janela é uma parte de vidro que gira com a porta: um 9 mm a quebra, e a granada M67 a 1 m também (a 2 m só a trinca: lá a pressão
 * refletida da M67, uns 0,15 MPa por Kingery-Bulmash para 0,23 kg de TNT, fica no limite de ruptura de uma vidraça de 4 mm).
 *
 * As placas de ferro de 2 cm não quebram com um tiro, e isso é física, não defeito: a bala de 7,62 mm leva 8 N·s, que dão a uma placa de 6 kg cerca de 5 J no sistema
 * de um grau de liberdade de Biggs, e a placa pede 167 J para romper no limite elástico (`failureWork`). Com a granada as placas quebram a 0,5 m (`g-brittle-blast`).
 *
 * Guarda de catálogo: todo vidro desenhado de toda peça da casa é atingido como vidro, menos as peças da dívida antiga (só diminui).
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

type Area = Awaited<ReturnType<typeof householdArea>>
type Charge = { readonly energy?: number; readonly lethalRadius?: number; readonly injuryRadius?: number; readonly tnt?: number }

/** The pieces whose drawn glass is still one part with the metal, MDF or plastic around it (a door, the lantern's globe in its body): debt that only shrinks. */
const GLASS_DEBT = new Set(['bathroom_cabinet', 'lantern_lamp', 'microwave', 'power_meter', 'service_entrance', 'stove', 'wardrobe'])
const GLASS = new Set(['glass', 'tempered_glass'])
/** 9x19 FMJ: 500 J, 3 mm of steel (`game-weapons` ammo.json). */
const NINE_MM = { energy: 500, caliber: 9, penetration: { steel: 3, concrete: 25, brick: 50, wood: 80 } }

const stove = (area: Area) => {
  const room = makeRoom({ scenery: { table: null, shelf: null } })
  room.loadModule(area)
  const piece = room.spawn('wood_stove', [0, 0, -8], 0)
  runFor(room, 0.2)
  piece.root.updateMatrixWorld(true)
  let window: THREE.Object3D | undefined
  piece.root.traverse((node) => { if ((node as THREE.Mesh).isMesh && node.userData.material === 'glass') window = node })
  const center = new THREE.Box3().setFromObject(window!).getCenter(new THREE.Vector3())
  return { room, piece, center: [center.x, center.y, center.z] as Vec3 }
}

const glassOf = (room: ReturnType<typeof makeRoom>, objectId: string) => room.world.state(objectId)?.parts.find((part) => part.id === 'firebox_glass')

describe('grupo G: vidro desenhado numa parte móvel quebra como vidro', () => {
  it('um 9 mm na janela do fogão a lenha quebra o vidro', async () => {
    const { room, piece, center } = stove(await householdArea())
    expect(glassOf(room, piece.objectId)?.material, 'a janela é uma parte de vidro').toBe('glass')
    const [hit] = room.world.shoot([center[0], center[1], center[2] + 2], [0, 0, -1], NINE_MM.energy, NINE_MM.caliber, 'player', { penetration: NINE_MM.penetration })
    runFor(room, 0.3)
    expect(hit?.part).toBe('firebox_glass')
    expect(glassOf(room, piece.objectId)?.status).toBe('broken')
  }, 120_000)

  it('a granada M67 a 1 m da frente quebra a janela', async () => {
    const area = await householdArea()
    for (const distance of [1]) {
      const { room, piece, center } = stove(area)
      const def = room.arsenal.explosives.get('m67') as unknown as Charge
      room.world.explode([center[0], 0.3, center[2] + distance], def.energy ?? 0, Math.max(def.lethalRadius ?? 3, def.injuryRadius ?? 3), 'player', { ...room.blast(), charge: { tnt: def.tnt ?? 0.1 } })
      runFor(room, 1)
      expect(glassOf(room, piece.objectId)?.status, `M67 a ${distance} m`).toBe('broken')
    }
  }, 120_000)

  it('a janela gira com a porta', async () => {
    const { room, piece, center } = stove(await householdArea())
    room.look([center[0], 1.2, center[2] + 1.2], center)
    expect(room.useLeaf(piece.objectId, 'firebox_door')).toBe(true)
    runFor(room, 4)
    expect(room.leafOpening(piece.objectId, 'firebox_door')).toBeGreaterThan(0.9)
    const hit = room.world.raycast([center[0], center[1], center[2] + 1], [0, 0, -1], 2)
    // the door swung open: a ray straight through the opening no longer meets the pane where it stood shut
    expect(hit?.part === 'firebox_glass' && Math.abs(hit.point[2] - center[2]) < 0.02).toBe(false)
  }, 120_000)

  it('todo vidro desenhado de peça da casa é atingido como vidro (menos a dívida antiga)', async () => {
    const area = await householdArea()
    const wrong: string[] = []
    const debt = new Set<string>()
    for (const item of area.items('en')) {
      const room = makeRoom({ scenery: { table: null, shelf: null } })
      room.loadModule(area)
      const piece = room.spawn(item.id, [0, 0, -8], 0)
      runFor(room, 0.1)
      piece.root.updateMatrixWorld(true)
      const parts = room.world.state(piece.objectId)?.parts ?? []
      const panes: THREE.Mesh[] = []
      piece.root.traverse((node) => { if ((node as THREE.Mesh).isMesh && node.visible && node.userData.material === 'glass') panes.push(node as THREE.Mesh) })
      for (const pane of panes) {
        const box = new THREE.Box3().setFromObject(pane)
        const size = box.getSize(new THREE.Vector3()).toArray()
        const thin = size.indexOf(Math.min(...size))
        // a hit counts on the pane when it is over its face and at most 5 cm before it
        const reach = new THREE.Vector3(0.001, 0.001, 0.001).setComponent(thin, 0.05)
        const bounds = box.clone().expandByVector(reach)
        const c = box.getCenter(new THREE.Vector3())
        const found: string[] = []
        // a 1 J shot straight at the pane from either face (the shot meets what is drawn, a ray meets the box of a part): drawn glass is glass when one face is met as glass
        for (const sign of [1, -1]) {
          const d = [0, 0, 0] as [number, number, number]
          d[thin] = sign
          const [hit] = room.world.shoot([c.x - d[0] * 0.6, c.y - d[1] * 0.6, c.z - d[2] * 0.6], d, 1, 1, 'player')
          if (!hit?.point || hit.object !== piece.objectId || !bounds.containsPoint(new THREE.Vector3(...hit.point))) continue
          found.push(`${hit.part} (${parts.find((part) => part.id === hit.part)?.material ?? ''})`)
          if (GLASS.has(parts.find((part) => part.id === hit.part)?.material ?? '')) found.length = 0
          if (found.length === 0) break
        }
        if (found.length === 0) continue
        if (GLASS_DEBT.has(item.id)) debt.add(item.id)
        else wrong.push(`${item.id}: vidro desenhado atingido como ${found.join(', ')}`)
      }
    }
    expect(wrong).toEqual([])
    // the debt only shrinks: a piece fixed leaves the list
    expect([...GLASS_DEBT].filter((id) => !debt.has(id))).toEqual([])
  }, 900_000)
})

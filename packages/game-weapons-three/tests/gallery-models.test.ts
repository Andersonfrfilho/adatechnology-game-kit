import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { assertMatchesGolden, createGoldenRecord, snapshotScene } from '@adatechnology/golden-tool'
import type { GoldenRecord, SceneNodeLike } from '@adatechnology/golden-tool'
import { createArsenal } from '@adatechnology/game-weapons'
import { MODEL_ENTRIES, buildWeaponModelById } from '../src/models'
import { buildCartridge, cartridgeShape } from '../src/models/cartridge'
import { modelKit } from '../src/models/kit'
import goldenModels from './fixtures/team-golden/gallery-models.json'
import goldenHashes from './fixtures/team-golden/gallery-model-hashes.json'

// Recorded from the Galeria 3D do Arsenal with tools/golden/captures/arsenal-models.js (three r128, seed 1): the page's own builders, hashed node by node.
// The page keeps its colours in linear values by hand (`convertSRGBToLinear`) and reads them back with r128's truncating `getHexString`; r160 converts
// by itself and rounds, so the SDK side reads the same linear values the same way. Node names are the SDK's own addition and are left out of the hash.
const legacyHex = (color: THREE.Color): string => (`000000${(((color.r * 255) << 16) ^ ((color.g * 255) << 8) ^ ((color.b * 255) << 0)).toString(16)}`).slice(-6)

const asGalleryNode = (node: THREE.Object3D): SceneNodeLike => {
  const mesh = node as THREE.Mesh
  const material = mesh.material as THREE.MeshStandardMaterial | undefined
  return {
    type: node.type,
    name: node.name,
    visible: node.visible,
    position: node.position,
    quaternion: node.quaternion,
    scale: node.scale,
    traverse: (visit) => node.traverse((child) => visit(asGalleryNode(child))),
    ...(mesh.geometry ? { geometry: mesh.geometry } : {}),
    ...(material ? { material: { type: material.type, color: { getHexString: () => legacyHex(material.color) }, opacity: material.opacity } } : {}),
  }
}

const ids = Object.keys(MODEL_ENTRIES)
const arsenal = createArsenal({ rules: { faults: false } })
const sceneOf = (id: string): SceneNodeLike => {
  const model = buildWeaponModelById(THREE, id)
  if (!model) throw new Error(`no model for ${id}`)
  return asGalleryNode(model.root)
}

// Owner decision (2026-10-24): the data wins over the page. The S&W 686 holds 7 rounds, so its cylinder draws 7 chambers where the page draws 6 for every revolver.
// Owner decision (2026-11-06): the models that diverged from the photo of the real weapon are redrawn from it (the Desert Eagle's barrel block, guard and grip; the SVD's thumbhole stock and wooden handguard; the sporter stock of the bolt-action rifles; the Kalashnikov's wedge stock, stamped receiver and banana magazine).
const OWNER_DEVIATIONS: ReadonlySet<string> = new Set(['sw_686', 'desert_eagle_mark_xix', 'svd_dragunov', 'remington_700', 'hunting_rifle_30_06', 'm24_sws', 'steyr_ssg_69', 'ak_47', 'akm', 'ak_74'])

// Owner decision (2026-11-12, CLAUDE.md §13): a part drawn flush with another z-fights, so it now sits 1–2 mm off it or stops where the other begins.
// The parts, their materials and the weapon's size stay the page's; only the sizes and positions of the flush parts moved, so the node-by-node hash differs.
const Z_FIGHTING_FIXES: ReadonlySet<string> = new Set(['glock_17', 'glock_18', 'glock_19', 'taurus_g2c', 'taurus_ts9', 'beretta_92fs', 'sig_sauer_p226', 'cz_75', 'taurus_pt100', 'colt_m1911', 'makarov_pm', 'fn_five_seven', 'hk_mp5a3', 'taurus_smt9', 'hk_ump_45', 'uzi', 'fn_p90', 'kriss_vector', 'thompson_m1a1', 'cz_scorpion_evo_3', 'mac_10', 'remington_870', 'mossberg_500', 'cbc_pump_military_3_0', 'benelli_m4', 'franchi_spas_12', 'kel_tec_ksg', 'saiga_12', 'aa_12', 'ak_12', 'imbel_ia2', 'taurus_t4', 'colt_m4a1', 'colt_m16a2', 'hk416', 'steyr_aug_a1', 'fn_fal', 'hk_g3a3', 'sks', 'm14_ebr', 'fn_scar_h', 'knights_sr_25_mk11', 'hk_psg_1', 'barrett_mrad', 'cheytac_m200', 'mosin_nagant_91_30', 'accuracy_awm', 'sako_trg_42', 'barrett_m82a1', 'ruger_10_22', 'cbc_7022', 'cbc_122', 'winchester_1894', 'rossi_puma', 'fn_minimi', 'pkm', 'm60', 'm72_law', 'carl_gustaf_m4'])
// A sight block stands on the measured surface under it, not on a nominal height: the revolver's front sight was 12 mm over the barrel it sits on.
const SIGHTS_SEATED: ReadonlySet<string> = new Set(['taurus_82', 'sw_model_29'])
// Coordinator decision (2026-12-06): sights are drawn as real ones, so the eye aimed through them sees the target: an optic is an open tube round its glass (the page drew the
// RPG-7's PGO-7 as a solid box and eyecup) and a rear aperture has its hole (the AT4's pop-up rear sight, a solid block on the page). Only the sights changed; the weapon's other
// parts, materials and size stay the page's.
const OPEN_SIGHTS: ReadonlySet<string> = new Set(['rpg_7', 'at4'])
// Owner decision (2026-12-28): every barrel is open at the muzzle, where the page drew a solid end; the triggers of the two flamethrowers also come out of their boxes instead of hanging under them.
const OPEN_BORES: ReadonlySet<string> = new Set(['boito_double_barrel', 'browning_m2', 'm2_flamethrower', 'improvised_flamethrower'])
const Z_FIGHTING_CARTRIDGE_FIXES: ReadonlySet<string> = new Set(['22lr', '38spl', '357mag', '44mag', '12ga_00buck', '30_30', '7_62x54r'])

// The MP5A3 is drawn by its own builder (`smg-mp5.ts`) at the length of its operator's manual (spec 033, facts with their sources), not the 700 mm of the team page.
const REMEASURED: Readonly<Record<string, number>> = { hk_mp5a3: 660 }

type Recorded = { type: string; data: { index: number; name: string; caliber?: string; length?: number; barrel?: number } }

describe('Galeria 3D do Arsenal: weapon models', () => {
  const golden = goldenModels as unknown as GoldenRecord
  const representatives = (golden.events as unknown as Recorded[]).filter((event) => event.type === 'weapon')

  for (const { data } of representatives) {
    const id = ids[data.index] as string
    if (OWNER_DEVIATIONS.has(id) || Z_FIGHTING_FIXES.has(id) || SIGHTS_SEATED.has(id) || OPEN_SIGHTS.has(id) || OPEN_BORES.has(id)) continue
    it(`${data.name} (${id}) is the same model node by node: shapes, colours, transforms`, () => {
      expect(MODEL_ENTRIES[id]).toMatchObject({ caliber: data.caliber, length: REMEASURED[id] ?? data.length, barrel: data.barrel })
      const label = `weapon_${String(data.index).padStart(2, '0')}`
      const sdk = createGoldenRecord({ name: golden.name, seed: golden.seed, events: golden.events, scenes: { [label]: sceneOf(id) }, hashOptions: { ignoreNames: true } })
      assertMatchesGolden({ ...golden, scenes: { [label]: golden.scenes[label] as GoldenRecord['scenes'][string] } }, sdk)
    })
  }

  it('all 77 gallery weapons hash like the page, and the weapon of the gallery behind each id is the one the table names', () => {
    const recorded = goldenHashes as unknown as GoldenRecord
    const mismatches: string[] = []
    ;(recorded.events as unknown as Recorded[])
      .filter((event) => event.type === 'weapon')
      .forEach(({ data }) => {
        const id = ids[data.index] as string
        expect(MODEL_ENTRIES[id]).toMatchObject({ caliber: data.caliber, length: REMEASURED[id] ?? data.length, barrel: data.barrel })
        if (OWNER_DEVIATIONS.has(id) || Z_FIGHTING_FIXES.has(id) || SIGHTS_SEATED.has(id) || OPEN_SIGHTS.has(id) || OPEN_BORES.has(id)) return
        const snapshot = snapshotScene(sceneOf(id), { ignoreNames: true })
        const expected = recorded.scenes[`weapon_${String(data.index).padStart(2, '0')}`]
        if (snapshot.hash !== expected?.hash || snapshot.objects !== expected.objects) mismatches.push(`${id}: ${expected?.hash}/${expected?.objects} -> ${snapshot.hash}/${snapshot.objects}`)
      })
    expect(mismatches).toEqual([])
  })

  it('a revolver draws as many chambers as the weapon holds: 7 on the S&W 686 (owner decision), 6 on the others', () => {
    const chambersOf = (id: string): number => buildWeaponModelById(THREE, id)?.parts.chambers?.length ?? 0
    expect(arsenal.weapons.get('sw_686')?.action).toMatchObject({ magazine: 7 })
    expect(chambersOf('sw_686')).toBe(7)
    for (const id of ['taurus_82', 'sw_model_29']) expect(chambersOf(id), id).toBe(6)
    const model = buildWeaponModelById(THREE, 'sw_686')
    expect(snapshotScene(asGalleryNode(model!.root), { ignoreNames: true }).hash).not.toBe(goldenHashes.scenes.weapon_14?.hash)
  })

  it('the variant of a weapon is built like the weapon', () => {
    const variant = buildWeaponModelById(THREE, 'remington_700_300wm')
    const base = buildWeaponModelById(THREE, 'remington_700')
    expect(snapshotScene(asGalleryNode(variant!.root), { ignoreNames: true }).hash).toBe(snapshotScene(asGalleryNode(base!.root), { ignoreNames: true }).hash)
  })
})

// the page's cartridge list, by name, and the calibre of the SDK each one is
const CARTRIDGES: Record<string, string> = {
  '.22 LR': '22lr', '.380 ACP': '380acp', '9×18 Makarov': '9x18', '9×19 mm': '9x19', '.40 S&W': '40sw', '.45 ACP': '45acp', '5,7×28 mm': '5_7x28', '.38 SPL': '38spl',
  '.357 Magnum': '357mag', '.44 Magnum': '44mag', '.50 AE': '50ae', '12 ga': '12ga_00buck', '5,56×45 mm': '5_56x45', '5,45×39 mm': '5_45x39', '7,62×39 mm': '7_62x39',
  '.30-30 Win': '30_30', '7,62×51 mm': '7_62x51', '7,62×54R': '7_62x54r', '.30-06': '30_06', '.300 Win Mag': '300wm', '.338 Lapua': '338lapua', '.50 BMG': '50bmg',
}

// The page draws the .50 BMG bullet 13,0 mm; the SDK keeps the real 12,7 mm (decision A6 of the data task), the only difference of the list.
const PAGE_BULLET_MM: Record<string, number> = { '50bmg': 13 }

describe('Galeria 3D do Arsenal: cartridges per calibre', () => {
  const recorded = goldenHashes as unknown as GoldenRecord
  for (const event of (recorded.events as unknown as Recorded[]).filter((entry) => entry.type === 'cartridge')) {
    const calibreId = CARTRIDGES[event.data.name] as string
    if (Z_FIGHTING_CARTRIDGE_FIXES.has(calibreId)) continue
    it(`${event.data.name} is built from the dimensions of ${calibreId}`, () => {
      const caliber = arsenal.calibers.get(calibreId)
      expect(caliber?.cartridge).toBeDefined()
      const dims = { ...caliber!.cartridge!, ...(PAGE_BULLET_MM[calibreId] ? { projectileDiameter: PAGE_BULLET_MM[calibreId] } : {}) }
      const snapshot = snapshotScene(asGalleryNode(buildCartridge(modelKit(THREE), dims, cartridgeShape(caliber!, dims))), { ignoreNames: true })
      const expected = recorded.scenes[`cartridge_${String(event.data.index).padStart(2, '0')}`]
      expect(snapshot).toMatchObject({ hash: expected?.hash, objects: expected?.objects })
    })
  }
})

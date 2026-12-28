import { deepMerge } from '@adatechnology/game-contracts'
import type { DeepPartial } from '@adatechnology/game-contracts'

/** Locales shipped with the package. Unknown locales fall back to `en`. */
export type WeaponsLocale = 'en' | 'pt-BR'

export interface WeaponsStrings {
  /** Display name of each weapon id. */
  weapons: Record<string, string>
  /** Display name of each fire mode. */
  modes: Record<string, string>
  /** Display name of each weapon category. */
  categories: Record<string, string>
  /** Display name of each explosive id. */
  explosives: Record<string, string>
  /** Display name of each weapon fault. */
  faults: Record<string, string>
  /** Display name of each weapon condition. */
  conditions: Record<string, string>
}

const modesEn = { single: 'single action', semi: 'semi-automatic', burst: 'burst', auto: 'automatic', pump: 'pump action', bolt: 'bolt action', lever: 'lever action', break: 'break action', volley: 'volley' }
const categoriesEn = {
  pistol: 'pistol', revolver: 'revolver', smg: 'submachine gun', rifle: 'rifle', carbine: 'carbine', sniper: 'sniper rifle', shotgun: 'shotgun',
  bow: 'bow', crossbow: 'crossbow', melee_blunt: 'blunt melee', melee_blade: 'bladed melee', flame: 'flame', heat: 'heat', throwable: 'throwable',
  tool: 'tool', extinguisher: 'extinguisher', hand: 'hand', dmr: 'marksman rifle', hunting: 'hunting rifle', machine_gun: 'machine gun', launcher: 'launcher', pdw: 'PDW (personal defence weapon)',
  assault_rifle: 'assault rifle', battle_rifle: 'battle rifle', light_machine_gun: 'light machine gun', general_machine_gun: 'general-purpose machine gun', heavy_machine_gun: 'heavy and mounted machine gun',
}
const faultsEn = { misfire: 'misfire', stovepipe: 'stovepipe', double_feed: 'double feed', failure_to_extract: 'failure to extract' }
const conditionsEn = { new: 'new', used: 'used', worn: 'worn', rusty: 'rusty' }

export const locales: Record<WeaponsLocale, WeaponsStrings> = {
  en: {
    weapons: {
      hand: 'Hand', kick: 'Kick', shove: 'Shove', pistol_9mm: '9 mm service pistol', pistol_45: '.45 ACP pistol', pistol_22: '.22 LR pistol', revolver_357: '.357 Magnum revolver',
      revolver_38: '.38 Special revolver', smg_9mm: '9 mm submachine gun', carbine_22: '.22 LR carbine', rifle_5_56: '5.56 mm assault rifle',
      rifle_7_62x39: '7.62×39 mm assault rifle', rifle_bolt_308: '.308 bolt-action rifle', sniper_338: '.338 Lapua sniper rifle',
      anti_materiel_50: '.50 BMG anti-materiel rifle', shotgun_pump_12: '12 gauge pump-action shotgun', shotgun_double_12: '12 gauge double-barrel shotgun',
      shotgun_semi_12: '12 gauge semi-automatic shotgun', bow_compound: 'Compound bow', crossbow: 'Crossbow', hammer: 'Hammer', sledgehammer: 'Sledgehammer', shovel: 'Shovel',
      baseball_bat: 'Baseball bat', crowbar: 'Crowbar', machete: 'Machete', axe: 'Axe', knife: 'Knife', fists: 'Fists', lighter: 'Lighter',
      flamethrower: 'Flamethrower', molotov: 'Molotov cocktail', cutting_torch: 'Oxy-fuel cutting torch', blowtorch: 'Blowtorch',
      frag_grenade: 'Fragmentation grenade', pipe_bomb: 'Pipe bomb', screwdriver: 'Screwdriver', wrench: 'Wrench', pry_bar: 'Pry bar', hacksaw: 'Hacksaw',
      utility_knife: 'Utility knife', claw_hammer: 'Claw hammer', extinguisher: 'Fire extinguisher',
      boito_double_barrel: 'Boito double-barrel', hunting_rifle_30_06: '.30-06 hunting rifle', m2_flamethrower: 'M2 flamethrower', improvised_flamethrower: 'Improvised flamethrower',
      m79: 'M79 grenade launcher',
      m203: 'M203 grenade launcher', gp_25: 'GP-25 grenade launcher', ag36: 'AG36 grenade launcher', flashbang: 'Flashbang', dynamite: 'Dynamite',
      c4: 'C4 charge', claymore: 'Claymore mine', tactical_knife: 'Tactical knife', meat_cleaver: 'Meat cleaver', hatchet: 'Hatchet', nail_bat: 'Nail bat',
      iron_pipe: 'Iron pipe', pickaxe: 'Pickaxe', sickle: 'Sickle', police_baton: 'Police baton', cast_iron_skillet: 'Cast iron skillet',
      improvised_spear: 'Improvised spear', chainsaw: 'Chainsaw', recurve_bow: 'Recurve bow', slingshot: 'Slingshot', m134: 'M134 Minigun',
      semtex: 'Semtex charge', smoke_grenade: 'M18 smoke grenade', kabar: 'KA-BAR combat knife', katana: 'Katana', brass_knuckles: 'Brass knuckles',
    },
    modes: modesEn,
    categories: categoriesEn,
    explosives: {
      m67: 'M67 fragmentation grenade', molotov: 'Molotov cocktail', pipe_bomb: 'Pipe bomb', propane_p13: 'P13 propane cylinder', dynamite: 'Dynamite', c4: 'C4 charge',
      claymore: 'Claymore mine', flashbang: 'Flashbang', semtex: 'Semtex charge', smoke_grenade: 'M18 colored smoke grenade', m79_40mm: '40 mm grenade', m72_66mm: '66 mm HEAT rocket', at4_84mm: '84 mm HEAT rocket',
      pg7v: 'PG-7V rocket', carl_gustaf_84mm: '84 mm HE/HEAT round', fuel_barrel: 'Fuel barrel', car_fuel_tank: 'Car fuel tank',
      fuel_pump: 'Fuel pump', fuel_station_tank: 'Fuel station tank',
    },
    faults: faultsEn,
    conditions: conditionsEn,
  },
  'pt-BR': {
    weapons: {
      hand: 'mão', kick: 'chute', shove: 'empurrão', pistol_9mm: 'pistola 9 mm', pistol_45: 'pistola .45', pistol_22: 'pistola .22', revolver_357: 'revólver .357', revolver_38: 'revólver .38',
      smg_9mm: 'submetralhadora 9 mm', carbine_22: 'carabina .22', rifle_5_56: 'fuzil 5,56', rifle_7_62x39: 'fuzil 7,62×39', rifle_bolt_308: 'fuzil de ferrolho .308',
      sniper_338: 'fuzil de precisão .338', anti_materiel_50: 'fuzil antimaterial .50', shotgun_pump_12: 'espingarda de repetição calibre 12',
      shotgun_double_12: 'espingarda de dois canos calibre 12', shotgun_semi_12: 'espingarda semiautomática calibre 12', bow_compound: 'arco composto',
      crossbow: 'besta', hammer: 'martelo', sledgehammer: 'marreta', shovel: 'pá', baseball_bat: 'taco de beisebol', crowbar: 'pé de cabra', machete: 'facão', axe: 'machado',
      knife: 'faca', fists: 'punhos', lighter: 'isqueiro', flamethrower: 'lança-chamas', molotov: 'coquetel molotov', cutting_torch: 'maçarico de corte',
      blowtorch: 'maçarico', frag_grenade: 'granada de fragmentação', pipe_bomb: 'bomba caseira', screwdriver: 'chave de fenda', wrench: 'chave inglesa',
      pry_bar: 'alavanca', hacksaw: 'serra de arco', utility_knife: 'estilete', claw_hammer: 'martelo de unha', extinguisher: 'extintor',
      boito_double_barrel: 'Boito (2 canos)', hunting_rifle_30_06: 'Rifle de caça .30-06', m2_flamethrower: 'Lança-chamas M2', improvised_flamethrower: 'Lança-chamas caseiro',
      m79: 'Lança-granadas M79',
      m203: 'Lança-granadas M203', gp_25: 'Lança-granadas GP-25', ag36: 'Lança-granadas AG36', flashbang: 'granada de luz', dynamite: 'dinamite',
      c4: 'C4 com detonador', claymore: 'mina Claymore', tactical_knife: 'faca tática', meat_cleaver: 'cutelo', hatchet: 'machadinha', nail_bat: 'taco com pregos',
      iron_pipe: 'cano de ferro', pickaxe: 'picareta', sickle: 'foice', police_baton: 'cassetete', cast_iron_skillet: 'frigideira de ferro',
      improvised_spear: 'lança improvisada', chainsaw: 'motosserra', recurve_bow: 'arco recurvo', slingshot: 'estilingue', m134: 'Minigun M134',
      semtex: 'Semtex com detonador', smoke_grenade: 'granada de fumaça M18', kabar: 'faca KA-BAR', katana: 'espada katana', brass_knuckles: 'soco inglês',
    },
    modes: { single: 'tiro único', semi: 'semiautomático', burst: 'rajada', auto: 'automático', pump: 'repetição', bolt: 'ferrolho', lever: 'alavanca', break: 'basculante', volley: 'salva' },
    categories: {
      pistol: 'pistola', revolver: 'revólver', smg: 'submetralhadora', rifle: 'fuzil', carbine: 'carabina', sniper: 'fuzil de precisão', shotgun: 'espingarda',
      bow: 'arco', crossbow: 'besta', melee_blunt: 'corpo a corpo contundente', melee_blade: 'corpo a corpo cortante', flame: 'chama', heat: 'calor',
      throwable: 'arremessável', tool: 'ferramenta', extinguisher: 'extintor', hand: 'mão', dmr: 'fuzil de precisão semiautomático', hunting: 'arma de caça',
      machine_gun: 'metralhadora', launcher: 'lançador', pdw: 'PDW (arma de defesa pessoal)',
      assault_rifle: 'fuzil de assalto', battle_rifle: 'fuzil de batalha', light_machine_gun: 'metralhadora leve', general_machine_gun: 'metralhadora de uso geral',
      heavy_machine_gun: 'metralhadora pesada e de montagem',
    },
    explosives: {
      m67: 'Granada M67', molotov: 'Coquetel molotov', pipe_bomb: 'Bomba caseira', propane_p13: 'Botijão de gás P13', dynamite: 'Dinamite', c4: 'C4 com detonador',
      claymore: 'Mina Claymore', flashbang: 'Granada de luz', semtex: 'Semtex com detonador', smoke_grenade: 'Granada de fumaça M18', m79_40mm: 'Granada de 40 mm', m72_66mm: 'Foguete HEAT de 66 mm', at4_84mm: 'Foguete HEAT de 84 mm',
      pg7v: 'Foguete PG-7V', carl_gustaf_84mm: 'Projétil de 84 mm (HE/HEAT)', fuel_barrel: 'Barril de combustível', car_fuel_tank: 'Tanque de combustível do carro',
      fuel_pump: 'Bomba de combustível', fuel_station_tank: 'Tanque do posto de gasolina',
    },
    faults: { misfire: 'nega', stovepipe: 'chaminé', double_feed: 'dupla alimentação', failure_to_extract: 'falha de extração' },
    conditions: { new: 'nova', used: 'usada', worn: 'gasta', rusty: 'enferrujada' },
  },
}

export const resolveStrings = (locale: string | undefined, overrides?: DeepPartial<WeaponsStrings>): WeaponsStrings =>
  deepMerge(locales[(locale as WeaponsLocale) ?? 'en'] ?? locales.en, overrides)

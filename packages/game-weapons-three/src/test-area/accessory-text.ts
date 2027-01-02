import type { AccessoryMenuText } from './accessory-menu'

/** The words of the accessory bench, by locale (`en` and `pt-BR`). */
export interface AccessoryText {
  none: string
  mounts: Record<string, string>
  actions: Record<'light' | 'laser' | 'dot' | 'legs' | 'stock' | 'underbarrel', { name: string; hint: string }>
  layers: Record<'attachments' | 'beams', string>
  supported: { name: string; hint: string }
  metrics: Record<'mass' | 'aim' | 'fitted' | 'suppressed', string>
  yes: string
  no: string
  attachments: Record<string, string>
  fitRefused: string
  fitting: string
  removing: string
  broke: string
  noLight: string
  noLaser: string
  noDot: string
  noLegs: string
  legsNeedRest: string
  noStock: string
  noLauncher: string
  menu: AccessoryMenuText
  /** Said once the part is on or off the gun, and when its key turns it. */
  fitted: string
  removed: string
  interrupted: string
  secondsLeft: string
  /** What was chosen while the gun is busy. */
  later: string
  takeOff: string
  dropped: string
  switchedOn: string
  switchedOff: string
  stockFolded: string
  stockOpen: string
  launcherOn: string
  launcherOff: string
  /** Why the gun does not take or give the part, by the rule's refusal. */
  refusals: Record<string, string>
}

export const ACCESSORY_TEXT: Record<string, AccessoryText> = {
  en: {
    none: 'None',
    mounts: { muzzle: 'Muzzle', rail_top: 'Top rail', rail_left: 'Left rail', rail_right: 'Right rail', rail_bottom: 'Bottom rail', underbarrel: 'Under the barrel', magazine: 'Magazine', feed: 'Feed (backpack)', sling: 'Sling', barrel: 'Barrel', stock: 'Stock' },
    actions: {
      light: { name: 'Light on/off (L)', hint: 'Turns the weapon light on or off' },
      legs: { name: 'Legs of the grip in/out (;)', hint: 'Lets the legs out of the grip, or folds them: the gun rests on them only when they are out' },
      laser: { name: 'Laser on/off (K)', hint: 'Turns the laser sight on or off' },
      dot: { name: 'Dot sight on/off (.)', hint: 'Turns the dot of a handgun sight on or off' },
      stock: { name: 'Fold or open the stock (V)', hint: 'Folds or slides the stock in, or opens it' },
      underbarrel: { name: 'Launcher under the barrel (U)', hint: 'Switches the trigger and the reload between the weapon and the launcher under its barrel' },
    },
    layers: { attachments: 'Accessory models', beams: 'Light cone and laser beam' },
    supported: { name: 'Supported (deployed / prone)', hint: 'The weapon rests on something: a bipod then takes its recoil and spread effect' },
    metrics: { mass: 'Weapon mass', aim: 'Time to the sights', fitted: 'Accessories on the weapon', suppressed: 'Suppressed' },
    yes: 'yes',
    no: 'no',
    attachments: {
      stock_870_sporter_walnut: 'One-piece stock, walnut',
      stock_870_sporter_hardwood: 'One-piece stock, hardwood',
      stock_870_sporter_synthetic: 'One-piece stock, synthetic',
      stock_870_pistol_synthetic: 'Pistol grip stock, synthetic',
      suppressor: 'Suppressor',
      oil_filter_suppressor: 'Improvised oil filter suppressor',
      integral_suppressor: 'Integral suppressor',
      muzzle_brake: 'Muzzle brake',
      muzzle_brake_heavy: 'Heavy muzzle brake',
      compensator: 'Compensator',
      red_dot: 'Red dot sight',
      holographic_sight: 'Holographic sight',
      acog_4x: 'ACOG 4x',
      scope_3_9x: 'Rifle scope 3-9x',
      scope_6_24x: 'Rifle scope 6-24x',
      night_vision_scope: 'Night vision scope',
      thermal_scope: 'Thermal scope',
      integral_optic_1_5x: 'Integral 1.5x optic of the AUG',
      integral_optic_3x: 'Integral 3x optic of the G36',
      pso_1: 'PSO-1 scope',
      fixed_scope_10x: 'Fixed 10x scope of the M24',
      vertical_grip: 'Vertical foregrip',
      angled_grip: 'Angled foregrip',
      grip_bipod: 'Vertical foregrip with bipod legs',
      switchable_scope_1_4x: 'Switchable sight 1x/4x',
      aiming_laser: 'Military aiming laser',
      forend_grip_shells: 'Forend with vertical grip and shells',
      forend_grip_shells_mossberg: 'Forend with vertical grip and shells',
      bipod: 'Bipod',
      m203: 'M203 grenade launcher',
      gp_25: 'GP-25 grenade launcher',
      ag36: 'AG36 grenade launcher',
      weapon_light: 'Weapon light',
      laser_sight: 'Laser sight',
      pistol_suppressor: 'Pistol suppressor',
      pistol_red_dot: 'Pistol red dot sight',
      pistol_light: 'Pistol light',
      pistol_laser: 'Pistol laser',
      extended_magazine: 'Extended magazine',
      drum_magazine: 'Drum magazine',
      dual_coupler: 'Dual magazine coupler',
      sawn_off_barrel: 'Sawn-off barrel',
      long_barrel: 'Long barrel',
      sling: 'Sling',
      ammo_backpack: 'Ammunition backpack',
      tripod: 'Tripod mount',
    },
    fitRefused: 'Could not change {mount} of {weapon}: {reason}',
    fitting: 'Fitting {attachment} on {weapon} ({seconds} s)',
    removing: 'Taking {attachment} off {weapon} ({seconds} s)',
    broke: '{attachment} broke on {weapon}',
    noLight: 'No light on this weapon',
    noLaser: 'No laser on this weapon',
    noLegs: 'No grip with legs on this weapon',
    legsNeedRest: 'The legs open only lying down or with something to rest on',
    noDot: 'No dot sight that turns on or off on this weapon',
    noStock: 'This weapon has no stock that folds or slides',
    noLauncher: 'No launcher under the barrel of this weapon',
    menu: { title: 'Accessories', fitted: 'on', keys: 'A number opens a category, then puts a part on or takes it off', turns: 'switches it', back: 'Back', groups: { sights: 'Sights', stock: 'Stock', barrel: 'Barrel', muzzle: 'Muzzle', beams: 'Light and laser', other: 'Others' } },
    fitted: '{attachment} is on {weapon}',
    removed: '{attachment} is off {weapon}',
    interrupted: 'Interrupted: {attachment} on {weapon}',
    secondsLeft: '{seconds} s left',
    later: 'Next: {attachment}',
    takeOff: 'take {attachment} off',
    dropped: 'Interrupted: {attachment} is not changed',
    switchedOn: '{attachment}: on',
    switchedOff: '{attachment}: off',
    stockFolded: 'Stock folded',
    stockOpen: 'Stock open',
    launcherOn: 'Launcher under the barrel in hand',
    launcherOff: 'Back to the weapon',
    refusals: { no_mount: 'the weapon has no place for it', interface: 'it does not fit that mount', caliber: 'wrong calibre', category: 'not for this kind of weapon', occupied: 'the place is taken', blocked: 'another part is in the way', rejected: 'it does not go with what is on', install: 'it takes a workbench', fixed: 'it is part of the weapon', not_fitted: 'it is not on the weapon', unknown: 'unknown part', busy: 'the hands are busy' },
  },
  'pt-BR': {
    none: 'Nenhum',
    mounts: { muzzle: 'Boca do cano', rail_top: 'Trilho superior', rail_left: 'Trilho esquerdo', rail_right: 'Trilho direito', rail_bottom: 'Trilho inferior', underbarrel: 'Sob o cano', magazine: 'Carregador', feed: 'Alimentação (mochila)', sling: 'Bandoleira', barrel: 'Cano', stock: 'Coronha' },
    actions: {
      light: { name: 'Ligar/desligar a lanterna (L)', hint: 'Liga ou desliga a lanterna da arma' },
      legs: { name: 'Abrir/fechar as pernas do punho (;)', hint: 'Solta as pernas de dentro do punho ou recolhe: a arma só se apoia nelas abertas' },
      laser: { name: 'Ligar/desligar o laser (K)', hint: 'Liga ou desliga o laser da arma' },
      dot: { name: 'Ligar/desligar a mira red dot (.)', hint: 'Liga ou desliga o ponto da mira da pistola' },
      stock: { name: 'Dobrar ou abrir a coronha (V)', hint: 'Dobra ou recolhe a coronha, ou a abre' },
      underbarrel: { name: 'Lança-granada sob o cano (U)', hint: 'Passa o gatilho e a recarga entre a arma e o lança-granada sob o cano' },
    },
    layers: { attachments: 'Modelos dos acessórios', beams: 'Cone da lanterna e feixe do laser' },
    supported: { name: 'Apoiado (bipé aberto / deitado)', hint: 'A arma está apoiada: o bipé passa a valer no recuo e na dispersão' },
    metrics: { mass: 'Massa da arma', aim: 'Tempo até a mira', fitted: 'Acessórios na arma', suppressed: 'Silenciada' },
    yes: 'sim',
    no: 'não',
    attachments: {
      stock_870_sporter_walnut: 'Inteiriça, nogueira',
      stock_870_sporter_hardwood: 'Inteiriça, madeira de lei',
      stock_870_sporter_synthetic: 'Inteiriça, polímero preto',
      stock_870_pistol_synthetic: 'Cabo de pistola, polímero preto',
      suppressor: 'Supressor',
      oil_filter_suppressor: 'Supressor de filtro de óleo',
      integral_suppressor: 'Supressor integrado',
      muzzle_brake: 'Freio de boca',
      muzzle_brake_heavy: 'Freio de boca pesado',
      compensator: 'Compensador',
      red_dot: 'Mira red dot',
      holographic_sight: 'Mira holográfica',
      acog_4x: 'ACOG 4×',
      scope_3_9x: 'Luneta 3–9×',
      scope_6_24x: 'Luneta 6–24×',
      night_vision_scope: 'Mira noturna',
      thermal_scope: 'Mira térmica',
      integral_optic_1_5x: 'Mira integrada 1,5×',
      integral_optic_3x: 'Mira integrada 3×',
      pso_1: 'Mira PSO-1',
      fixed_scope_10x: 'Luneta fixa 10×',
      vertical_grip: 'Empunhadura vertical',
      angled_grip: 'Empunhadura angulada',
      grip_bipod: 'Empunhadura vertical com bipé',
      switchable_scope_1_4x: 'Mira de aumento trocável 1x/4x',
      aiming_laser: 'Laser militar de pontaria',
      forend_grip_shells: 'Telha com cabo vertical e cartuchos',
      forend_grip_shells_mossberg: 'Telha com cabo vertical e cartuchos',
      bipod: 'Bipé',
      m203: 'Lança-granada M203',
      gp_25: 'Lança-granada GP-25',
      ag36: 'Lança-granada AG36',
      weapon_light: 'Lanterna',
      laser_sight: 'Laser',
      pistol_suppressor: 'Silenciador de pistola',
      pistol_red_dot: 'Red dot de pistola',
      pistol_light: 'Lanterna de pistola',
      pistol_laser: 'Laser de pistola',
      extended_magazine: 'Carregador estendido',
      drum_magazine: 'Carregador tambor',
      dual_coupler: 'Acoplador de carregadores',
      sawn_off_barrel: 'Cano serrado',
      long_barrel: 'Cano longo',
      sling: 'Bandoleira',
      ammo_backpack: 'Mochila de munição',
      tripod: 'Tripé',
    },
    fitRefused: 'Não deu para mudar {mount} de {weapon}: {reason}',
    fitting: 'Encaixando {attachment} em {weapon} ({seconds} s)',
    removing: 'Tirando {attachment} de {weapon} ({seconds} s)',
    broke: '{attachment} quebrou em {weapon}',
    noLight: 'Esta arma não tem lanterna',
    noLaser: 'Esta arma não tem laser',
    noLegs: 'Esta arma não tem punho com pernas',
    legsNeedRest: 'As pernas só abrem deitado ou com algo para apoiar',
    noDot: 'Esta arma não tem mira red dot que liga e desliga',
    noStock: 'Esta arma não tem coronha que dobre ou recolha',
    noLauncher: 'Esta arma não tem lança-granada sob o cano',
    menu: { title: 'Acessórios', fitted: 'posto', keys: 'O número abre a categoria e depois põe ou tira a peça', turns: 'liga e desliga', back: 'Voltar', groups: { sights: 'Miras', stock: 'Coronha', barrel: 'Cano', muzzle: 'Boca do cano', beams: 'Lanterna e laser', other: 'Outros' } },
    fitted: 'Posto: {attachment} em {weapon}',
    removed: 'Tirado: {attachment} de {weapon}',
    interrupted: 'Interrompido: {attachment} em {weapon}',
    secondsLeft: 'faltam {seconds} s',
    later: 'Depois: {attachment}',
    takeOff: 'tirar {attachment}',
    dropped: 'Interrompido: {attachment} não foi posto',
    switchedOn: 'Ligou: {attachment}',
    switchedOff: 'Desligou: {attachment}',
    stockFolded: 'Coronha dobrada',
    stockOpen: 'Coronha aberta',
    launcherOn: 'Lança-granada sob o cano na mão',
    launcherOff: 'De volta à arma',
    refusals: { no_mount: 'a arma não tem onde pôr', interface: 'não serve nesse encaixe', caliber: 'calibre errado', category: 'não é para esse tipo de arma', occupied: 'o lugar está ocupado', blocked: 'outra peça está no caminho', rejected: 'não combina com o que está posto', install: 'precisa de bancada', fixed: 'faz parte da arma', not_fitted: 'não está na arma', unknown: 'peça desconhecida', busy: 'as mãos estão ocupadas' },
  },
}

export const accessoryTextOf = (locale: string): AccessoryText => ACCESSORY_TEXT[locale] ?? (ACCESSORY_TEXT.en as AccessoryText)

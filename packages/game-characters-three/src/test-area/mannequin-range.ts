import { skeleton as pure } from '@adatechnology/game-characters'
import type { BenchChange, DestructibleImpl, HostEvent, ModuleControl, ModuleHost, TestableModule, Vec3 } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import { AVATAR_CLIPS } from '../avatar/mannequin-avatar'
import type { MannequinAvatar } from '../avatar/mannequin-avatar'
import { createCarryMenu } from './carry-menu'
import type { CarryEntry, CarryMenu } from './carry-menu'
import type { CarriedSlot } from './carry-plan'
import { createDisarmer } from './mannequin-disarmer'
import type { DisarmRules, DisarmWay, Disarmer } from './mannequin-disarmer'
import { createGunsAhead } from './guns-ahead'
import { createRetaker } from './mannequin-retaker'
import type { Retaker } from './mannequin-retaker'
import { createLooseGun } from './loose-gun'
import { createShieldBearer } from './shield-bearer'
import type { ShieldBearer } from './shield-bearer'
import type { LooseGun } from './loose-gun'
import { BACK_KEYS } from './mannequin-about-face'
import { AT_AIM, NOT_CRAWLING, createMannequinGunner } from './mannequin-gunner'
import type { CarriedGun, GunPart, GunnerAction, GunnerGun, GunnerGuns, GunnerSettings, GunnerShield, GunnerShields, GunnerStep, HolsterChoice, MannequinGunner, ShieldBlow } from './mannequin-gunner'
import { readRangeFalls } from './mannequin-range-falls'
import { createMannequinTarget } from './mannequin-target'
import { blowByArms, handOfBlow, handsUseOf, letFall, unsteadyOf } from './mannequin-hands'
import type { DroppedGun } from './mannequin-hands'
import { WOUND_OTHER, WOUND_PLAYER, createBodyWounds, woundControls } from './mannequin-wounds'
import type { BodyWounds } from './mannequin-wounds'
import type { MannequinStruck } from '../mannequin/destructible'
import type { MannequinTarget } from './mannequin-target'
import { aimLookOf } from './mannequin-punch-aim'
import { MANNEQUIN_WHIP as WHIP, createWhipAim } from './mannequin-whip-aim'
import type { WhipLock, WhipTarget } from './mannequin-whip-aim'
import { readRangeKept, restoreParts, writeRangeKept } from './range-kept'
import { createOffFrame } from '../runtime/off-frame'
import { sharedSolve } from '../runtime/player-mannequin'
import type { PlayerLook } from '../runtime/player-mannequin'
import { createFluidsBridge } from '../wounds/fluids-bridge'
import type { BloodSink, FilmSink } from '../wounds/fluids-bridge'

export const MANNEQUIN_RANGE_ID = 'mannequin_range'
/** Where the targets stand: across and metres ahead of the area's origin (the player), and the body. */
const TARGETS = [
  { x: 0, z: -3, sex: 'male' },
  { x: -2, z: -7, sex: 'female' },
  { x: 2.2, z: -9.5, sex: 'male' },
] as const
/** How close to a target's axis the player walks, metres. */
const TARGET_RADIUS = 0.25
const EYE_HEIGHT = 1.6
/** The drops a round throws, and how fast its blood leaves the body behind, metres a second. */
const SPRAY = { count: 4, speed: 3, radius: 3.4 } as const
const SPURT_SPEED = 4.5

const TEXT = {
  'pt-BR': {
    name: 'Estande de tiro', target: 'Manequim', clear: 'Limpar furos', inside: 'Ver os alvos por dentro', skin: 'Pele', xray: 'Raio-x (ossos e órgãos)', last: 'Último tiro', none: 'nenhum órgão', stayed: 'a bala ficou no corpo', out: 'a bala saiu', bone: { chipped: 'osso lascado', broken: 'osso quebrado por dentro', open: 'fratura exposta' },
    organs: { brain: 'cérebro', spinalCord: 'medula', heart: 'coração', lungs: 'pulmão', trachea: 'traqueia', bronchi: 'brônquio', oesophagus: 'esôfago', diaphragm: 'diafragma', liver: 'fígado', stomach: 'estômago', spleen: 'baço', pancreas: 'pâncreas', kidneys: 'rim', smallIntestine: 'intestino delgado', largeIntestine: 'intestino grosso', bladder: 'bexiga', prostate: 'próstata' },
    handed: 'Mão que atira', right: 'Destro', left: 'Canhoto (recarrega a página)', sheet: 'Pistolas no boneco',
    sex: 'Corpo', male: 'Homem', female: 'Mulher', holster: 'Coldre', pouch: 'Carregadores', waist: 'Cintura', thigh: 'Coxa', chest: 'Peito (no colete)', ankle: 'Tornozelo (só as compactas)', side: 'Lado do colete', vest: 'Colete à prova de balas', oneHanded: 'Atirar com uma mão só (Shift+O)', pair: 'Uma pistola em cada mão', shieldTarget: 'Alvo atrás de um escudo', shield: 'Escudo balístico na outra mão', bash: 'Pancada com o escudo (G)', whip: 'Coronhada (G; com o escudo na mão, Shift+G)', supportGrip: 'Mão de apoio', wrap: 'Pela lateral', under: 'Por baixo do cabo', finish: 'Cor da arma', sights: 'Miras', dots: 'De fábrica', fiber: 'Fibra (vermelha e verde)', asMade: 'Cor única', finishes: { black: 'Preta', blued: 'Aço oxidado (preta)', stainless: 'Inox (prata)', two_tone: 'Duas cores', nickel: 'Niquelada', chrome: 'Cromada', gold: 'Dourada (titânio)', tan: 'Areia', olive: 'Verde-oliva', grey: 'Cinza' },
    second: 'Segunda pistola (outra mão)', secondHolster: 'Coldre da segunda', third: 'Terceira pistola', thirdHolster: 'Coldre da terceira', noGun: 'Nenhuma', counted: 'Carregadores contados (acabam)', restock: 'Encher os porta-carregadores',
    carry: { title: 'Armas no corpo', keys: 'J: guardar / sacar · Shift+J: a da outra mão, ou o escudo · segure J: escolher', choose: 'Aperte o número: a arma é sacada ou volta ao coldre, o escudo é pego ou largado', inHand: 'na mão', shield: { name: 'Escudo balístico', off: 'pegar', floor: 'no chão: chegue perto', far: 'Chegue mais perto do escudo para pegar', side: 'Daí a mão não chega na alça: vá para o pé do escudo', busy: 'As mãos estão ocupadas ou o corpo deitado: termine antes de pegar o escudo' }, spares: ['1 carregador na bolsa', 'carregadores na bolsa'], rounds: 'cartuchos' },
    disarm: { seize: 'NPC: agarrar a sua arma (Y)', knock: 'NPC: derrubar a sua arma (Shift+Y)', seized: 'Ele agarrou a sua arma! Aperte E várias vezes para puxar de volta, ou atire', taken: 'Ele tomou a sua arma', kept: 'Você segurou a arma', dropped: 'A arma caiu: chegue perto e aperte E para pegar', far: 'Chegue mais perto da arma para pegar', nobody: 'Precisa de uma arma na mão e de um boneco em pé', arm: 'NPC: apontar uma arma para você', fell: 'A arma dele caiu', armed: 'Ele está armado: chegue perto de mãos livres (J guarda a sua) e aperte E para agarrar a arma dele, ou Shift+E para derrubá-la com um soco', seizing: 'Você agarrou a arma dele! Aperte E várias vezes para arrancar', retaken: 'Você tomou a arma', withheld: 'Ele segurou a arma', busy: 'As mãos precisam estar livres e o corpo em pé: guarde a arma (J)', reach: 'Chegue mais perto e fique de frente para ele', hurt: 'O braço ferido não aguenta' },
    hands: { fell: 'A mão ferida soltou a pistola: curada, chegue perto e aperte E para pegar', secondFell: 'A mão ferida soltou a segunda pistola: curada, escolha-a de novo no painel, em “Segunda pistola”', cannotHold: 'A mão ferida não segura a pistola', needsBoth: 'A calibre 12 pede as duas mãos: com mão ou braço ferido não dá para usar', noShield: 'A calibre 12 pede as duas mãos: não vai com o escudo (Shift+J larga o escudo)', stopFirst: 'A calibre 12 pede as duas mãos: pare de rastejar para atirar, engatilhar ou recarregar', fellBoth: 'A calibre 12 pede as duas mãos e caiu: curado, chegue perto e aperte E para pegar', oneHand: 'Com um braço ferido não dá para usar as duas mãos na pistola' },
    holsterGun: 'Guardar / sacar (J)', rack: 'Puxar o ferrolho (F)', check: 'Conferir a câmara ou o tambor (Z)', inspect: 'Olhar a arma (N)', guard: 'Guarda da pistola, parado, andando ou correndo (O troca)', aim: 'Na mira', high: 'Guarda alta (cano para cima)', guard_low: 'Guarda baixa (cano para o chão)', refused: { hammer_down: 'Nesta pistola a trava só entra com o cão puxado: puxe-o antes (vírgula)', on_safe: 'A trava desta pistola prende o ferrolho e o cão: destrave antes (B)' }, low: 'Agachado: sentar no calcanhar / voltar ao joelho (H)', lie: 'Deitar / levantar (C duas vezes, C)', cannotLie: { pair: 'Com uma pistola em cada mão não dá para deitar: guarde uma (Shift+J)', shield: 'Com o escudo na mão não dá para deitar: largue-o (Shift+J)' }, noWhip: 'Deitado não dá para dar coronhada: levante (C)', noKey: 'Esta arma não tem essa ação', noSling: 'Sem bandoleira não há onde pendurar a arma: ponha a bandoleira no menu de acessórios', notLying: { ankle: 'Deitado não dá para alcançar o coldre do tornozelo: levante (C)', chest: 'Deitado de bruços o coldre do peito fica embaixo do corpo: levante (C)', pair: 'Deitado só dá para usar uma pistola: guarde a outra antes (J)' }, hammer: 'Cão: puxar / baixar com o polegar (vírgula)',
    body: 'Clique: atirar (o primeiro clique também prende o mouse) · Botão direito (segurar): mirar pelas miras · Com uma pistola em cada mão, o botão direito atira com a outra · S duas vezes, com a arma na mira: meia-volta (S segurado recua de frente) · Shift+O: uma mão / duas mãos · V: 1ª / 3ª pessoa · R: recarregar · J: guardar no coldre / sacar · Shift+J: a da outra mão · segurar J: escolher entre as armas do corpo · F: puxar o ferrolho · Z: conferir a câmara · N: olhar a arma · C: agachar de joelho no chão · C duas vezes: deitar (C de novo levanta; andando, rasteja) · H: agachado, sentar no calcanhar · vírgula: puxar ou baixar o cão · B: trava · Q: seletor de rajada (Glock 18) · L / K / ponto: ligar lanterna, laser, red dot (encaixe-os no painel da arma) · X: destravar pane · G: coronhada, na região do corpo em que você mira (com uma pistola em cada mão, Shift+G é a da outra) · Shift+J, ou segurar J e o número: pegar ou largar o escudo (sem segunda pistola); com ele, G: pancada com o escudo e Shift+G: coronhada · Y: um boneco vem agarrar a sua pistola (E várias vezes puxa de volta) · Shift+Y: um boneco vem derrubá-la (E pega do chão) · com um boneco armado na sua frente e as mãos livres: E agarra a pistola dele (E várias vezes arranca), Shift+E derruba com um soco · O: guarda alta, guarda baixa ou na mira (o clique traz a arma à mira e atira) · ’ (tecla à esquerda do 1) ou botão “Armas”: escolher a pistola',
  },
  en: {
    name: 'Shooting range', target: 'Mannequin', clear: 'Clear the holes', inside: 'See inside the targets', skin: 'Skin', xray: 'X-ray (bones and organs)', last: 'Last shot', none: 'no organ', stayed: 'the bullet stayed in the body', out: 'the bullet came out', bone: { chipped: 'bone chipped', broken: 'bone broken inside', open: 'open fracture' },
    organs: { brain: 'brain', spinalCord: 'spinal cord', heart: 'heart', lungs: 'lung', trachea: 'windpipe', bronchi: 'bronchus', oesophagus: 'oesophagus', diaphragm: 'diaphragm', liver: 'liver', stomach: 'stomach', spleen: 'spleen', pancreas: 'pancreas', kidneys: 'kidney', smallIntestine: 'small intestine', largeIntestine: 'large intestine', bladder: 'bladder', prostate: 'prostate' },
    handed: 'Shooting hand', right: 'Right-handed', left: 'Left-handed (reloads the page)', sheet: 'Pistols on the mannequin',
    sex: 'Body', male: 'Man', female: 'Woman', holster: 'Holster', pouch: 'Magazines', waist: 'Waist', thigh: 'Thigh', chest: 'Chest (on the vest)', ankle: 'Ankle (compact ones only)', side: 'Side of the vest', vest: 'Ballistic vest', oneHanded: 'Fire with one hand (Shift+O)', pair: 'A pistol in each hand', shieldTarget: 'Target behind a shield', shield: 'Ballistic shield in the other hand', bash: 'Blow with the shield (G)', whip: 'Blow with the butt (G; with the shield up, Shift+G)', supportGrip: 'Support hand', wrap: 'Round the side', under: 'Under the grip', finish: 'Gun colour', sights: 'Iron sights', dots: 'As made', fiber: 'Fibre optic (red and green)', asMade: 'Single colour', finishes: { black: 'Black', blued: 'Blued steel (black)', stainless: 'Stainless (silver)', two_tone: 'Two-tone', nickel: 'Nickel', chrome: 'Chrome', gold: 'Titanium gold', tan: 'Tan', olive: 'Olive drab', grey: 'Grey' },
    second: 'Second pistol (other hand)', secondHolster: 'Holster of the second', third: 'Third pistol', thirdHolster: 'Holster of the third', noGun: 'None', counted: 'Counted magazines (they run out)', restock: 'Fill the pouches',
    carry: { title: 'Guns on the body', keys: 'J: holster / draw · Shift+J: the other hand’s, or the shield · hold J: choose', choose: 'Press its number: a gun is drawn or goes back to its holster, the shield is taken or let go of', inHand: 'in hand', shield: { name: 'Ballistic shield', off: 'take it', floor: 'on the floor: go near', far: 'Go nearer to the shield to take it up', side: 'The hand does not get to its bar from there: go to the foot of the shield', busy: 'The hands are busy or the body is lying down: finish that before taking the shield' }, spares: ['1 magazine in the pouch', 'magazines in the pouch'], rounds: 'shells' },
    disarm: { seize: 'NPC: seize your gun (Y)', knock: 'NPC: knock your gun out (Shift+Y)', seized: 'He has hold of your gun! Press E again and again to pull it back, or fire', taken: 'He has taken your gun', kept: 'You kept hold of the gun', dropped: 'The gun is on the ground: go near and press E to pick it up', far: 'Go nearer to the gun to pick it up', nobody: 'It takes a gun in your hand and someone standing', arm: 'NPC: hold a gun at you', fell: 'His gun is on the ground', armed: 'He is armed: go near with your hands free (J holsters yours) and press E to seize his gun, or Shift+E to punch it out of his hand', seizing: 'You have hold of his gun! Press E again and again to wrest it', retaken: 'You have taken the gun', withheld: 'He kept hold of the gun', busy: 'It takes free hands and a standing body: holster the gun (J)', reach: 'Go nearer, and face him', hurt: 'The hurt arm cannot do it' },
    hands: { fell: 'The hurt hand let go of the pistol: once healed, go near and press E to pick it up', secondFell: 'The hurt hand let go of the second pistol: once healed, pick it again on the panel, under “Second pistol”', cannotHold: 'The hurt hand does not hold the pistol', needsBoth: 'The 12 gauge takes both hands: not with a hurt hand or arm', noShield: 'The 12 gauge takes both hands: it does not go with the shield (Shift+J lets go of it)', stopFirst: 'The 12 gauge takes both hands: stop crawling to fire, rack or reload', fellBoth: 'The 12 gauge takes both hands and fell: once healed, go near and press E to pick it up', oneHand: 'With a hurt arm there are no two hands for the pistol' },
    holsterGun: 'Holster / draw (J)', rack: 'Rack the slide (F)', check: 'Check the chamber or the cylinder (Z)', inspect: 'Look at the gun (N)', guard: 'Guard of the pistol, standing, walking or running (O changes it)', aim: 'At the aim', high: 'High guard (muzzle up)', guard_low: 'Low guard (muzzle at the ground)', refused: { hammer_down: 'This pistol goes on safe only with its hammer back: cock it first (comma)', on_safe: 'The safety of this pistol holds its slide and hammer: take it off first (B)' }, low: 'Crouched: sit on the heel / back on the knee (H)', lie: 'Lie down / get up (C twice, C)', cannotLie: { pair: 'Not with a pistol in each hand: holster one (Shift+J)', shield: 'Not with the shield in hand: let go of it (Shift+J)' }, noWhip: 'No blow with the butt lying down: get up (C)', noKey: 'This gun has no such action', noSling: 'No sling, nowhere to hang the gun: put the sling on in the accessory menu', notLying: { ankle: 'The ankle holster is out of reach lying down: get up (C)', chest: 'Lying on the belly the chest holster is under the body: get up (C)', pair: 'One pistol at a time lying down: holster the other first (J)' }, hammer: 'Hammer: cock / let down with the thumb (comma)',
    body: 'Click: fire (the first click also locks the mouse) · Right button (hold): aim down the sights · With a pistol in each hand, the right button fires the other · S twice, with the gun at the aim: turn about (S held backs away facing ahead) · Shift+O: one hand / two hands · V: 1st / 3rd person · R: reload · J: holster / draw · Shift+J: the other hand’s · hold J: choose among the guns on the body · F: rack the slide · Z: check the chamber · N: look at the gun · C: crouch on one knee · C twice: lie down (C again gets up; walking crawls) · H: crouched, sit on the heel · comma: cock or let down the hammer · B: safety · Q: burst selector (Glock 18) · L / K / full stop: turn on the light, laser, red dot (fit them on the weapon panel) · X: clear a jam · G: blow with the butt, on the part of the body you aim at (with a pistol in each hand, Shift+G is the other’s) · Shift+J, or hold J and its number: take or let go of the shield (with no second pistol); with it, G: blow with the shield and Shift+G: with the butt · Y: a mannequin comes to seize your pistol (E again and again pulls it back) · Shift+Y: one comes to knock it out (E picks it up) · with an armed mannequin before you and your hands free: E seizes its pistol (E again and again wrests it), Shift+E punches it out · O: high guard, low guard or at the aim (a click brings the gun to the aim and fires) · ’ (key left of 1) or the “Weapons” button: pick the pistol',
  },
} as const
/** The bench's ids are one space: `holster` is the choice of where the gun is carried. */
const HOLSTER_ACTION = 'holster_draw'
const HOLSTER_KEY = 'KeyJ'
/** What each key does with the gun; `holster` holsters or draws. */
const KEYS: Readonly<Record<string, 'holster' | 'rack' | 'check' | 'inspect' | 'guard' | 'hammer' | 'bash' | 'whip' | 'low' | 'lie' | 'one_hand' | 'hold_open'>> = { [HOLSTER_KEY]: 'holster', KeyF: 'rack', KeyZ: 'check', KeyN: 'inspect', KeyO: 'guard', KeyH: 'low', Comma: 'hammer', KeyG: 'whip' }
/** The room's own keys that wait while the body turns about, besides `KEYS`: the lever, the reload, the jam, the crouch, the burst, the jump, who comes for the gun, the accessories. */
const WAIT_TURNING: ReadonlySet<string> = new Set(['KeyB', 'KeyR', 'KeyX', 'KeyC', 'KeyQ', 'Space', 'KeyY', 'KeyE', 'KeyL', 'KeyK', 'Period'])
/** What O changes the guard to. */
const GUARD_AFTER = { aim: 'high', high: 'low', low: null } as const
/** The guard's ids on the panel: `low` is there already, the body on its heel. */
const GUARD_IDS = { aim: 'aim', high: 'high', low: 'guard_low' } as const
/** The room's own keys whose work takes both hands: with a shield up they wait for the hand it is in. */
const BOTH_HANDS_KEYS: ReadonlySet<string> = new Set(['KeyR', 'KeyX'])
export const RANGE_SHIELD_ID = 'ballistic_shield'
/** The holster key held this long shows the guns to choose from, ms. */
const HOLD_TO_CHOOSE = 350
const NO_GUN = 'none'
/** The rounds in reserve of a gun whose magazines are not counted. */
const NO_END = 999
/** What the first target has in its hands when it stands behind a shield. */
const BEARER = { weapon: 'glock_17', shield: RANGE_SHIELD_ID } as const
/** A blow of the shield is on who its front is this near to, metres, within half its breadth to a side; and the step into it when that is farther: the most, metres, and its seconds. */
const BLOW = { touches: 0.05, half: 0.25, step: 0.35, seconds: 0.22, reach: 0.1 } as const
/** What the colour choice shows for a gun with a single look. */
const AS_MADE = 'as_made'
/** A thing on the floor that moves less than this in a frame lies still; and the longest the hand waits for it, seconds. */
const STILL = { metres: 0.0005, radians: 0.002, waits: 3 } as const
/** E takes the shield up from this near, metres. */
const SHIELD_NEAR = 1.3
/** Cosine of how far to a side of a body its shield covers it. */
const SHIELD_SIDE = 0.7
const BARE_HANDS: ReadonlySet<string> = new Set(['hand', 'fists'])
const TEXT_FIELDS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export type MannequinRangeOptions = {
  readonly locale?: string
  /** `false`: no standing targets, only the player's body (a host that brings bodies of its own). */
  readonly targets?: boolean
  /** Puts a target in the host's destruction world, so its rounds meet it; answers what takes it out. */
  /** What stops a target pushed along `way` from `at`: false, something of the world is there. */
  readonly hasRoom?: (at: Vec3, way: Vec3) => boolean
  readonly register: (body: DestructibleImpl) => () => void
  /** The bodies' falls solved ahead (`solveRangeFalls`): the targets are ready at once. Absent: solved when the area opens. */
  readonly falls?: string
  /** How the hands close on the guns, solved ahead (`writeGrips` of game-characters). Absent: solved at each gun's first draw. */
  readonly grips?: string
  /** The legs of the clips the bodies walk with, solved ahead (`solveRangeClips`). Absent: solved as the area gets ready. */
  readonly clips?: string
  /** The host's liquids, where the targets' blood goes (`TestRoom.fluids` and `film`). Absent: only the spray in the air. */
  readonly blood?: { readonly sink: BloodSink; readonly film?: FilmSink }
  /** The player as a mannequin with the guns of the weapons package in its hands. Absent: the room's own body and hands. */
  readonly player?: {
    readonly guns: GunnerGuns
    /** The colours of its skin, its hair and the clothes painted on it. Absent: the plain mannequin. */
    readonly look?: PlayerLook
    /** The rule of a gun taken from the player's hands, and what a round fired back does to the player. Absent: nobody comes for it. */
    readonly disarm?: DisarmRules & { readonly struck?: (shot: { readonly weapon: string; readonly direction: Vec3 }) => void }
    /** Carries the player with a step of the body's own. Absent: it takes no step. */
    readonly step?: (step: GunnerStep) => void
    /** Turns the player's view by this much, radians, on top of the mouse. Absent: back pressed twice does not turn it about. */
    readonly turnView?: (yaw: number) => void
    /** The shields for the other hand. Absent: none. */
    readonly shields?: (addObject: ModuleHost['addObject']) => GunnerShields
    /** A blow of the shield at what is before it other than the targets. */
    readonly strike?: (blow: ShieldBlow) => void
    /** Who else a blow with the butt can land on, besides the targets (a crowd's bodies near the player). */
    readonly inReach?: () => readonly WhipTarget[]
    /** Puts the body in the room (null: the one it had), and a tool in the player's hands by id. */
    readonly wear: (avatar: MannequinAvatar | null) => void
    /** `keepOff`: the other hand keeps its own. */
    readonly take: (toolId: string, keepOff?: boolean) => void
    /** Sets the rounds in reserve of a hand's tool. Absent: the magazines are never counted. */
    readonly reserve?: (rounds: number, off: boolean) => void
    /** Puts a tool in the other hand too, or takes it away (null); false when the rules do not take a pair of it. Absent: one gun only. */
    readonly takeOff?: (toolId: string | null) => boolean
    /** Lets the body face elsewhere than the view in the third person (`RoomViewControl.setBodyHeading`): onto the point under the crosshair. */
    readonly heading?: (heading: (() => { readonly yaw: number; readonly free: boolean } | null) | null) => void
  }
  /** The player's shooting hand and how to change it. Absent: no control for it. `set` is handed what was chosen in the range, for the page to give back in `kept` once it is loaded again. */
  readonly handedness?: { readonly current: 'R' | 'L'; readonly set: (hand: 'R' | 'L', kept: string) => void; readonly kept?: string | null }
}

/** Mannequins standing as targets at 3, 7 and 9.5 m: the host's own guns shoot them and leave the holes on the skin. */
export function createMannequinRangeModule(options: MannequinRangeOptions): TestableModule & { /** Resolves once the targets standing now are ready to take a round. */ ready(): Promise<void>; /** Puts the shield on the player's other hand, or takes it off. */ carryShield(on: boolean): void; /** The shield is up before the player. */ readonly isGuarding: boolean; /** The gun that was in hand before the page loaded again, for the page to take; null: none. */ readonly keptWeapon: string | null } {
  const text = options.locale === 'en' ? TEXT.en : TEXT['pt-BR']
  const handguns = options.player?.guns.handguns?.() ?? []
  const guns = options.player ? createGunsAhead(options.player.guns) : null
  const called = (weapon: string): { readonly name: string; readonly loose: boolean } => options.player?.guns.called?.(weapon) ?? { name: handguns.find(({ id }) => id === weapon)?.name ?? weapon, loose: false }
  let host: ModuleHost | null = null
  if (options.grips) pure.readGrips(options.grips)
  if (options.clips) pure.readClipLegs(options.clips)
  /** The bodies whose walk is not compiled yet: a clip a frame, or all of it behind the host's loading screen (`ready`). */
  const unready = new Set<MannequinAvatar>()
  const prepareOne = (): boolean => {
    for (const avatar of unready) {
      if (avatar.prepare(AVATAR_CLIPS)) return true
      unready.delete(avatar)
    }
    return false
  }
  // the falls take seconds a body: in the host's workers, once for the bodies that are alike
  const solve = sharedSolve(createOffFrame(() => host?.workers, 'mannequin range').solve, options.falls ? readRangeFalls(options.falls) : undefined)
  let gunner: MannequinGunner | null = null
  /** The wounds of the player's body (`woundControls`). */
  let ownWounds: BodyWounds | null = null
  const settings: GunnerSettings = { sex: 'male', holster: 'waist', pouch: 'waist', vest: options.player?.look?.carry?.vest !== undefined, supportGrip: 'wrap', finishes: {} }
  /** The guns on the body: the first is the one picked in the catalogue; empty: none. */
  const carried: Record<CarriedSlot, string> = { main: '', second: '', third: '' }
  const kept = readRangeKept(options.handedness?.kept)
  if (kept) {
    Object.assign(settings, kept.settings)
    Object.assign(carried, { second: kept.second, third: kept.third })
  }
  let isRestoring = kept !== null
  /** What each gun had in it when it was last in a hand. */
  const seen: Partial<Record<CarriedSlot, { readonly weapon: string; readonly ammo: number; readonly capacity: number; readonly reserve: number }>> = {}
  /** The room let the other hand's gun go: with a gun picked for the firing hand it is taken again, by itself it goes to its holster. */
  let isLeftGone = false
  /** What the room takes back into its hand at the next frame, a gun it picked having been refused. */
  let givenBack = ''
  let menu: CarryMenu | null = null
  /** Lent to the blow with the butt. */
  let whipSpot: THREE_NS.Vector3 | null = null
  /** The reserves are given back once the magazines are no longer counted. */
  let wasCounted = false
  /** When the holster key went down, while it may still be held to choose. */
  let holsterKeyAt = 0
  let crouchedAt = -Infinity
  /** A key of the room held back until the shield is on its sling. */
  let waitingKey = ''
  /** A click made with the guns in their guard, until they are at the aim. */
  let waitingShot: { readonly on: EventTarget; readonly button: number; isUp: boolean } | null = null
  let targets: { target: MannequinTarget; unregister: () => void }[] = []

  let inside: 'skin' | 'xray' = kept?.inside ?? 'skin'
  /** The last shot in words, over the keys. */
  const tell = ({ wound, bone, organs }: MannequinStruck): void => {
    const met = [...new Set(organs.map(({ organ }) => text.organs[organ]))]
    const line = [met.length > 0 ? met.join(', ') : text.none, ...(bone ? [text.bone[bone.grade]] : []), wound.exit === null ? text.stayed : text.out].join(' · ')
    host?.bench?.sheet?.({ kicker: text.name, title: `${text.last}: ${line}`, body: text.body })
  }
  const blood = options.blood ? createFluidsBridge({ ...options.blood, spray: SPRAY, spurtSpeed: SPURT_SPEED }) : null
  const show = (): void => {
    if (!host || targets.length > 0) return
    const THREE = host.THREE as Three
    const scene = host.scene as THREE_NS.Object3D
    targets = (options.targets === false ? [] : TARGETS).map((place, index) => {
      const target = createMannequinTarget({
        THREE,
        id: `${MANNEQUIN_RANGE_ID}_${index + 1}`,
        name: `${text.target} ${-place.z} m`,
        body: { sex: place.sex },
        at: [place.x, host!.groundAt(place.x, place.z), place.z],
        ...(host!.effects ? { effects: host!.effects } : {}),
        solve,
        ...(blood ? { blood } : {}),
        ...(options.hasRoom ? { hasRoom: options.hasRoom } : {}),
        onStruck: tell,
      })
      target.avatar.mannequin.setLevel(inside)
      unready.add(target.avatar)
      scene.add(target.avatar.root)
      return { target, unregister: options.register(target.body) }
    })
  }
  const hide = (): void => {
    retaker?.dispose()
    disarmer?.dispose()
    bearer?.dispose()
    bearer = null
    clearFloor()
    for (const { target, unregister } of targets) {
      unregister()
      unready.delete(target.avatar)
      target.dispose()
    }
    targets = []
  }

  const showFinishes = (): void => {
    const weapon = gunner?.weapon ?? ''
    const known = weapon ? options.player!.guns.finishesOf(weapon) : []
    const names: Readonly<Record<string, string>> = text.finishes
    host?.bench?.patch('finish', known.length > 0 ? { options: known.map((id) => ({ id, name: names[id] ?? id })), value: settings.finishes[weapon] ?? known[0]! } : { options: [{ id: AS_MADE, name: text.asMade }], value: AS_MADE })
  }
  /** Where the rule has a gun's levers. */
  const leversOf = (tool: { readonly safety?: boolean; readonly mode?: string }): { safe: boolean; burst: boolean } => ({ safe: tool.safety === true, burst: tool.mode === 'auto' || tool.mode === 'burst' })
  /** The accessories of a hand's gun: the same list until one of them changes. */
  const parts: [readonly GunPart[], readonly GunPart[]] = [[], []]
  const partsOf = (tool: { readonly attachments?: readonly GunPart[] }, off: boolean): readonly GunPart[] => {
    const now = tool.attachments ?? [], before = parts[Number(off)]!
    if (now.length !== before.length || now.some(({ id, mount, on }, i) => before[i]!.id !== id || before[i]!.mount !== mount || before[i]!.on !== on)) parts[Number(off)] = now.map((part) => ({ ...part }))
    return parts[Number(off)]!
  }
  /** The first or the third gun is out of the player's hands: with someone, or on the ground. */
  let missing: CarriedSlot | '' = ''
  /** The other hand let go of its gun: it stays on the floor until another is given to that hand. */
  let isSecondLost = false
  /** What lies on the floor or falls, by whose it was: the player's from the firing hand (E takes it up), from the other, or someone else's. */
  type Loose = { readonly gun: LooseGun; readonly made: GunnerGun; readonly of: 'main' | 'second' | 'theirs' }
  let looses: readonly Loose[] = []
  let disarmer: Disarmer | null = null
  let retaker: Retaker | null = null
  let isSeized = false
  /** The first target behind a shield, when it is asked for. */
  let bearer: ShieldBearer | null = null
  /** A point is on the side its shield is. */
  const facesShieldOf = ({ avatar: { root } }: MannequinTarget, { x, z }: { readonly x: number; readonly z: number }): boolean => {
    const dx = x - root.position.x, dz = z - root.position.z
    return dx * Math.sin(root.rotation.y) + dz * Math.cos(root.rotation.y) > Math.hypot(dx, dz) * SHIELD_SIDE
  }
  /** The shield the player let go of, where it lies. */
  let onFloor: GunnerShield['body'] | null = null
  /** Where it was a frame ago; whether it lies still; and how long the hand still waits for that, seconds. */
  let fell: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion } | null = null
  let isStill = false, waitsStill = 0
  const clearFloor = (): void => {
    onFloor?.remove()
    onFloor = null
    waitsStill = 0
  }
  const pickShield = (): void => {
    const answer = gunner!.takeShield(onFloor!)
    if (answer !== 'goes') refuse(answer === 'two_hands' ? text.hands.noShield : text.carry.shield[answer])
  }
  /** It is taken once it has stopped: never out of its fall. */
  const watchFloor = (dt: number): void => {
    if (!onFloor) return
    const { position, quaternion } = onFloor.root as THREE_NS.Object3D
    isStill = fell !== null && fell.position.distanceTo(position) < STILL.metres && fell.quaternion.angleTo(quaternion) < STILL.radians
    if (fell) {
      fell.position.copy(position)
      fell.quaternion.copy(quaternion)
    } else fell = { position: position.clone(), quaternion: quaternion.clone() }
    if (waitsStill <= 0) return
    waitsStill -= dt
    if (!isStill) return
    waitsStill = 0
    if (gunner) pickShield()
  }
  const dropLoose = (of?: Loose['of']): void => {
    // (asked in every frame with a gun in the hand)
    if (looses.length === 0) return
    for (const { gun, made } of looses.filter((one) => !of || one.of === of)) {
      gun.dispose()
      made.dispose()
    }
    looses = of ? looses.filter((one) => one.of !== of) : []
  }
  const drop = ({ weapon, at, turned, velocity, spin }: DroppedGun, of: Loose['of']): void => {
    dropLoose(of)
    if (!host) return
    const finish = settings.finishes[weapon]
    const rounds = Object.values(seen).find((last) => last.weapon === weapon)?.ammo
    const made = options.player!.guns.create({ THREE: host.THREE as Three, weapon, side: 'R', hands: 1, holster: 'waist', pouch: 'waist', ...(rounds === undefined ? {} : { rounds }), ...(finish ? { finish } : {}), ...(settings.sights === 'fiber' ? { sights: 'fiber' as const } : {}) })
    if (!made) return
    made.tool.fitted(of === 'main' ? parts[0] : of === 'second' ? parts[1] : [])
    looses = [...looses, { made, of, gun: createLooseGun({ THREE: host.THREE as Three, model: made.tool.model, parent: host.scene as THREE_NS.Object3D, physics: host.physics, at, turned, velocity, spin, groundAt: host.groundAt, onLanded: () => options.player?.guns.hear?.('gun_lands') }) }]
  }
  const onDrop = (gun: DroppedGun): void => drop(gun, gunner?.gun?.tool.lost && !looses.some(({ of }) => of === 'main') ? 'main' : 'theirs')
  const mainSlot = (): CarriedSlot => (gunner?.weapon === carried.third && carried.third ? 'third' : 'main')
  /** The player's hurt hands open: what each had falls from it. */
  const openHands = (): void => {
    openHand(true)
    openHand(false)
  }
  const openHand = (off: boolean): void => {
    const gun = off ? gunner?.offGun : gunner?.gun, tool = gun?.works && gun.tool
    if (!gunner?.hands || !tool || tool.lost || tool.holstered || gunner.hands.keeps(tool.side, gun.bothHands)) return
    const fallen = letFall(host!.THREE as Three, off ? gunner.offWeapon : gunner.weapon, tool.model)
    if (off) isSecondLost = true
    else missing = mainSlot()
    gunner.lose(false, off)
    drop(fallen, off ? 'second' : 'main')
    if (gun.bothHands) refuse(text.hands.fellBoth)
    else menu?.say(off ? text.hands.secondFell : text.hands.fell)
  }
  const arm = (isOn: boolean): void => {
    bearer?.dispose()
    bearer = null
    const target = targets[0]?.target, shields = host?.addObject && options.player?.shields?.(host.addObject.bind(host))
    if (!isOn || !host || !target || !shields) return
    retaker?.dispose()
    disarmer?.dispose()
    bearer = createShieldBearer({ THREE: host.THREE as Three, target, guns: options.player!.guns, shields, weapon: BEARER.weapon, shield: BEARER.shield, parent: host.scene as THREE_NS.Object3D, physics: host.physics, groundAt: host.groundAt })
  }
  const nearest = (): MannequinTarget | undefined => {
    const me = gunner!.avatar.root.position
    return targets.map(({ target }) => target).filter((target, i) => !target.down && !(bearer && i === 0)).sort((a, b) => a.avatar.root.position.distanceToSquared(me) - b.avatar.root.position.distanceToSquared(me))[0]
  }
  /** Who stands before the guns: whoever comes for one of them is let near it. */
  const standsNearest = (out: THREE_NS.Vector3): boolean => {
    const near = gunner && !disarmer?.phase && !retaker?.phase ? nearest() : undefined
    if (near) out.copy(near.avatar.root.position)
    return near !== undefined
  }
  const sendFor = (way: DisarmWay): boolean => {
    if (!gunner || !disarmer) return false
    const next = nearest()
    if (!next || !disarmer.send(next, way)) menu?.say(text.disarm.nobody)
    return true
  }
  /** Goes for the gun of whoever holds one at the player; false: nobody does. */
  const goFor = (way: DisarmWay): boolean => {
    const answer = retaker?.phase ? 'goes' : (retaker?.send(way) ?? 'nobody')
    if (answer === 'nobody') return false
    if (answer !== 'goes') menu?.say(text.disarm[answer === 'far' ? 'reach' : answer === 'hurt' ? 'hurt' : 'busy'])
    return true
  }
  const armSomeone = (): void => {
    const next = nearest()
    if (next && gunner && missing === '' && disarmer?.arm(next, gunner.weapon || carried.main)) menu?.say(text.disarm.armed)
    else if (next && missing === '' && gunner?.gun?.bothHands && next.wounds.capabilities.reload !== 'both') refuse(text.hands.needsBoth)
    else menu?.say(text.disarm.nobody)
  }
  /** Pulls a seized gun back, or wrests one, or picks it up. */
  const recover = (): boolean => {
    if (disarmer?.tug() || retaker?.pull() || goFor('seize')) return true
    if (onFloor && missing === '' && gunner?.takeShield && shieldNear()) return shieldKey()
    const mine = looses.find(({ of }) => of === 'main')
    if (!gunner || !mine || missing === '') return false
    if (gunner.hands && !gunner.hands.keeps(gunner.gun!.tool.side, gunner.gun!.bothHands)) refuse(gunner.gun!.bothHands ? text.hands.needsBoth : text.hands.cannotHold)
    else if (!mine.gun.still || !gunner.pickUp(mine.made.tool.model as THREE_NS.Object3D)) menu?.say(text.disarm.far)
    return true
  }
  const slotOf = (off: boolean): CarriedSlot => (off ? 'second' : mainSlot())
  const handToolOf = (slot: CarriedSlot): ReturnType<ModuleHost['tool']> | undefined => {
    const tool = host?.tool()
    const of = slot === 'second' ? tool?.offHand : tool
    return of && of.weapon === carried[slot] ? of : undefined
  }
  const gunIn = (slot: CarriedSlot): CarriedGun | undefined => {
    const weapon = carried[slot]
    if (!weapon || (slot === 'second' && isSecondLost)) return undefined
    const tool = handToolOf(slot), last = seen[slot]
    const known = tool ?? (last?.weapon === weapon ? last : undefined)
    return { weapon, inHand: tool !== undefined, empty: known?.ammo === 0, rounds: known?.ammo }
  }
  /** Every gun made again as it is now (one picked, a colour, another holster): those the room has in hand are in the hands. */
  const wearGuns = (): boolean => {
    if (!gunner) return false
    // with no gun of its own the hand weapon is still the hand's, or gone from it
    const main = gunIn('main'), hasTool = main !== undefined || gunner.wielded !== ''
    const second = hasTool ? gunIn('second') : undefined, third = hasTool ? gunIn('third') : undefined
    const isMade = gunner.carry({ ...(main ? { main } : {}), ...(second ? { second } : {}), ...(third ? { third } : {}) })
    if (missing !== '') gunner.lose(true)
    for (const off of [false, true]) {
      const tool = handToolOf(slotOf(off))
      if (!tool) continue
      gunner.levers(leversOf(tool), off, true)
      gunner.fitted(partsOf(tool, off), off, true)
    }
    const { bench } = host!
    bench?.patch('pair', { value: Boolean(second?.inHand && second.weapon === main?.weapon) })
    bench?.patch('shield', { value: gunner.shield !== null })
    bench?.patch('second_pistol', { value: carried.second || NO_GUN })
    bench?.patch('third_pistol', { value: carried.third || NO_GUN })
    showFinishes()
    return isMade
  }
  /** A gun picked for the firing hand; the third one picked changes places with the first. */
  const pick = (weapon: string): void => {
    // a hand weapon: the guns go where they are carried and the hand has it
    if (gunner?.wield(weapon)) return void wearGuns()
    const why = !gunner || !guns?.bothHands?.(weapon) ? null : gunner.hands?.both === false ? text.hands.needsBoth : gunner.shield ? text.hands.noShield : null
    // refused before it is dressed: the room has it already, and gets back what the body has
    if (why) {
      givenBack = gunner!.gun && !gunner!.gun.tool.lost && !gunner!.gun.tool.holstered ? gunner!.weapon : 'fists'
      return refuse(why)
    }
    const { ...before } = carried
    // another gun in the hand: the one that is gone is given up
    if (missing !== '') {
      missing = ''
      dropLoose('main')
      retaker?.dispose()
      disarmer?.dispose()
    }
    if (weapon === carried.third) carried.third = carried.main
    carried.main = weapon
    if (isLeftGone && carried.second) options.player?.takeOff?.(carried.second)
    isLeftGone = false
    if (wearGuns() || !before.main) return
    // what is no gun (a kick, a hammer) leaves the guns in their holsters
    Object.assign(carried, before)
    wearGuns()
  }
  /** Does `then`, which dresses the body with these guns too, once they are made, one a frame. */
  const withGuns = (more: { readonly second?: CarriedGun; readonly third?: CarriedGun }, then: () => void, also?: readonly (() => void)[]): void => {
    const main = gunIn('main'), second = more.second ?? gunIn('second'), third = more.third ?? gunIn('third')
    if (!gunner || !guns || !main) return then()
    guns.ahead(gunner.asksFor({ main, ...(second ? { second } : {}), ...(third ? { third } : {}) }), then, also)
  }
  /** Another gun for the other hand (empty: none), in it or in its holster. */
  const giveSecond = (weapon: string, inHand: boolean): void => {
    carried.second = weapon
    isSecondLost = false
    dropLoose('second')
    if (weapon) settings.shield = ''
    isLeftGone = false
    if (!options.player?.takeOff?.(weapon && inHand ? weapon : null) && inHand && weapon) carried.second = ''
    isLeftGone = false
    wearGuns()
  }
  const onHand = (off: boolean, weapon: string | null): void => {
    if (!off && weapon && missing !== '') {
      missing = ''
      dropLoose('main')
    }
    // out of the hand in the middle of a reload, it is not loaded by itself on the floor
    if (weapon === null && (off ? gunner?.offGun : gunner?.gun)?.tool.lost) host?.command?.({ type: 'let_go', hand: off ? 'L' : 'R' })
    // the hand is the body's as soon as the gun is on its way: no shot from the holster
    if (off) options.player?.takeOff?.(weapon)
    else options.player?.take(weapon ?? 'fists', true)
    isLeftGone = false
  }
  /** Who is before the shield, and how far its front is from them, metres: the one behind a shield is met at that. */
  const facedBy = ({ from, direction }: Pick<ShieldBlow, 'from' | 'direction'>): { readonly target: MannequinTarget; readonly gap: number; readonly isShielded: boolean } | null => {
    let first: { target: MannequinTarget; gap: number; isShielded: boolean } | null = null
    for (const [i, { target }] of targets.entries()) {
      if (target.down) continue
      const isShielded = i === 0 && Boolean(bearer?.front) && facesShieldOf(target, from)
      const { x, z } = target.avatar.root.position
      const across = Math.abs((x - from.x) * direction.z - (z - from.z) * direction.x)
      const gap = isShielded ? (across < BLOW.half * 2 ? (x - from.x) * direction.x + (z - from.z) * direction.z - bearer!.front : Infinity) : target.aheadOf(from, direction, BLOW.half)
      if (gap > -BLOW.half && gap < (first?.gap ?? Infinity)) first = { target, gap, isShielded }
    }
    return first
  }
  const bash = (): boolean => {
    const front = gunner?.shieldFront, step = options.player?.step
    if (!gunner || !front) return false
    const faced = facedBy(front), way = [front.direction.x, 0, front.direction.z] as const
    if (!gunner.bash()) return false
    const short = (faced?.gap ?? Infinity) - BLOW.reach
    if (short > 0 && short <= BLOW.step && !gunner.avatar.kneeling) step?.({ away: way, distance: short, seconds: BLOW.seconds, planted: true })
    return true
  }
  const onBlow = (blow: ShieldBlow): void => {
    const faced = facedBy(blow)
    if (!faced || faced.gap > BLOW.touches) return options.player?.strike?.(blow)
    faced.target.shoved([blow.direction.x, 0, blow.direction.z], blow.impulse ?? 0)
    options.player?.guns.hear?.(faced.isShielded ? 'shield_clash' : 'shield_bash')
  }
  const onShieldDropped = (body: GunnerShield['body']): void => {
    clearFloor()
    onFloor = body
    fell = null
    isStill = false
    settings.shield = ''
    wearGuns()
  }
  /** The hand is at the one on the floor: the body is dressed with that one. */
  const onShieldTaken = (): void => {
    onFloor = null
    settings.shield = RANGE_SHIELD_ID
    wearGuns()
  }
  const shieldNear = (): boolean => {
    const { position } = onFloor!.root as THREE_NS.Object3D, me = gunner!.avatar.root.position
    return Math.hypot(position.x - me.x, position.z - me.z) < SHIELD_NEAR
  }
  /** Lets go of the shield, or takes it: off the floor where it was let go of, else off its sling. */
  const shieldKey = (): boolean => {
    if (!gunner) return false
    const { shield } = text.carry
    if (gunner.shield) {
      if (!gunner.dropShield()) refuse(shield.busy)
      return true
    }
    if (gunner.lying || missing !== '') refuse(shield.busy)
    else if (onFloor && !isStill) waitsStill = STILL.waits
    else if (onFloor) pickShield()
    else onChange({ kind: 'control', id: 'shield', value: true } as BenchChange)
    return true
  }
  const whipAim = createWhipAim(WHIP.regions)
  let whipLock: WhipLock | null = null
  const whipShoulder = new Float64Array(3), whipLook = new Float64Array(3)
  let whipOff = false
  /** A step toward who is struck by what `by` makes of how far they are from the working shoulder, metres: away from them when negative. */
  const stepBy = (target: WhipTarget, by: (far: number) => number, seconds: number): void => {
    const frame = target.aimBody()?.frame
    if (!frame) return
    const { x, z } = frame
    const dx = x - whipShoulder[0]!, dz = z - whipShoulder[2]!, far = Math.hypot(dx, dz)
    const distance = by(far)
    if (!far) return
    const way = (Math.sign(distance) || 1) / far
    options.player?.step?.({ away: [dx * way, 0, dz * way], distance: Math.abs(distance), seconds, planted: true })
  }
  /** The blow with the butt: at the region under the aim of whoever is in reach, with a step in when the arm lacks it; ahead with nobody there. */
  const whip = (off: boolean): boolean => {
    if (!gunner || !host || !whipSpot) return false
    if (gunner.lying) {
      refuse(text.noWhip)
      return true
    }
    const body = gunner, spot = whipSpot
    const { yaw, pitch, cameraMode } = host.player()
    const level = Math.cos(pitch)
    const look = [-Math.sin(yaw) * level, Math.sin(pitch), -Math.cos(yaw) * level]
    const eye = body.avatar.eye().toArray()
    aimLookOf(eye, look, cameraMode === 'third' ? (host.aimTarget?.() ?? null) : null, whipLook)
    body.shoulder(spot, off).toArray(whipShoulder)
    const canStep = options.player?.step !== undefined && body.avatar.kneeling === null
    // who stands behind a shield takes it on the shield
    const open: WhipTarget[] = [...targets.filter((_, i) => !(bearer && i === 0)).map(({ target }) => target), ...(options.player?.inReach?.() ?? [])]
    const tool = (off ? body.offGun : body.gun)?.tool, lunges = tool?.lunges ?? null
    const lock = whipAim.lock(open, { eye, look: whipLook, shoulder: whipShoulder, yaw: yaw + Math.PI, reach: lunges?.reach ?? WHIP.reach, step: canStep ? (lunges?.step ?? WHIP.step) : 0 })
    const follow = lock && ((point: THREE_NS.Vector3) => whipAim.follow(lock, body.shoulder(spot, off).toArray(whipShoulder), point))
    if (!body.whip(follow, off)) return false
    whipLock = lock
    whipOff = off
    if (lock && canStep) stepBy(lock.target, (far) => (lock.short > WHIP.near ? lock.short : Math.min(0, far - (lunges?.room ?? WHIP.room))), tool!.whip!.lands)
    // the feet of a blow of the whole body are its own: who walks stops for it
    else if (lunges && canStep) options.player?.step?.({ away: [0, 0, -1], distance: 0, seconds: tool!.whip!.lands, planted: true })
    return true
  }
  const chambered = (off: boolean): boolean | undefined => handToolOf(slotOf(off))?.chambered
  /** The action worked by hand: the rule throws out what was chambered or chambers a round; true when none is left. */
  const onRacked = (): boolean => {
    host!.command?.({ type: 'rack' })
    return host!.tool().ammo === 0
  }
  /** The bolt left behind in its notch by hand, or let go from it; true when no round is left. */
  const onHeld = (on: boolean): boolean => {
    host!.command?.({ type: 'hold_open', on })
    return host!.tool().ammo === 0
  }
  const onWhip = (blow: ShieldBlow): void => {
    const lock = whipLock
    whipLock = null
    const frame = lock?.target.aimBody()?.frame
    if (!lock || !frame) return options.player?.strike?.(blow)
    const { x, z } = frame
    const way = blow.direction.set(x - blow.from.x, 0, z - blow.from.z).normalize()
    whipAim.follow(lock, blow.from.toArray(), whipSpot!)
    lock.target.struck({ at: whipSpot!.toArray() as [number, number, number], direction: [way.x, way.y, way.z], energy: blow.energy, region: lock.region, onFace: whipAim.onFace(lock, blow.from.toArray()) })
    if (gunner && whipSpot && !gunner.avatar.kneeling) {
      gunner.shoulder(whipSpot, whipOff).toArray(whipShoulder)
      stepBy(lock.target, (far) => -Math.min(WHIP.back, Math.max(0, WHIP.clear - far)), WHIP.backFor)
    }
    options.player?.guns.hear?.('pistol_whip')
  }
  /** The body made again with the settings, holding what it held. */
  const dress = (): void => {
    if (!host || !options.player) return
    const before = gunner
    const { weapon } = host.tool()
    gunner = createMannequinGunner({ THREE: host.THREE as Three, solve, ...(options.player.shields && host.addObject ? { shields: options.player.shields(host.addObject.bind(host)), onBlow, onShieldDropped, onShieldTaken } : {}), onWhip, onRacked, onHeld, chambered, nearest: standsNearest, ...(options.player.look ? { look: options.player.look } : {}), guns: guns!, player: host.player, camera: host.camera as THREE_NS.Object3D, ...(host.aimTarget ? { target: host.aimTarget.bind(host) } : {}), side: options.handedness?.current ?? 'R', settings, onHand, ...(options.player.step ? { step: options.player.step } : {}), ...(options.player.turnView ? { turnView: options.player.turnView } : {}) })
    unready.clear()
    for (const { target } of targets) unready.add(target.avatar)
    unready.add(gunner.avatar)
    gunner.guard = before?.guard ?? null
    ownWounds = createBodyWounds(gunner.avatar.skeleton)
    gunner.avatar.setWounds(ownWounds.capabilities)
    const hands = (gunner.hands = handsUseOf(ownWounds.capabilities)), { avatar } = gunner
    avatar.chooseStrike((id) => blowByArms(hands, id, (blow) => handOfBlow(avatar, blow)))
    options.player.wear(gunner.avatar)
    retaker?.dispose()
    disarmer?.dispose()
    missing = ''
    isSecondLost = false
    dropLoose()
    before?.dispose()
    if (!BARE_HANDS.has(weapon) && !gunner.wield(weapon) && !carried.main) carried.main = weapon
    wearGuns()
  }
  /** Its own safety does not let it be done, and the player is told why. */
  const refusedBySafety = (what: string): boolean => {
    const isOffOnly = gunner?.gun?.tool.holstered === true && gunner.carried.some(({ slot, inHand }) => slot === 'second' && inHand)
    const tool = (isOffOnly ? gunner?.offGun : gunner?.gun)?.tool
    const why = tool && !tool.holstered && !(what === 'safety_on' && tool.safe) ? tool.refuses(what as GunnerAction) : null
    if (why) refuse(text.refused[why])
    return why !== null
  }
  const work = (what: (typeof KEYS)[string]): boolean => {
    if (!gunner || !options.player) return false
    // with one gun out, the keys are its own, whichever hand has it
    const isOffOnly = gunner.gun?.tool.holstered === true && gunner.carried.some(({ slot, inHand }) => slot === 'second' && inHand)
    const gun = isOffOnly ? gunner.offGun : gunner.gun
    if (!gun) return false
    if (what === 'bash') return bash()
    if (gunner.carriesOnly && NOT_CRAWLING.has(what === 'hammer' ? 'cock' : what)) {
      refuse(text.hands.stopFirst)
      return true
    }
    if (gun.bothHands && cannotKeep(isOffOnly ? 'second' : mainSlot())) {
      refuse(text.hands.needsBoth)
      return true
    }
    // a gun with nothing for the key says so; H on a knee and C are the body's own
    const isBodyKey = what === 'lie' || (what === 'low' && gunner.avatar.kneeling !== null)
    if (!isBodyKey && gun.tool.offers?.(what === 'low' ? 'guard' : what) === false) {
      refuse(text.noKey)
      return true
    }
    if (what === 'whip') return whip(isOffOnly)
    if (what === 'lie') {
      lie(!gunner.lying)
      return true
    }
    if (what === 'low') {
      // the key is the room's own when the body is not on its knee
      if (gunner.avatar.kneeling) gunner.low = !gunner.low
      return gunner.avatar.kneeling !== null
    }
    if (what === 'one_hand') {
      if (gun.bothHands) {
        refuse(text.hands.needsBoth)
        return true
      }
      settings.oneHanded = !settings.oneHanded
      host?.bench?.patch('one_handed', { value: settings.oneHanded })
      return true
    }
    if (what === 'hammer') return (gun.tool.cocked && refusedBySafety('decock')) || gunner.act(gun.tool.cocked ? 'decock' : 'cock', undefined, isOffOnly) || gun.tool.action !== null
    if (!gun.works) return false
    if (what === 'guard') {
      gunner.guard = GUARD_AFTER[gunner.guard ?? 'aim']
      host?.bench?.patch('guard', { value: GUARD_IDS[gunner.guard ?? 'aim'] })
      return true
    }
    if (refusedBySafety(what)) return true
    if (what === 'holster') {
      holsterOf(slotOf(false))
      return true
    }
    return gunner.act(what, undefined, isOffOnly) || gun.tool.action !== null
  }
  /** Why it is not done: over the scene for whoever plays, and on the panel. */
  const refuse = (why: string): void => {
    menu?.say(why)
    host?.bench?.sheet?.({ kicker: text.name, title: why, body: text.body })
  }
  const lie = (on: boolean): void => {
    if (!gunner) return
    const { upright } = gunner
    if (on && upright) return refuse(text.cannotLie[upright])
    gunner.lying = on
  }
  /** C is the room's crouch; twice it lies down, and lying it gets up. */
  const onCrouchKey = (event: KeyboardEvent): boolean => {
    if (!gunner) return false
    const now = event.timeStamp / 1000
    const isPair = now - crouchedAt <= pure.PRONE_RULES.doubleTap
    crouchedAt = now
    const wasDown = gunner.avatar.prone() !== null || gunner.lying
    if (wasDown) lie(false)
    else if (isPair) lie(true)
    return wasDown || isPair
  }
  /** The hand that slot's gun is of holds none. */
  const cannotKeep = (slot: CarriedSlot): boolean => {
    // (the first and the third are of the same hand)
    const gun = slot === 'second' ? gunner?.offGun : gunner?.gun
    return gun !== null && gun !== undefined && gunner?.hands?.keeps(gun.tool.side, gun.bothHands) === false
  }
  /** A gun drawn or put away, or why it is not. */
  const holsterOf = (slot: CarriedSlot): void => {
    if (!gunner || gunner.toggle(slot)) return
    if (gunner.carried.some((gun) => gun.slot === slot && !gun.inHand) && cannotKeep(slot)) return refuse((slot === 'second' ? gunner.offGun : gunner.gun)?.bothHands ? text.hands.needsBoth : text.hands.cannotHold)
    if (gunner.shield && gunner.carried.some((gun) => gun.slot === slot && !gun.inHand && guns?.bothHands?.(gun.weapon))) return refuse(text.hands.noShield)
    const why = gunner.refusesLying(slot)
    if (why) refuse(text.notLying[why])
    else if (gunner.gun?.tool.slung === false && !gunner.gun.tool.holstered) refuse(text.noSling)
  }
  const choose = (slot: CarryEntry): void => {
    menu?.toggle(false)
    if (slot === 'shield') shieldKey()
    else holsterOf(slot)
  }
  /** The holster key: Shift for the other hand's gun; with a third gun it answers when it comes up, for it may be held to choose. */
  const onHolsterKey = (event: KeyboardEvent): boolean => {
    if (menu?.open) menu.toggle(false)
    else if (event.shiftKey && !carried.second && options.player?.shields) shieldKey()
    else if (event.shiftKey) holsterOf('second')
    else if ((carried.third || options.player?.shields) && gunner?.gun?.works) holsterKeyAt = performance.now()
    else return work('holster')
    return true
  }
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code !== HOLSTER_KEY || holsterKeyAt === 0) return
    holsterKeyAt = 0
    work('holster')
  }
  const typing = (event: KeyboardEvent): boolean => TEXT_FIELDS.has((event.target as HTMLElement | null)?.tagName ?? '')
  /** With a gun in each hand the right button fires too. */
  const isPairOut = (body: MannequinGunner): boolean => body.offGun !== null && !body.offGun.tool.holstered
  /** Back twice turns the body about; the key goes on to the room, which walks backwards by it. */
  const onBackKey = (event: KeyboardEvent): void => {
    if (!gunner?.pressBack(event.timeStamp / 1000)) return
    // a burst going on stops: the finger is off the trigger
    waitingShot = null
    for (const button of isPairOut(gunner) ? [0, 2] : [0]) window.dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true }))
  }
  /** A shot is not fired from a guard: the gun comes to the aim first. */
  const onMouseDown = (event: MouseEvent): void => {
    if (!gunner || !document.pointerLockElement || !event.target) return
    if (gunner.turningAbout && (event.button === 0 || (event.button === 2 && isPairOut(gunner)))) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (event.button !== 0) return
    // no shot from a gun of two hands dragged in one
    if (gunner.carriesOnly) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return refuse(text.hands.stopFirst)
    }
    // no shot from a gun swung by its butt
    const isSwung = gunner.gun?.tool.action === 'whip'
    if (gunner.guarded <= AT_AIM && !isSwung) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (isSwung) return
    gunner.toAim()
    waitingShot = { on: event.target, button: event.button, isUp: false }
  }
  const onMouseUp = (event: MouseEvent): void => {
    if (waitingShot?.button === event.button) waitingShot.isUp = true
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (BACK_KEYS.has(event.code) && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !typing(event)) onBackKey(event)
    if (gunner?.turningAbout && (WAIT_TURNING.has(event.code) || KEYS[event.code]) && !event.ctrlKey && !event.metaKey && !typing(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (event.code === 'KeyB' && !event.repeat && !event.ctrlKey && !event.metaKey && !typing(event) && refusedBySafety('safety_on')) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    // nor is a gun of two hands loaded by a body crawling
    if (BOTH_HANDS_KEYS.has(event.code) && gunner?.carriesOnly && !event.ctrlKey && !event.metaKey && !typing(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) refuse(text.hands.stopFirst)
      return
    }
    // what takes both hands on a pistol waits for a healed arm: no magazine goes in by itself
    if (BOTH_HANDS_KEYS.has(event.code) && gunner?.gun?.works && gunner.hands?.both === false && !event.ctrlKey && !event.metaKey && !typing(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) refuse(gunner.gun.bothHands ? text.hands.needsBoth : text.hands.oneHand)
      return
    }
    if (BOTH_HANDS_KEYS.has(event.code) && gunner?.shield && !gunner.shield.hung && !event.ctrlKey && !event.metaKey && !typing(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      const tool = host!.tool()
      if (event.repeat || (event.code === 'KeyR' && tool.ammo >= tool.capacity)) return
      waitingKey = event.code
      gunner.freeHand()
      return
    }
    const digit = menu?.open && !typing(event) ? /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1] : undefined
    if (digit) {
      event.preventDefault()
      event.stopImmediatePropagation()
      const chosen = listed[Number(digit) - 1]
      if (chosen && !event.repeat) choose(chosen)
      return
    }
    if (event.code === 'KeyC' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !typing(event) && onCrouchKey(event)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if ((event.code === 'KeyY' || event.code === 'KeyE') && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !typing(event) && (event.code === 'KeyE' ? (event.shiftKey ? goFor('knock') : recover()) : sendFor(event.shiftKey ? 'knock' : 'seize'))) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    const what = event.shiftKey && event.code === 'KeyO' ? 'one_hand' : event.shiftKey && event.code === 'KeyF' ? 'hold_open' : event.code === 'KeyG' && !event.shiftKey && gunner?.shield ? 'bash' : KEYS[event.code]
    if (!what || event.repeat || event.ctrlKey || event.metaKey || event.altKey || host?.playerHeld?.() || typing(event)) return
    const isOther = what === 'whip' && event.shiftKey && gunner?.offGun && !gunner.offGun.tool.holstered
    if (!(event.code === HOLSTER_KEY ? onHolsterKey(event) : isOther ? whip(true) : work(what))) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  /** The body changes the magazine the room began to; what takes two hands stops with one that cannot. */
  const reloads = (body: MannequinGunner, { kind, duration, rounds }: Extract<HostEvent, { readonly type: 'reload' }>, off: boolean): void => {
    const isDone = body.act(kind === 'empty' ? 'reload_empty' : 'reload', duration, off, rounds)
    if (!isDone && (body.hands?.both === false || body.carriesOnly) && (off ? body.offGun : body.gun)?.works) host?.command?.({ type: 'let_go', hand: off ? 'L' : 'R' })
  }
  /** The events of the other hand's gun. */
  const onOffHand = (body: MannequinGunner, event: HostEvent & { readonly weapon: string }): void => {
    if (event.type === 'tool') {
      if (event.weapon === '') isLeftGone = body.carried.some(({ slot, inHand }) => slot === 'second' && inHand)
      else if (event.weapon !== carried.second) {
        carried.second = event.weapon
        wearGuns()
      }
    } else if (event.weapon !== body.offWeapon) return
    else if (event.type === 'shot') body.fired(event.rounds ?? 1, host!.tool().offHand?.ammo === 0, true)
    else if (event.type === 'reload' && event.phase === 'start') reloads(body, event, true)
    else if (event.type === 'reload') body.cutReload(true)
    else if (event.type === 'stow') body.stow(event.on, event.duration ?? 0, true)
  }
  const onEvent = (event: HostEvent): void => {
    if (!gunner || !('weapon' in event) || event.type === 'holster') return
    if ('hand' in event && event.hand === 'L') {
      onOffHand(gunner, event)
      return
    }
    if (event.type === 'tool') {
      // its own hands' tools are the ones the room has already
      const isKnown = gunner.carried.some(({ slot, weapon, inHand }) => slot !== 'second' && inHand && weapon === event.weapon)
      // bare hands have let go of whatever they held
      if (BARE_HANDS.has(event.weapon) && (gunner.wielded || !gunner.gun?.works)) {
        gunner.wield('')
        wearGuns()
      } else if (!isKnown && !BARE_HANDS.has(event.weapon)) pick(event.weapon)
      else if (isKnown && isLeftGone && carried.second) pick(event.weapon)
    } else if (event.type === 'motion' && event.weapon === gunner.wielded) gunner.swing(event.motion)
    else if (event.weapon !== gunner.weapon) return
    else if (event.type === 'shot') gunner.fired(event.rounds ?? 1, host!.tool().ammo === 0)
    else if (event.type === 'reload' && event.phase === 'start') reloads(gunner, event, false)
    else if (event.type === 'reload') {
      gunner.cutReload()
      gunner.loaded('done')
    }
    else if (event.type === 'clear' && event.phase === 'start') gunner.act('clear')
    else if (event.type === 'feed') gunner.loaded('round')
    else if (event.type === 'stage' && event.stage === 'pump_cycle') gunner.loaded('work')
    else if (event.type === 'attachment' && event.action !== 'break') gunner.accessory({ action: event.action, id: event.attachment, mount: event.mount, ...(event.duration ? { seconds: event.duration } : {}) })
    else if (event.type === 'stow') gunner.stow(event.on, event.duration ?? 0)
  }
  const onFrame = (dt: number): void => {
    if (givenBack) {
      options.player?.take(givenBack, true)
      givenBack = ''
    }
    // the accessories go back on the gun taken again, one job at a time
    if (isRestoring && gunner && host?.command && host.tool().weapon === kept!.weapon) isRestoring = !restoreParts(kept!, host.tool(), host.command.bind(host))
    prepareOne()
    guns?.step()
    disarmer?.update(dt)
    retaker?.update(dt)
    // in the hand from where it lay on
    if (gunner?.gun && !gunner.gun.tool.lost && gunner.gun.tool.model.visible) dropLoose('main')
    for (const { gun } of looses) gun.update(dt)
    for (const { target } of targets) target.update(dt)
    bearer?.update(dt)
    watchFloor(dt)
    if (!gunner) return
    ownWounds?.step(dt, gunner.avatar.falling() ? gunner.avatar.drawn : null)
    openHands()
    const tool = host!.tool()
    if (tool.weapon === gunner.weapon) {
      gunner.loadedRounds(tool.ammo)
      gunner.pulling(tool.pulling)
      gunner.levers(leversOf(tool))
      gunner.fitted(partsOf(tool, false))
    }
    if (tool.offHand?.weapon === gunner.offWeapon && tool.offHand) {
      gunner.loadedRounds(tool.offHand.ammo, true)
      gunner.pulling(tool.offHand.pulling, true)
      gunner.levers(leversOf(tool.offHand), true)
      gunner.fitted(partsOf(tool.offHand, true), true)
    }
    const front = gunner.shieldFront
    if (front) gunner.shield!.against(facedBy(front)?.gap ?? null)
    gunner.update(dt, tool.reloading)
    if (waitingShot && gunner.guarded <= AT_AIM) {
      const { on, button, isUp } = waitingShot
      waitingShot = null
      on.dispatchEvent(new MouseEvent('mousedown', { button, bubbles: true, cancelable: true }))
      if (isUp) window.dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true }))
    }
    if (waitingKey && gunner.freeHand()) {
      const code = waitingKey
      waitingKey = ''
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
    }
    if (isLeftGone) {
      isLeftGone = false
      gunner.toggle('second')
    }
    if (holsterKeyAt > 0 && performance.now() - holsterKeyAt > HOLD_TO_CHOOSE) {
      holsterKeyAt = 0
      menu?.toggle(true)
    }
    count(gunner)
  }
  let toldAs = ''
  /** What the numbers of the menu are of. */
  let listed: readonly CarryEntry[] = []
  /** How far the arm that holds it sends each gun's rounds off, degrees, as the room was told. */
  const shaken = { main: new Map<string, number>(), off: new Map<string, number>() }
  const tellShake = (body: MannequinGunner, off: boolean): void => {
    const gun = off ? body.offGun : body.gun, told = off ? shaken.off : shaken.main
    if (!body.hands || !gun?.works || gun.tool.lost || gun.tool.holstered) return
    const { id, side } = gun.tool, unsteadyDeg = unsteadyOf(body.hands.shake(side))
    if ((told.get(id) ?? 0) === unsteadyDeg || !handToolOf(slotOf(off))) return
    told.set(id, unsteadyDeg)
    host?.command?.({ type: 'stance', unsteadyDeg, hand: off ? 'L' : 'R' })
  }
  /** The guns in the hands shoot steady again, as the module leaves them to the room. */
  const steadyHands = (): void => {
    const { weapon, offHand } = host!.tool()
    for (const [told, id, hand] of [[shaken.main, weapon, 'R'], [shaken.off, offHand?.weapon, 'L']] as const) {
      if (!id || !told.get(id)) continue
      told.delete(id)
      host!.command?.({ type: 'stance', unsteadyDeg: 0, hand })
    }
  }
  /** What each gun has left, on the screen; and the room's rounds in reserve, those of the magazines in its pouch. */
  const count = (body: MannequinGunner): void => {
    // the rule's spread and recoil are those of the hands the gun is in; each gun keeps its own
    const heldAs = `${body.gun?.tool.id}:${body.grip.hands}`
    if (heldAs !== toldAs) {
      toldAs = heldAs
      host?.command?.({ type: 'stance', oneHanded: body.grip.hands === 1 })
    }
    tellShake(body, false)
    tellShake(body, true)
    const lines = body.carried.filter(({ slot }) => slot !== missing && !(slot === 'second' && isSecondLost)).map(({ slot, weapon, holster, inHand, spares }) => {
      const tool = inHand ? handToolOf(slot) : undefined
      if (tool) {
        seen[slot] = { weapon, ammo: tool.ammo, capacity: tool.capacity, reserve: tool.reserve }
        const asked = settings.counted ? spares * tool.capacity : NO_END
        const isIdle = !tool.reloading && (slot === 'second' ? body.offGun : body.gun)?.tool.action === null
        if (isIdle && tool.reserve !== asked && (settings.counted || tool.reserve === 0 || wasCounted)) options.player?.reserve?.(asked, slot === 'second')
      }
      const last = seen[slot]?.weapon === weapon ? seen[slot] : undefined
      const { name, loose } = called(weapon)
      // (a reserve without end is not a number to read)
      const left = loose ? (last && last.reserve < NO_END ? `${last.reserve} ${text.carry.rounds}` : '') : spares === 1 ? text.carry.spares[0] : `${spares} ${text.carry.spares[1]}`
      return { slot, name, place: inHand ? text.carry.inHand : text[holster].split(' (')[0]!.toLowerCase(), inHand, rounds: last ? `${last.ammo}/${last.capacity}` : '—', spares: left }
    })
    const { shield } = text.carry
    const line = { slot: 'shield' as const, name: shield.name, place: body.shield ? text.carry.inHand : onFloor ? shield.floor : shield.off, inHand: body.shield !== null, rounds: '', spares: '' }
    const all = options.player?.shields && lines.length > 0 ? [...lines, line] : lines
    listed = all.map((entry) => entry.slot)
    menu?.show(all)
  }

  const onChange = (change: BenchChange): void => {
    if (change.kind === 'action') {
      if (change.id === 'clear_holes') for (const { target } of targets) target.clear()
      else if (change.id === HOLSTER_ACTION) work('holster')
      else if (change.id === 'restock') gunner?.restock()
      else if (change.id === 'npc_seize') sendFor('seize')
      else if (change.id === 'npc_knock') sendFor('knock')
      else if (change.id === 'npc_arm') armSomeone()
      else if (Object.values(KEYS).some((what) => what === change.id)) work(change.id as (typeof KEYS)[string])
    }
    if (change.kind !== 'control') return
    if (change.id === WOUND_PLAYER) ownWounds?.set(String(change.value))
    if (change.id === WOUND_OTHER) nearest()?.wounds.set(String(change.value))
    if (change.id === 'inside') {
      inside = change.value === 'xray' ? 'xray' : 'skin'
      for (const { target } of targets) target.avatar.mannequin.setLevel(inside)
    }
    if (change.id === 'handed' && options.handedness && change.value !== options.handedness.current) {
      const tool = host!.tool()
      options.handedness.set(change.value === 'L' ? 'L' : 'R', writeRangeKept({ settings, second: carried.second, third: carried.third, weapon: carried.main || tool.weapon, parts: tool.attachments ?? [], inside }))
    }
    if (change.id === 'finish') {
      const weapon = gunner?.weapon
      const shown = weapon && (settings.finishes[weapon] ?? options.player?.guns.finishesOf(weapon)[0])
      if (!weapon || change.value === shown || !options.player?.guns.finishesOf(weapon).includes(String(change.value))) return
      settings.finishes[weapon] = String(change.value)
      wearGuns()
    } else if (change.id === 'sights') {
      if (change.value === (settings.sights ?? 'dots')) return
      settings.sights = change.value === 'fiber' ? 'fiber' : 'dots'
      wearGuns()
    } else if (change.id === 'support_grip') {
      if (change.value === settings.supportGrip) return
      Object.assign(settings, { supportGrip: change.value })
      wearGuns()
    } else if (change.id === 'guard') {
      if (gunner) gunner.guard = change.value === 'high' ? 'high' : change.value === 'guard_low' ? 'low' : null
    } else if (change.id === 'one_handed') {
      settings.oneHanded = Boolean(change.value)
    } else if (change.id === 'pair') {
      const isPair = carried.second !== '' && carried.second === carried.main && handToolOf('second') !== undefined
      if (!gunner || !carried.main || Boolean(change.value) === isPair) return
      if (change.value) withGuns({ second: { weapon: carried.main, inHand: true } }, () => giveSecond(carried.main, true))
      else giveSecond('', true)
    } else if (change.id === 'second_pistol') {
      const weapon = change.value === NO_GUN ? '' : String(change.value)
      if (weapon === carried.second && !isSecondLost) return
      if (weapon) withGuns({ second: { weapon, inHand: false } }, () => giveSecond(weapon, false))
      else giveSecond('', false)
    } else if (change.id === 'third_pistol') {
      const weapon = change.value === NO_GUN ? '' : String(change.value)
      if (weapon === carried.third) return
      const give = (): void => {
        // the room counts one of a gun for the firing hand
        if (weapon !== carried.main) carried.third = weapon
        if (gunner?.weapon !== carried.main && !handToolOf('main')) options.player?.take('fists', true)
        wearGuns()
      }
      if (weapon) withGuns({ third: { weapon, inHand: false } }, give)
      else give()
    } else if (change.id === 'second_holster' || change.id === 'third_holster') {
      Object.assign(settings, { [change.id === 'second_holster' ? 'secondHolster' : 'thirdHolster']: change.value as HolsterChoice })
      wearGuns()
    } else if (change.id === 'counted') {
      settings.counted = change.value === true
      wasCounted = !settings.counted
      wearGuns()
    } else if (change.id === 'shield_target') arm(change.value === true)
    else if (change.id === 'shield') {
      if (!gunner || Boolean(change.value) === (gunner.shield !== null)) return
      if (change.value && gunner.refusesShield) {
        host?.bench?.patch('shield', { value: false })
        return refuse(text.hands.noShield)
      }
      if (change.value) clearFloor()
      const wear = (): void => {
        settings.shield = change.value ? RANGE_SHIELD_ID : ''
        if (change.value) carried.second = ''
        if (change.value) options.player?.takeOff?.(null)
        isLeftGone = false
        wearGuns()
      }
      if (change.value) gunner.hangShield()
      if (change.value) withGuns({}, wear, [() => gunner?.readyShield(RANGE_SHIELD_ID)])
      else wear()
    } else if (change.id === 'holster' || change.id === 'pouch' || change.id === 'vest') {
      if (change.value === settings[change.id]) return
      Object.assign(settings, { [change.id]: change.value })
      if (!wearGuns()) dress()
    } else if (change.id === 'sex') {
      if (change.value === settings.sex) return
      settings.sex = change.value === 'female' ? 'female' : 'male'
      dress()
    }
  }
  const choice = <TId extends string>(id: string, name: string, ids: readonly TId[], chosen: TId): ModuleControl => ({ kind: 'choice', id, name, options: ids.map((entry) => ({ id: entry, name: text[entry as 'waist'] })), default: chosen })

  return {
    keptWeapon: kept?.weapon ?? null,
    id: MANNEQUIN_RANGE_ID,
    name: text.name,
    group: text.name,
    items: () => [],
    carryShield: (on) => onChange({ kind: 'control', id: 'shield', value: on } as BenchChange),
    get isGuarding() {
      return Boolean(gunner?.shield && !gunner.shield.hung)
    },
    ready: async () => {
      await Promise.all(targets.map(({ target }) => target.ready))
      // a clip at a time, the page breathing between them
      while (prepareOne()) await new Promise((next) => setTimeout(next, 0))
    },
    area: () => {
      show()
      return { placements: [], view: { eye: [0, gunner?.avatar.eye().y ?? EYE_HEIGHT, 0], target: [0, 1.25, -3], stands: true } }
    },
    controls: (): ModuleControl[] => [
      ...(options.player
        ? [
            choice('holster', text.holster, ['waist', 'thigh', 'chest', 'ankle'], settings.holster),
            choice('pouch', text.pouch, ['waist', 'thigh', 'chest', 'side'], settings.pouch),
            { kind: 'boolean' as const, id: 'vest', name: text.vest, default: settings.vest },
            choice('sex', text.sex, ['male', 'female'], settings.sex),
            { kind: 'boolean' as const, id: 'one_handed', name: text.oneHanded, default: settings.oneHanded ?? false },
            ...(options.player.takeOff ? [{ kind: 'boolean' as const, id: 'pair', name: text.pair, default: false }] : []),
            ...(options.player.takeOff && handguns.length > 0
              ? [
                  { kind: 'choice' as const, id: 'second_pistol', name: text.second, options: [{ id: NO_GUN, name: text.noGun }, ...handguns], default: NO_GUN },
                  choice('second_holster', text.secondHolster, ['waist', 'thigh', 'chest'], settings.secondHolster ?? 'waist'),
                  { kind: 'choice' as const, id: 'third_pistol', name: text.third, options: [{ id: NO_GUN, name: text.noGun }, ...handguns], default: NO_GUN },
                  choice('third_holster', text.thirdHolster, ['waist', 'thigh', 'chest', 'ankle'], settings.thirdHolster ?? 'thigh'),
                ]
              : []),
            ...(options.player.reserve ? [{ kind: 'boolean' as const, id: 'counted', name: text.counted, default: settings.counted ?? false }, { kind: 'action' as const, id: 'restock', name: text.restock }] : []),
            ...(options.player.shields ? [{ kind: 'boolean' as const, id: 'shield', name: text.shield, default: Boolean(settings.shield) }, { kind: 'boolean' as const, id: 'shield_target', name: text.shieldTarget, default: false }] : []),
            ...(options.player.disarm ? [{ kind: 'action' as const, id: 'npc_seize', name: text.disarm.seize }, { kind: 'action' as const, id: 'npc_knock', name: text.disarm.knock }, { kind: 'action' as const, id: 'npc_arm', name: text.disarm.arm }] : []),
            choice('guard', text.guard, ['aim', 'high', 'guard_low'], 'aim'),
            choice('support_grip', text.supportGrip, ['wrap', 'under'], settings.supportGrip),
            choice('sights', text.sights, ['dots', 'fiber'], settings.sights ?? 'dots'),
            { kind: 'choice' as const, id: 'finish', name: text.finish, options: [{ id: AS_MADE, name: text.asMade }], default: AS_MADE },
            ...(['holster', 'rack', 'check', 'inspect', 'low', 'lie', 'hammer', 'whip', ...(options.player!.shields ? (['bash'] as const) : [])] as const).map((id) => ({ kind: 'action' as const, id: id === 'holster' ? HOLSTER_ACTION : id, name: id === 'holster' ? text.holsterGun : text[id] })),
          ]
        : []),
      ...(options.handedness ? [{ kind: 'choice' as const, id: 'handed', name: text.handed, options: [{ id: 'R', name: text.right }, { id: 'L', name: text.left }], default: options.handedness.current }] : []),
      ...(options.player ? woundControls(options.locale ?? 'pt-BR', false) : []),
      choice('inside', text.inside, ['skin', 'xray'], inside),
      { kind: 'action', id: 'clear_holes', name: text.clear },
    ],
    attach(lent) {
      host = lent
      whipSpot = new (lent.THREE as Three).Vector3()
      const stopChange = lent.bench?.onChange(onChange)
      lent.bench?.sheet?.({ kicker: text.name, title: text.sheet, body: text.body })
      if (options.player) menu = createCarryMenu(text.carry, choose)
      const { disarm } = options.player ?? {}
      if (options.player && disarm) {
        disarmer = createDisarmer({
          THREE: lent.THREE as Three,
          guns: options.player.guns,
          rules: disarm,
          gunner: () => gunner,
          groundAt: lent.groundAt,
          onChange(what) {
            if ((what === 'taken' || what === 'dropped') && gunner?.gun?.tool.lost) missing = mainSlot()
            menu?.say(text.disarm[what === 'dropped' && !gunner?.gun?.tool.lost ? 'fell' : what])
            options.player!.guns.hear?.(what === 'seized' ? what : what === 'dropped' || (what === 'kept' && !isSeized) ? 'blow' : 'let_go')
            isSeized = what === 'seized'
          },
          onDrop,
          onShot({ weapon, from, direction }) {
            const me = lent.player().position
            options.player!.guns.report?.(weapon, Math.hypot(from.x - me[0], from.z - me[2]), { origin: [from.x, from.y, from.z], direction: [direction.x, direction.y, direction.z], effects: lent.effects })
            disarm.struck?.({ weapon, direction: [direction.x, direction.y, direction.z] })
          },
        })
        retaker = createRetaker({
          THREE: lent.THREE as Three,
          rules: disarm,
          gunner: () => gunner,
          disarmer,
          ...(options.player.step ? { step: options.player.step } : {}),
          onChange(what) {
            menu?.say(text.disarm[what])
            options.player!.guns.hear?.(what === 'seizing' ? 'seized' : 'let_go')
          },
        })
      }
      dress()
      const heading = (): { readonly yaw: number; readonly free: boolean } | null => gunner?.heading ?? null
      options.player?.heading?.(heading)
      const stopEvents = lent.on(onEvent)
      lent.setBeltPace?.((work) => (work === 'reload' ? gunner?.beltPace : gunner?.fitPace) ?? 1)
      const stopFrame = lent.onFrame(onFrame)
      const stopSettling = lent.onFrame(() => bearer?.settle(), { phase: 'input', order: 1 })
      if (options.player) {
        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('keyup', onKeyUp, true)
        window.addEventListener('mousedown', onMouseDown, true)
        window.addEventListener('mouseup', onMouseUp, true)
      }
      const stopBlocker = lent.addBlocker?.((x, z, radius, from) => targets.some(({ target }, i) => {
        const { x: tx, z: tz } = target.avatar.root.position
        const far = Math.hypot(tx - x, tz - z)
        if (target.down) return false
        if (far < radius + TARGET_RADIUS) return true
        // two shields meet before the bodies do; a step away from it is always free
        const isBefore = i === 0 && Boolean(bearer?.front) && facesShieldOf(target, { x, z })
        return isBefore && far < bearer!.front + Math.max(radius, gunner?.shield ? bearer!.front : 0) && (!from || far < Math.hypot(tx - from[0], tz - from[1]))
      }))
      // at its ankle for a gun the body stays where it knelt
      const stopRooted = lent.addBlocker?.(() => gunner?.rooted ?? false)
      // the flash and the tracer leave from the mouth of the barrel in the hand that fired, not from before the eye
      const stopMuzzle = lent.setMuzzleSource?.((hand = 'R') => {
        const tool = (hand === 'L' ? gunner?.offGun : gunner?.gun)?.tool
        const mouth = !tool || tool.holstered ? null : tool.mouth?.()
        return mouth ? { ...mouth, drawsFlash: false } : null
      })
      const stopClear = lent.onClear?.(hide)
      // the room made anew has new tools, none of them told of a shake
      const stopReset = lent.onReset?.(() => {
        shaken.main.clear()
        shaken.off.clear()
      })
      return () => {
        steadyHands()
        stopReset?.()
        stopChange?.()
        stopBlocker?.()
        stopRooted?.()
        stopMuzzle?.()
        stopClear?.()
        stopEvents()
        stopFrame()
        stopSettling()
        window.removeEventListener('keydown', onKeyDown, true)
        window.removeEventListener('keyup', onKeyUp, true)
        window.removeEventListener('mousedown', onMouseDown, true)
        window.removeEventListener('mouseup', onMouseUp, true)
        menu?.dispose()
        menu = null
        options.player?.heading?.(null)
        if (gunner) options.player?.wear(null)
        retaker?.dispose()
        disarmer?.dispose()
        disarmer = null
        retaker = null
        dropLoose()
        missing = ''
        guns?.drop()
        gunner?.dispose()
        gunner = null
        hide()
        host = null
      }
    },
  }
}

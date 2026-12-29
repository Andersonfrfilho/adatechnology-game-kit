// The mission as data: what has to be done, where (a point of a building's plan, or of the street), and what it brings on. `mission.js` runs it.
import { HOSPITAL, STATION } from './mission-site.js'

export const SHOTGUN = 'remington_870'
export const PISTOL = 'beretta_92fs'
export const START = { x: -19, z: 0, look: [0, 0] }
/** Rounds carried at the start besides the ones in the gun. */
export const STARTING_ROUNDS = { [PISTOL]: 45, [SHOTGUN]: 14 }

// `hold`: seconds of E held. `gives`: rounds by weapon, weapons, medical kits. `wave`: bodies that come in from out of sight. `inside`: bodies that were already in the rooms (building, u, v).
export const STEPS = [
  {
    id: 'reach_station', title: 'Chegue à delegacia', place: { house: STATION, u: 10, v: -1.2 }, near: 2.2,
    radio: ['Central para Rocha. O comboio não vai entrar no bairro sem confirmação por rádio.', 'A delegacia tem um transmissor. Entre pelo portão da garagem.'],
    wave: 3, inside: [[STATION, 6, 1.4], [STATION, 13, 1.6]],
  },
  {
    id: 'badge', title: 'Procure o cartão do arsenal na sala do delegado', place: { house: STATION, u: 13.7, v: 2.85 }, item: 'access_badge', top: 0.78, hold: 2, action: 'Pegar o cartão',
    radio: ['O delegado guardava o cartão do arsenal na mesa dele. É a sala à direita da recepção.'],
    inside: [[STATION, 5, 6], [STATION, 9.5, 9.4]],
  },
  {
    id: 'arsenal', title: 'Abra o arsenal', place: { house: STATION, u: 1.2, v: 5.5 }, hold: 2.5, action: 'Pegar munição',
    gives: { rounds: { [SHOTGUN]: 14, [PISTOL]: 15 } },
    radio: ['Com o cartão, a porta do arsenal abre. Pegue o que tiver.'],
  },
  {
    id: 'first_wave', title: 'Segure a delegacia', clear: true, wave: 7,
    radio: ['O barulho atraiu gente. Estão entrando!'],
  },
  {
    id: 'transmitter', title: 'Verifique o rádio na sala dos investigadores', place: { house: STATION, u: 6.3, v: 7.7 }, item: 'cb_radio', top: 0.78, stays: true, hold: 2, action: 'Testar o rádio',
    radio: ['Agora o transmissor. Mesa do meio, na sala dos investigadores.'],
  },
  {
    id: 'cross', title: 'Atravesse a rua até o pronto-socorro', place: { house: HOSPITAL, u: 9, v: 1.4 }, near: 2,
    radio: ['Sem energia, o rádio está morto. O pronto-socorro do outro lado tem bateria na UTI.', 'Cuidado lá dentro. Foi o primeiro lugar a cair.'],
    wave: 3, inside: [[HOSPITAL, 4, 4.6], [HOSPITAL, 13.5, 4], [HOSPITAL, 9, 8], [HOSPITAL, 3.5, 7.6]],
  },
  {
    id: 'medicine', title: 'Pegue remédios na enfermaria', place: { house: HOSPITAL, u: 0.9, v: 7.8 }, item: 'first_aid_kit', top: 0.02, hold: 2.5, action: 'Pegar os kits médicos',
    gives: { kits: 2 }, radio: ['Aproveite e leve remédio. A enfermaria fica à esquerda, no fundo.'],
  },
  {
    id: 'battery', title: 'Tire a bateria da UTI', place: { house: HOSPITAL, u: 9, v: 9.9 }, item: 'car_battery_12v', top: 0.02, hold: 4, action: 'Soltar a bateria',
    gives: { rounds: { [PISTOL]: 15 } }, radio: ['A UTI é a porta do meio.'], inside: [[HOSPITAL, 14, 9]],
  },
  {
    id: 'ambush', title: 'Abra caminho para fora', clear: true, wave: 7, radio: ['Rocha, tem movimento na rua. Muito movimento.'],
  },
  {
    id: 'evidence', title: 'Pegue munição no depósito de provas da delegacia', place: { house: STATION, u: 1.2, v: 1.8 }, hold: 3, action: 'Pegar munição',
    gives: { rounds: { [SHOTGUN]: 18, [PISTOL]: 30 }, kits: 1 }, radio: ['Antes de ligar o rádio, encha os bolsos. O depósito de provas fica à esquerda da recepção.'],
    wave: 2,
  },
  {
    id: 'power', title: 'Ligue a bateria no rádio', place: { house: STATION, u: 6.3, v: 7.7 }, hold: 5, action: 'Ligar a bateria e transmitir', power: STATION,
    radio: ['Volte à sala dos investigadores e ligue a bateria no transmissor.'],
  },
  {
    id: 'siege', title: 'Aguente até o comboio chegar', seconds: 240, every: 26, wave: 5, supply: { place: { house: STATION, u: 1.2, v: 5.5 }, hold: 2, action: 'Pegar a munição que sobrou no arsenal', gives: { rounds: { [SHOTGUN]: 12, [PISTOL]: 30 } } },
    radio: ['Sinal recebido! O comboio está a quatro minutos. Feche as portas e aguente.', 'Ainda há munição no arsenal, se faltar.'],
  },
  {
    id: 'extraction', title: 'Corra para o comboio na rua', place: { x: 15.5, z: 0.4 }, near: 2.5, wave: 6, truck: true,
    radio: ['Comboio na rua, lado leste! Não dá para esperar. Corre!'],
  },
]

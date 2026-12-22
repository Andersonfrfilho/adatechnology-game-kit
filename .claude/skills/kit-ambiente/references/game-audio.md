# @adatechnology/game-audio

Sound as data for games: recipes planned into resolved, seeded sound plans, a WebAudio layer that builds them, distance curves, pan, a voice limiter, loops and mixing profiles taken from the teams (the game and the art scene). Sounds from recorded files too (.ogg takes with round-robin, pitch, near/far layers, indoor/outdoor tails and strength tiers), a converter for the files the team drops in, and a measuring harness of the sound criteria. Knows nothing about any game.

API completa: `packages/game-audio/README.md`.

## Quando usar e quando não usar
- Use para tocar qualquer som sintetizado do kit e para escrever o banco de sons de um pacote (armas, destruição, personagens, bichos, clima).
- Não ponha aqui os sons de um assunto: cada pacote tem o seu banco (decisão S1). Aqui ficam só a máquina, as mixagens e a `library` temporária.

## Como usar
```ts
import { createRng, planSound } from '@adatechnology/game-audio'

const plano = planSound(receita, { random: createRng(7), distance: 12 }) // null se longe demais
```

## API principal
| Função / tipo | Para que serve |
|---|---|
| `SoundRecipe`, `Layer`, `LoopRecipe`, `SoundBank` | O formato dos dados (ver `src/recipe.ts`) |
| `planSound(receita, { random, volume, distance \| position, listener, params, occlusion })` | O plano resolvido; ordem de sorteio: `vars`, `duration`, cada camada na ordem dos campos, início do ruído por último |
| `DISTANCE_CURVES`, `falloffGain`, `isSilent`, `cutoffDivisor` | Curvas dos times (jogo 0.004/0.006/0.01/0.002, Cena 0.008, bichos 70 m) |
| `panFor`, `listenerDistance` | Pan da Cena (±0.85, mínimo 2 m), distância no chão ou 3D |
| `createVoiceManager({ groups, maxVoices })` | Limite de vozes: grupos (concorrência, recarga, distância, roubo, `maxPerBurst`) e teto global 32 |
| `VoiceGroup.maxPerBurst`, `burstBoost`, `PlayOptions.group`, `IMPACT_BURST_GROUP` | Teto por rajada (precisa de `deferredStart`; sem ele o motor lança erro): das jogadas do grupo pedidas antes de a fila de início rodar, só as N mais altas (volume × curva de distância, sem raio de oclusão; empate pela ordem) criam nós; as outras não. `burstBoost` sobe as mantidas só na proporção do que caiu. `play` devolve `null` para som retido (sem handle: laço ou som que o chamador para não usa grupo com teto); `engine.stats().capped` conta os que perderam para outros mais altos, e o que a fila não alcançou a tempo (`maxLatencyMs`) entra em `dropped`. O grupo pronto `impact_burst` (16, ×1,4) vem de `DESTRUCTION_VOICE_GROUPS` (`game-destruction-three`), que o host passa em `groups` |
| `createLoopState(receita)` | Laço do jogo: nós a partir de 0.002, suavização 0.15 / 0.08 |
| `createSoundRegistry(bancos)`, `resolveMix` | Catálogo com `register`, `patch`, `remove`; perfil de mixagem |
| `GAME_SFX_CLASSES`, `noiseClassRecipe`, `GAME_SFX_BANK` | As 12 classes de ruído do jogo (tabela `P`) e a receita `burst` de cada uma |
| `MIX_PROFILES`, `DEFAULT_MIX` | `game` (mestre 0.5) e `art_scene` (compressor, reverb; padrão do kit, Q1) |
| `VOICE_GROUPS` | `undead_voice`: 5 ao mesmo tempo, um a cada 0,25 s, só a menos de 40 m; `body_blow` (6) e `body_swing` (3): impactos e movimentos das lutas entre outros, o mais novo primeiro, nada além de 30 m |
| `createAudioEngine({ seed, mix, banks, maxVoices, createContext })` | Motor WebAudio preguiçoso (sem `AudioContext` até o primeiro som; no Node tudo menos `plan` é no-op): `play`, `plan`, `loop`, `channel`, `setMix`, `setMaster`, `setBus`, `setListener`, `unlock`, `stats`, `level(bus)`, `dispose` |
| `createAudioSink(engine)` | `AudioSink` do contrato (`host.audio`) que carrega o motor em `.engine`: quem recebe o sink usa o motor do anfitrião |
| `createAudioTestModule(options?)` | `TestableModule` `audio_area`: toca qualquer som a uma distância e direção (ou da sonda na área), laços, tempestade de 20 vozes, mixagem e camadas (reverb, compressor, pan, abafamento), nível de cada barramento e o plano do som. `BENCH_BANK` tem os dois sons de prova do próprio módulo |
| `sceneNoise`, `sceneTone`, `sceneVoice`, `sceneMany`, `sceneRecipe` | As primitivas da Cena de Arte (`sNoise`, `sTone`, `voice`) como camadas de receita, na ordem de sorteio da página: quem porta um `sfx.*` da Cena monta a receita com elas (materiais, vozes, ferimentos) |
| `SampleSound` (banco `samples`), `planSample`, `engine.loadSamples`, `sampleStatus`, `setEnvironment` | Som de arquivo .ogg: tomadas `close`/`far`/`tiers`/`tail.indoor`/`tail.outdoor`, round-robin sem repetir, tom ±4%, cruzamento perto/longe 30–80 m, `intensity`, `environment`, `fallback` para a receita sintetizada enquanto o arquivo não carregou, limitador sem atraso por barramento, `choke` para rajada |
| `sampleBankFromManifest`, `scripts/sfx-convert.mjs` (`pnpm --filter @adatechnology/game-audio sfx:convert`) | originais (ZombiAdA `assets/sfx-originais/<categoria>/`) → Ogg mono 48 kHz, −1 dBFS, sem silêncio inicial, em `packages/game-audio/assets/sfx/<categoria>/` com `manifest.json` e `CREDITOS.md` (só CC0 e CC-BY no git); o jogo aponta qualquer id para os seus arquivos com `pointSamples` |
| `measureCriteria`, `recordOutput`, `CALIBRATION_SOUND`, `createSoundCheckModule` (testing) | Medição dos critérios C1–C9 no motor real (OfflineAudioContext), gravação de 3 s para o C10; área `?area=sound_check_area` da sala |
| `LIBRARY_BANK` | Casa temporária (Q12): laços `engine_saw`, `rotor_blades`, `crowd_rumble`; `horn`, `radio_static`, `siren` |

## Compõe com
`game-contracts` (`AudioSink`, `ModuleHost.audio`). Os bancos de som são de cada pacote: `game-weapons-three` (ordem `weapon`, `createWeaponAudio` é adaptador), `game-destruction-three` (`createDestructionSound`, sons dos materiais e laço de fogo); `game-characters-three` (`createCharacterSound`: vozes dos 13 tipos, ferimento, o que o jogador ouve) e `game-animals-three` (`createAnimalSound`: os 4 chamados); `game-weather` virá.

## Ambiente de teste
`examples/audio-test-area` carrega o módulo na sala (`AudioArea.loadInto(room)`, página `sala-som.html`) e tem teste no navegador (4 cenários, tocar, laço). `pnpm --filter @adatechnology/game-audio test` (vitest: plano, curvas, pan, limite de vozes com o golden das regras dos times, laços, banco).

## Cuidados
- A ordem dos campos da receita é a ordem do sorteio: trocar dois campos de lugar muda o som de uma semente.
- `order` escolhe a ordem de criação dos nós do realizador; cada uma é a de uma rotina do time, para o trace bater nó a nó.
- A ordem de construção `weapon` (camada de ruído filtrado ou oscilador, ganho próprio, direto no barramento) é a das armas; `to: 'from'` e `{ from }` sem `to` reproduzem a Cena (rampa de volta ao início, ou só `setValueAtTime`).
- `undead_voice` com `maxConcurrent: 5`: a Cena recusa com `AU.groans > 4`, então toca até cinco ao mesmo tempo.

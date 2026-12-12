# TA.5.0 — Arremesso com animação e soltura no SDK (desenho do `architect` em `opus`, 2026-12-11)

## Causa (relato do dono: o molotov sai sem animação)
- Soltar o botão chama `slot.state.release(mira)` em `game-test-room/src/room.ts:2644`, que monta o uso `throw` no olho no mesmo quadro
  (`game-weapons/src/weapon.ts:182-200` → `throwableUse`, `explosive-use.ts:93`); `explosives.ts:334` cria a garrafa em `use.origin`: nasce na câmera, sem corpo.
- Arremesso pelo G (`weapon-throw.ts`): `host.release` só limpa a vaga; a soltura é um cronômetro da sala (`HANDS_TIMING.drop`, `:111-118`, `:134`, `:143`),
  a direção é a mira (`:103`), com `+1.2` de levantamento (`:17`) e deslocamentos `0.5`/`-0.3` (`:84-86`) sem fonte.

## A. Donos
| Camada | Onde |
|---|---|
| Contrato (§19) | `game-weapons/src/throw-styles.ts` + `data/throw-styles.json`; entrada `throw` em `explosive-weapons.json` e nas linhas arremessáveis de `melee-grips.json` |
| Clipes (§18) | `game-characters-people/src/data/attack-clips.json` e `first-person-clips.json`: `throw_overhand`, `throw_underhand`, `throw_overhead_two_hand`, mesmos eventos nas duas câmeras |
| Tempo e fases | `game-player/src/throw-timeline.ts` (puro) |
| Pose e mão | `game-characters-three` (animador rico, `first-person/arms.ts`), `body.handRelease(prev, now, dt)` |

```ts
export type ThrowStyleId = 'overhand' | 'underhand' | 'overhead_two_hand'
export interface ThrowSpec { readonly style: ThrowStyleId; readonly alt?: ThrowStyleId; readonly grip: string; readonly requires?: readonly ('pin' | 'lit')[] }
export interface ThrowRelease { readonly position: Vec3; readonly velocity: Vec3; readonly quaternion: Quat; readonly at: number }
export interface ThrowTimeline { begin(spec: ThrowSpec, clip: PoseClip, at: number): void; letGo(at: number): void; step(dt: number, hand: () => HandPose): ThrowRelease | null; readonly phase: string | null }
```

## B. Fases (dado no clipe; eventos `phase`×5, `hold`, `pin`, `release`)
Por cima: preparação 0–0,20 s (peso no pé de trás, tronco gira); armar 0,20–0,45 s (ombro abduzido ≈ 90°, rotação externa máxima limitada pelo
`RichRig` até a TA.4.0, cotovelo ≈ 90°, passada; termina em `hold`, onde a carga espera); aceleração 0,45–0,55 s; soltura ≈ 0,55 s (cotovelo ≈ 20–25°,
mão à frente da cabeça); seguimento 0,55–0,90 s (braço cruza o corpo). Por baixo: pêndulo, soltura na altura do peito a ≈ 45°.
Fonte a acrescentar em `docs/referencias-tecnicas.md`: Fleisig, G. S. et al., "Kinetics of baseball pitching with implications about injury
mechanisms", *American Journal of Sports Medicine* 23 (1995). Pino antes da soltura; molotov `lit` na amostra de soltura, senão o clipe não solta.

## C. Soltura no SDK
Velocidade = direção da mão na soltura × `throwSpeedOf(massa, segurado)` (`charge.ts`). A sala só cria o corpo a partir do `ThrowRelease`.
Saem da sala: fila `flights` e contagem, direção pela mira, deslocamentos, `+1.2`; saem também `THROW_LIFT` (`explosive-use.ts:8`), o movimento
`thrown` de `holstered.ts:236` e as chamadas de `windUp` (`viewmodel.ts:681/706`, `box-fx.ts:817/878`), e `wind-up.ts` é apagado.

## D. Amostrador
`throwDriver(def)` em `game-weapons-three/src/testing.ts` (fases preparação, armar, aceleração, soltura, seguimento; mão de apoio livre no seguimento).
`PoseSample.throw?: { held, pinOut, lit, release }`. A mão anda 25–33 cm por quadro na soltura: o amostrador grava o quadro da soltura inteiro
(posição e velocidade por diferença central) e a A18(b) compara com ele; (a) e (c) usam as 24 amostras.

## E. Passos
1. Contrato + `tests/throw-contract.test.ts` (lista pendente). 2. Três clipes nas duas câmeras + teste de eventos iguais e em ordem; `revisor-anatomia`.
3. `createThrowTimeline` puro (segurar, soltar no `t` declarado, aborta sem `lit`, pino antes). 4. Clipe no animador e nos braços, `handRelease`, sai o `windUp`.
5. Religar `weapon-throw.ts`, `room.ts:2644`, `explosives.ts`; sem as constantes (goldens do arco A7 mudam: ok do dono). 6. Driver + `throw-release-catalogue.test.ts`
com ledger e mutação (soltura 6 amostras atrasada). 7. `action-animations.json`: arremesso de pendente para animado.
Prints do §5: 1ª e 3ª × {granada, molotov aceso, faca, machado} × {armar no pico, soltura, seguimento}, parado e mira reta; e por câmera a soltura com mira alta, baixa e andando.

## F. Decisões
Do dono: estilo por família; carga (segurar pausa no armar e a velocidade cresce × profundidade do armar como hoje); tirar as constantes (o arco muda).
Técnicas, decididas: clipes no SDK do corpo (§18 manda sobre o texto da A18); a mão do esqueleto é a verdade e a 1ª pessoa bate com ela ± 2 cm (I6).

## Respostas do dono (2026-12-11)
1. Estilo: granada por cima com a alternativa por baixo; molotov só por cima; faca por cima; ferramenta de duas mãos por cima da cabeça.
2. Carga: segurar pausa no ponto mais armado e a velocidade cresce com o tempo segurado; soltar dispara a aceleração.
3. Constantes: saem o `+1.2` e os deslocamentos; o arco vem do ângulo da soltura; os goldens do arco são regravados com print antes e depois.

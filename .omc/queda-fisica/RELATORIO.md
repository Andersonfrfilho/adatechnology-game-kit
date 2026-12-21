# Queda física com ragdoll ativo — protótipo (branch `poc/queda-fisica`)

Pergunta do dono: uma física única (corpo + gravidade + impacto) com um controle por cima cobre todas as quedas (luta, explosão, tiro,
atropelamento, nocaute)? Referências: Euphoria (GTA IV/RDR), Just Cause 2 (pose driving e levantar pela pose mais próxima), Physical
Animation da Unreal. **Isto é medição, não produto.** Data: 2026-12-21.

## 1. O que o Jolt expõe (binding `jolt-physics` 1.1.1, build `wasm-compat`)

Tudo que o protótipo precisava está no binding; nada precisou de alternativa por impulso PD.

| API | Exposto | Usado |
|---|---|---|
| `SwingTwistConstraint`: `SetSwingMotorState`/`SetTwistMotorState`, `SetTargetOrientationCS`/`BS`, `GetSwingMotorSettings`/`GetTwistMotorSettings` (mola: `mFrequency`, `mDamping`; `mMaxTorqueLimit`) | sim | sim |
| `HingeConstraint`: `SetMotorState`, `SetTargetAngle`, `SetTargetOrientationBS`, `GetMotorSettings` | sim | sim (laço cobre dobradiça; o boneco do protótipo não tem) |
| `Ragdoll::DriveToPoseUsingMotors(SkeletonPose)` e a versão com velocidade (`prev`, `pose`, `dt`) | sim | não (ver abaixo) |
| `Ragdoll::DriveToPoseUsingKinematics(pose, dt)` | sim | não |
| `SkeletonPose` (`GetJoint(i).mRotation`, `CalculateJointMatrices`), `Ragdoll::SetPose`/`GetPose`, `ResetWarmStart`, `Activate` | sim | `Activate` |
| `JoltInterface.sGetTotalMemory`/`sGetFreeMemory` | sim | sim (medir memória) |

Por que o laço próprio em vez de `DriveToPoseUsingMotors`: a chamada do Jolt faz exatamente `SetTargetOrientationBS` por junta, mas só para
swing-twist (dobradiça cai num `JPH_ASSERT`, ignorado no build release) e exige preencher um `SkeletonPose` (um `Quat` por junta via
`set_mRotation`, que não tem setter de componentes: alocar/destruir por passo). O laço `driveRagdoll` em
`packages/game-physics-jolt/src/joints.ts` faz as mesmas chamadas, cobre dobradiça e só reescreve mola/torque quando mudam. Custo de
controle medido: 0,15 ms/quadro para 16 corpos (tabela 3).

## 2. Arquitetura usada

```
hit (empurrão / blast-knock)
  -> createActiveFall (game-characters/src/body/active-fall.ts)          controle: estados, pose-alvo, escolha do clipe, métricas
       -> createActiveDoll (game-characters/src/body/active-doll.ts)     16 cápsulas no esqueleto do boneco, ida e volta PosedSkeleton
            -> world.createRagdoll (já existia) + world.driveRagdoll (novo, opcional no contrato game-physics)
                 -> joints.ts driveRagdoll (Jolt): SetTargetOrientationBS + mola/torque por junta
  -> pose(out PosedSkeleton) -> mannequin.apply (three, só em game-characters-three)
```

- **Contrato** (`game-physics/src/contract.ts`): `RagdollDrive` e `driveRagdoll?(id, drive | null)`, opcional (motor genérico, §2).
- **Corpo**: 16 corpos rígidos, 15 juntas (todas swing-twist; joelho e cotovelo são swing-twist com cone fechado e torção no eixo de
  flexão, 0..135° e 0..145°). Pelve (raiz), lombar, torácica, pescoço+cabeça, braço, antebraço, mão, coxa, perna, pé. Massas de
  `measures.segments` (tronco dividido 26/37/37 %). Juntas criadas na pose de referência (limites em torno da posição anatômica) e o corpo
  levado à pose da animação no momento do golpe (`placeActiveDoll`): **salto na tomada = 0,0°** em todos os casos.
- **Pose driving**: alvo = rotação de cada corpo contra o pai na pose da animação. Força 0..1 escala a frequência da mola (25 Hz em 1) e o
  torque máximo de cada junta (quadril 250, joelho 200, lombar 250, torácica 200, tornozelo 80, ombro 90, cotovelo 60, pescoço 50,
  punho 15 N·m). Força 0 = motores desligados.
- **Juntas que não são corpo** (clavículas, torção do antebraço, cabeça sobre o pescoço, dedos, artelhos) seguem os ângulos da animação
  sobre o pai como a física o pôs (`readActiveDoll`).
- **Estados** (`FallState`): `animated` -> `conscious` (força 0,8 até o tronco chegar ao chão, 0,3 depois) | `unconscious` (0) ->
  `recovering` (escolhe o clipe; motores sobem a 0,9 levando o corpo ao 1º quadro do clipe por 0,9 s) -> `blending` (0,3 s, ragdoll
  congelado -> clipe, nlerp por junta) -> `clip` -> `standing`. Na passagem o ragdoll sai do mundo.
- **Pose de proteção** (`protectivePose`): braços para o lado da queda, cotovelos meio dobrados, queixo encolhido para trás e para o lado
  (para a frente o rosto sobe: pescoço em extensão), lombar arredondada, quadril e joelho dobrando para trás.
- **Levantar pela pose**: clipes de levantar que existem na main: `knockout_get_up_back` (de costas), `get_up` (de bruços),
  `shove_get_up_forward` (de quatro), `shove_get_up_back` (sentado). **Não existe clipe de lado.** Escolha por pose inteira (ângulo médio
  das 16 juntas, guinada ajustada pela pelve); a escolha só pela pelve também é registrada.
- **Relógio**: nenhum. Tudo anda pelo `beforeStep(h)` do passo fixo (`createPhysicsLoop` na página, 120 Hz do `KIT_WORLD`).
- **Página**: `?queda=fisica` em `sala-personagens.html` carrega só o módulo `queda_fisica_area`
  (`game-characters-three/src/test-area/queda-fisica-module.ts`), sobre o mundo Jolt da sala (`host.physics`). O comportamento atual da
  sala não muda sem o parâmetro.

## 3. Custo (o número mais importante)

Node, sem GPU, `KIT_WORLD` (120 Hz, 2 passos por quadro de 60 Hz), solver do ragdoll do kit (20 velocidade / 8 posição). Medido nos
primeiros 1,5 s depois do golpe (queda e pouso: todos os corpos acordados e se mexendo). Máquina: Intel Core Ultra 9 275HX, 24 núcleos,
**carga de 1 min 17–19** (outros agentes) nas duas amostras; rodado via `.pesado.sh`. Pela §15 isto é **indicativo**: serve para a ordem
de grandeza, não para fechar task. JSON: `.omc/queda-fisica/custo-2026-12-21T15-56-37-052Z.json`.

ms por **quadro** (2 passos + controle + leitura da pose), média (p95), amostra 1 / amostra 2:

| Corpos ativos | motores (kit 20/8) | sem motor, mole (kit 20/8) | motores, solver leve (6/2) |
|---|---|---|---|
| 1 | 0,75 (1,05) / 0,58 (0,76) | 0,74 (0,94) / 0,76 (0,96) | 0,33 (0,41) / 0,30 (0,34) |
| 4 | 2,05 (2,77) / 2,13 (2,93) | 3,31 (4,44) / 2,68 (3,47) | 1,51 (1,92) / 0,88 (1,09) |
| 8 | 5,48 (7,88) / 3,54 (4,44) | 5,90 (6,82) / 5,43 (6,81) | 2,15 (2,62) / 2,71 (3,44) |
| 16 | 8,20 (10,96) / 8,23 (11,98) | 12,46 (15,79) / 13,11 (16,30) | 4,06 (4,96) / 3,73 (4,52) |

- ms por **passo** de física (120 Hz): 1 corpo 0,28–0,34; 4: 0,99–1,03; 8: 1,72–2,64; 16: 3,98–3,99 (motores, kit).
- **Por corpo ativo: ~0,5 ms por quadro** com o solver do kit; ~0,23 ms com o leve. O corpo mole custa **mais** que o com motor (mais
  contato com o chão por mais tempo).
- Controle + leitura da pose: 0,14 + 0,09 ms por quadro com 16 corpos. Desprezível perto da física.
- Tomar o corpo (criar o ragdoll e pô-lo na pose): 0,1–0,4 ms por corpo (o primeiro da sessão 3,6 ms, aquecimento do wasm).
- **Memória por corpo**: wasm 28,7 KB (inclinação 500 -> 1000 corpos pela contagem do próprio Jolt); JS 50,6 KB (o controle guarda ~10
  `PosedSkeleton` de rascunho por corpo; dá para dividir entre corpos).
- **Por boneco**: 16 corpos rígidos, 15 juntas (o `ragdollOfRig` dos cadáveres tem 17 e 16).
- Custo único por esqueleto: `getUpStartsOf` (resolver as chaves dos clipes de chão) 1,7–2,7 s no fio principal. Tem que ir para o worker
  (`characters.ground-keys`, `seedGroundKeys` já existe) ou ser pré-calculado.

## 4. Qualidade

Do teste de diagnóstico (`.omc/queda-fisica/diag.test.ts`, log `diag.log`), empurrão de 160 N·s no peito, adulto de 1,75 m:

| Caso | Cabeça no chão (m/s) | Mãos antes da cabeça | Clipe (pose inteira) | Clipe só pela pelve | Erro de pose do clipe (médio) | Passagem: erro médio / pior (°) | Salto máx. por quadro: mistura / clipe (°) | Assentou / de pé (s) |
|---|---|---|---|---|---|---|---|---|
| para trás, consciente | 2,16 | sim | de costas | de costas | 43° | 8 / 15 | 3 / 3 | 1,2 / 5,8 |
| para trás, mole | 5,60 | não | de costas | de costas | 44° | 4 / 9 | 3 / 3 | 2,2 / 7,9 |
| para a frente, consciente | 3,07 | sim | de bruços | de bruços | 51° | **50 / 171** | 11 / 4 | 1,2 / 6,1 |
| para a frente, mole | 5,20 | não | de bruços | **de quatro** | 60° | 7 / 23 | 4 / 5 | 1,8 / 7,7 |
| de lado, consciente | 1,43 | sim | de costas | de costas | 38° | 9 / 21 | 3 / 3 | 2,9 / 7,5 |
| de lado, mole | 3,02 | sim | de bruços | **de quatro** | 73° | **45 / 149** | 10 / 8 | 1,7 / 8,6 |
| explosão (2 kg TNT a 2,5 m, mole) | 3,45 | sim | de bruços | **de quatro** | 55° | 16 / 69 | 7 / 5 | 1,3 / 7,2 |

- **Protege a cabeça: sim, mensurável.** Consciente, a cabeça chega ao chão 40–60 % mais devagar que mole, e as mãos tocam antes nos três
  sentidos. Com motores a 40 Hz a cabeça nem toca (para trás).
- **Seguir a pose no ar** (erro médio entre a rotação de cada corpo e o alvo), força 0,8 e frequência efetiva (força x frequência):
  8 Hz -> 20,4°; 20 Hz (padrão) -> 11,7°; 32 Hz -> 10,1° (e a cabeça nem toca o chão para trás). Numa rodada anterior, com a frequência
  fixa e a força só no torque, 0,5 / 0,8 / 1 davam o mesmo erro: o torque quase nunca satura, **quem manda é a mola**. Por isso a força
  passou a escalar as duas.
- **Salto na tomada** (último quadro animado -> primeiro quadro físico): 0,0°.
- **Saltos por quadro** durante a queda: 22–42° (todas as juntas, membros batendo a ~2000°/s: é físico, não estalo). No `recovering`:
  13–26° (os motores puxam forte para a pose do clipe: dá para ver o corpo "se arrumar" rápido demais).
- **Pelve sozinha erra o clipe em 3 de 7 casos**: deitado de bruços e de quatro têm a pelve quase igual (diferença 1–10°). A pose
  inteira acerta. Just Cause 2 também casa mais que a pelve.
- **Solver leve (6/2)**: qualidade igual nos três casos medidos (cabeça 2,17 / 5,33 / 2,93 m/s, passagem 8/15, 7/10, 7/23).

Prints (§5): `.omc/queda-fisica/shots/` (ver seção 6).

## 5. O que ficou ruim (honesto)

1. **Não há equilíbrio nem passo de recuperação** (o núcleo do Euphoria). O golpe vira ragdoll na hora; um empurrão fraco também derruba.
   A pelve não tem atuador: em pé a física sozinha não segura o corpo. Para "cambalear e não cair" falta um controle de equilíbrio (passo
   para baixo do centro de massa, torque virtual no tronco) por cima disto.
2. **Levantar não é físico.** Os motores só arrumam o corpo deitado na pose do 1º quadro do clipe; quem levanta é a animação (estilo Just
   Cause 2). Levantar só por motores exigiria o mesmo controle de equilíbrio.
3. **Falta clipe de lado** e o de bruços parte de uma pose diferente da que a queda deixa: em 2 casos a passagem tem junta a 150–171° da
   pose do clipe e a mistura de 0,3 s mostra o braço girando (salto de 10–11°/quadro na mistura). Com mais clipes de início (lado, de
   bruços com braços sob o corpo) ou uma busca no meio do clipe (não só no 1º quadro) isso cai.
4. **Seguir a pose tem erro de ~12°** em média mesmo no ar, a 25 Hz. Bom para proteção, não para golpe preciso de luta (um soco ativo
   pediria 40+ Hz e torque maior: mais custo de solver).
5. **Juntas sem corpo** (clavícula, cabeça sobre o pescoço, dedos) são só animação: a cabeça não balança sozinha no impacto.
6. **Explosão sem efeito visual** nos prints e com impulso uniforme (velocidade igual em todas as partes, sem giro); tiro e atropelamento
   não foram testados (mesmo caminho: impulso numa parte; o atropelamento pede o contato com o veículo no mesmo mundo).
7. **Custo medido com a máquina carregada** (carga 17–19) e só CPU; sem medição no hardware do dono.
8. `getUpStartsOf` bloqueia 1,7–2,7 s na primeira vez; 50 KB de JS por corpo.

## 6. Prints

`node examples/characters-test-area/queda-fisica.mjs` (sala com GL por software, ~2 quadros/s; via `.pesado.sh`). 24 prints em
`.omc/queda-fisica/shots/` (`empurrao-*` e `explosao-*`, momentos `1impacto`, `2ar`, `3chao`, `4assentado`, `5levantando`, `6de-pe`, vistas
`3p` e `lado`), `index.json` com os números em cada print e `sheet.png`. O que se vê:

- **Empurrão**: no impacto o tronco já cede para trás com os braços indo à frente/baixo; no ar o corpo fica quase horizontal com as mãos
  indo para o chão atrás; no chão deitado de costas com os braços abertos; levantando pelo clipe de nocaute de costas (sentado, joelhos
  para cima); de pé. No quadro `4assentado-lado` a mão direita parece abaixo da linha do chão: pode ser perspectiva (mão mais perto da
  câmera), não confirmei pela altura.
- **Explosão** (2 kg a 2,5 m): o corpo é derrubado mais do que arremessado (velocidade do `knockOf` ~3 m/s; desliza ~1,9 m). Cai, fica
  mole, levanta pelo clipe escolhido. Não há efeito visual de explosão no print.
- Montagem de todos: `.omc/queda-fisica/sheet-todos.png` (linhas: empurrão 3p, empurrão lado, explosão 3p, explosão lado).
- Primeira rodada saiu com a câmera de um quadro atrasada (GL por software); o script agora espera 3 quadros desenhados depois de mudar a
  câmera. Não há print em 1ª pessoa: o corpo não é o jogador neste protótipo (§5 pede 1ª e 3ª para animação do jogador; aqui fica a 3ª e o
  lado).

## 7. Recomendação

**Dá para usar no jogador e em até 4 corpos perto ao mesmo tempo; 8 só com solver leve e só durante a queda.** Não dá para 115.

Contas: o quadro do dono é ~22,7 ms (44 fps, GPU Intel integrada, a GPU é o gargalo). A física roda no fio principal (Jolt single-thread).
Aqui, ~0,5 ms por corpo ativo por quadro (solver do kit), ~0,25 ms com o leve. Jogador sozinho: +0,6–0,75 ms (3 %). Quatro: +2 ms
(p95 3 ms), 44 -> ~40 fps durante 1–3 s de queda. Oito: +3,5–5,5 ms (p95 até 7,9), 44 -> ~35 fps; com solver leve +2,2–2,7 ms. Dezesseis
com o solver do kit passa de 8 ms: não cabe.

Ressalvas que mudam a conta: (1) medido num Core Ultra 9 275HX com carga 17–19, não no hardware do dono; uma CPU de notebook com gráfico
integrado deve ser mais lenta por passo, então **meça lá antes de decidir** (`QUEDA_FISICA_CUSTO=1`). (2) A queda é transitória: o corpo
fica ativo ~1–3 s e sai do mundo na passagem para o clipe, então a média de corpos ativos numa briga é bem menor que o pico. (3) O corpo
mole custa mais que o com motor; um limite de corpos ativos (o resto em clipe de queda, como hoje) é obrigatório.

O que a física única cobre de verdade, pela prova: **queda, proteção, nocaute e explosão saem do mesmo caminho** (impulso ou velocidade
numa parte + estado do controle), e o levantar pela pose mais próxima funciona quando o corpo assenta de costas (passagem 4–8° de erro
médio). **Não cobre ainda**: cambalear sem cair (falta equilíbrio), levantar físico, cair de lado (falta clipe), e a passagem de bruços/de
lado tem juntas a 150–170° do clipe.

Próximos passos, em ordem: medir no hardware do dono; clipes de início "de lado" e "de bruços com braços sob o corpo" (ou busca em
qualquer quadro do clipe, não só no 1º); limite de corpos ativos com o solver leve longe da câmera; `getUpStartsOf` no worker; só então
o controle de equilíbrio (cambalear), que é o maior trabalho e o que separa isto do Euphoria.

## Arquivos

- `packages/game-physics/src/contract.ts` (`RagdollDrive`, `driveRagdoll?`)
- `packages/game-physics-jolt/src/joints.ts`, `entries.ts`, `world.ts` (`driveRagdoll`)
- `packages/game-characters/src/body/active-doll.ts`, `active-fall.ts` (exportados no `index.ts`)
- `packages/game-physics-jolt/tests/active-fall.test.ts` (empurrão e explosão terminam de pé)
- `packages/game-characters-three/src/test-area/queda-fisica-module.ts`, `examples/characters-test-area/src/entry.js` (`?queda=fisica`)
- `examples/characters-test-area/queda-fisica.mjs` (prints, ligado ao `test.mjs`), `queda-fisica-custo.mjs` (custo; `QUEDA_FISICA_CUSTO=1`)
- `.omc/queda-fisica/diag.test.ts` + `diag.log` (qualidade; roda com alias para o `src` do game-characters)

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

## 8. Rodada 2 (2026-12-21, pedidos do dono depois de testar a página)

Números de Node (`.omc/queda-fisica/diag2.test.ts`, log `diag2.log`) e do banco (`queda-fisica-custo.mjs`, JSON
`custo-2026-12-21T18-44-33-170Z.json`). A máquina estava com **carga 32–33** (outros agentes; §15: só indicativo). Os prints estão em
`.omc/queda-fisica/cenas/` e `.omc/queda-fisica/r2/` (a segunda tem a câmera da frente recuada e a multidão sem ragdolls sobrepostos).

### 8.1 Explosão que arremessa

Cada parte do ragdoll sai com `blastBodySpeed` (`game-contracts/src/blast-impulse.ts:69`) para a **própria distância** até a carga
(as mais perto saem mais rápido, então o corpo gira no ar). Depois tudo é escalado para que o momento das partes seja igual ao do corpo
inteiro que `knockOf` dá no peito (`blast-knock.ts:57-70`, peito a `KNOCK_CHEST` 1,1 m). Com isso a velocidade do centro de massa
fica igual à do kit: medida contra prevista abaixo, erro menor que 0,5 %. A direção é a do kit: horizontal para longe da carga, com
`lift` 0,15 (`blast-impulse.ts:22`, `blast-knock.ts:84-88`). O corpo vai mole no ar. Se estiver consciente, os reflexos voltam quando
o tronco desce abaixo de 0,6 m.

Um adulto de 1,75 m e 70 kg, de frente para a carga, com a carga a 0,3 m do chão. "Altura" é o pico do centro de massa (que começa em
0,96 m). "Pouso" é a distância do centro de massa quando o tronco toca o chão. "Repouso" é a distância da pelve quando o corpo para.

| carga | distância | prevista (kit) m/s | saída medida m/s | altura máx m | pouso m | repouso m | cabeça no contato m/s |
|---|---|---|---|---|---|---|---|
| 0,5 kg | 1 m | 2,40 | 2,39 | 0,97 | 1,43 | 1,86 | 3,7 |
| 0,5 kg | 2,5 m | 1,05 | 1,05 | 0,96 | 1,02 | 1,45 | 4,1 |
| 0,5 kg | 5 m | 0,50 | 0,50 | 0,96 | 0,99 | 1,16 | 0,5 |
| 2 kg | 1 m | 5,75 | 5,73 | 0,99 | 2,95 | 3,82 | 6,2 |
| 2 kg | 2,5 m | 2,87 | 2,87 | 0,97 | 1,41 | 1,90 | 4,9 |
| 2 kg | 5 m | 1,33 | 1,33 | 0,96 | 0,99 | 1,49 | 5,1 |
| 8 kg | 1 m | 11,91 | 11,87 | 1,08 | 6,55 | 13,13 | 11,4 |
| 8 kg | 2,5 m | 7,40 | 7,40 | 1,02 | 3,91 | 5,54 | 7,9 |
| 8 kg | 5 m | 3,63 | 3,63 | 0,98 | 1,82 | 2,50 | 4,4 |

**O corpo quase não sobe**: no máximo 12 cm acima de onde começou. Isso vem do modelo do kit, não do ragdoll. O empurrão é
horizontal (`lift` 0,15), então a 12 m/s a velocidade vertical é de 1,8 m/s. O corpo é **varrido** para longe (13 m com 8 kg a 1 m), o
pé prende no chão e ele tomba. Não é arremessado para cima. Para "voar" de verdade, o `lift` teria que crescer perto da carga (a onda
refletida no chão empurra para cima). Essa decisão é do modelo do kit (`blast-knock`) e não do ragdoll. Não mudei.

### 8.2 Lag com 16 corpos

Onde vai o tempo com 16 ragdolls (todos em física, solver do kit 20/8), por quadro de 2 passos:

- **física**: 15–23 ms no banco (com carga 33; com carga 18 eram 8–13 ms);
- **`driveRagdoll`** e controle: 0,1–0,2 ms;
- **ler a pose**: 0,1–0,2 ms;
- **montar as poses de levantar**: 3,3 s **num quadro só**, na primeira queda de cada esqueleto.

E o que o banco não mede: cada boneco tem **115 malhas e 54 mil triângulos**. Com 16 corpos são 1.840 draw calls e 870 mil triângulos
por quadro, fora as sombras. Na GPU integrada da Intel do dono, isso **provavelmente pesa mais que a física**. Não está resolvido.

O que entrou, do mais barato ao mais caro:

- (a) Os motores só são reescritos quando o alvo ou a força mudam (a força em passos de 1/50). O ragdoll mole parado sai do laço: os
  motores ficam desligados, os corpos dormem e só o relógio anda.
- (b) Acima de 4 ragdolls, o solver usa o passe leve (6/2), automático e com chave na bancada. A qualidade fica igual (seção 4).
- (c) Só os **N mais perto da câmera** viram ragdoll (N padrão 8; a bancada oferece 1, 4, 8, 16 e 24). Os outros caem pelos clipes
  de chão (`fallOf` + `createClipFall`, puro, em `game-characters`), e a explosão os arrasta como o kit arrasta um corpo derrubado
  (`stepKnock`). O mostrador mostra quantos corpos estão em física e quantos em clipe, o N e se o solver leve está ligado.
- (d) As chaves dos clipes de levantar e de queda são resolvidas **fora do quadro**: `groundKeysKind` pelo coordenador `host.workers`
  (§14), via `createOffFrame`, como o `mannequin-play` já faz. Montar as poses de levantar com as chaves já semeadas leva **1,3 ms**,
  contra **3.294 ms** resolvendo no quadro. A página só fica `ready` quando as chaves chegam.

ms por quadro, média (p95), duas amostras na **mesma** rodada (carga 32–33). "Antes" é tudo em física com o solver do kit. "Depois" é
a política da página (N=8 mais perto, solver leve acima de 4, o resto por clipe):

| corpos | antes, com motor | depois, com motor | antes, mole | depois, mole |
|---|---|---|---|---|
| 1 | 1,80 (3,71) / 1,48 (2,60) | 1,29 (2,75) / 1,23 (2,02) | 1,60 / 1,69 | 1,42 / 1,69 |
| 4 | 4,16 (5,41) / 5,15 (7,93) | 4,29 (5,87) / 4,83 (8,50) | 5,97 / 6,73 | 6,06 / 5,69 |
| 8 | 7,96 (9,80) / 7,98 (9,88) | 5,02 (7,40) / 3,79 (4,32) | 11,46 / 12,04 | 4,58 / 4,53 |
| 16 | 16,22 (20,89) / 15,66 (19,52) | 3,87 (5,33) / 3,43 (4,35) | 23,33 / 21,55 | 4,57 / 4,40 |

Com 16 corpos, a física cai **cerca de 4 vezes** (a de 16 fica abaixo da de 8 de antes). Com 4 corpos nada muda: são 4 ragdolls com o
solver do kit. Na página, o ms da física no pico da multidão (os 2 s depois da explosão, 8 ragdolls e 8 clipes) foi de **6,4 ms de
média e 8,9 ms de p95**, com GL por software e carga alta.

### 8.3 Reações (poses-alvo pelos motores; `active-reactions.ts`)

Todas são uma lista de poses-alvo. Cada pose fica até uma parte tocar o chão (mão, joelho, quadril, tronco) ou até o tempo acabar.
Nada vem de clipe. Os números são de Node, com o adulto de 1,75 m. "1º toque" é a primeira parte que toca o chão, fora os pés.
"Desloc." é a pelve no plano do chão, no repouso.

| reação | 1º toque | cabeça no contato m/s | desloc. m | observação |
|---|---|---|---|---|
| rasteira por trás, consciente | **pelve** | 2,73 | 0,79 | joelhos cedem, uma mão vai para trás, o queixo encolhe |
| rasteira por trás, mole | punho | 0,71 | 0,26 | |
| rasteira da esquerda, consciente | punho esq. | 1,15 | 0,93 | cai de lado sobre a mão |
| rasteira da direita, consciente | punho dir. | 1,12 | 0,93 | |
| rasteira da esq./dir., mole | joelho | 3,40 / 3,55 | 0,82 / 0,86 | |
| frente, duas mãos (cotovelos cedem) | punho | 3,0 | 1,63 | |
| frente, uma mão | punho dir. | 2,46 | 1,58 | o outro ombro chega depois |
| frente, joelhos primeiro (empurrão de 70 N·s) | **joelho** | cabeça não toca | 0,80 | a regra só escolhe abaixo de 1,2 m/s; com 160 N·s a mão chega antes e a cabeça bate a 5,9 m/s |
| frente, mão e antebraço rolando | joelho | 1,25 | 1,20 | |
| desmaio (trás / esq. / dir.) | joelho | 0,37 / 0,45 / não toca | **0,41 / 0,31 / 0,32** | cai no lugar, sem passo |
| golpe no estômago (1 mão, dir.) | punho | 1,44 | 0,54 | |
| golpe no estômago (2 mãos, dir., apoia a mão) | lombar | 1,58 | 0,49 | |
| tenta levantar e morre | joelho (no desmaio) | 0,37 | 0,41 | maior salto por quadro no desabar: **11°** |

A regra da queda de frente (`BRACE_RULE`, configurável) funciona assim: se o empurrão tem mais de 40 % de componente lateral, o corpo
rola; abaixo de 1,2 m/s, vai de joelhos; caso contrário, sorteia pela semente (35 % uma mão, do lado da queda ou do lado dominante) e
nos outros casos usa as duas mãos. A bancada força cada variação.

**O que ficou ruim:**

- O **desmaio sempre termina de costas**. O pedido era tombar para um lado ou para trás. A tentativa de dobrar mais o joelho de um lado
  piorou a velocidade da cabeça (2,9 m/s), e voltei atrás.
- O **golpe no estômago** faz o tronco dobrar sobre a barriga, leva as mãos ao estômago e cede os joelhos, mas o corpo **senta para
  trás** e termina deitado de costas e encolhido, não de lado. O primeiro toque é a lombar. Tentei manter as coxas em pé para ir de
  joelhos ao chão, mas a cabeça passou a bater a 4,4 m/s, e voltei atrás.
- **Tentar levantar e morrer** usa o clipe de levantar até o meio-joelho, que é o pé de pelve em 30 % da altura. Ali o ragdoll assume,
  com os motores na pose do clipe, e a força cai até zero em 1,2 s. No primeiro passo, o solver traz a pose do clipe para dentro dos
  limites das juntas do ragdoll: sem cuidado, a pelve gira 32° de uma vez. Por isso o desenho passa do clipe para o ragdoll em 0,25 s.
  O maior salto ficou em 11° por quadro. A "mão na coxa" é a que o clipe tem: não fiz pose própria, porque o levantar de uma perna está
  na `feat/boneco-quedas-naturais`, que não toquei. Ligação com a vida: `createActiveFall({ alive })`. Quando o corpo não está vivo,
  fica no chão. O `riseAndDie()` faz a tentativa. O `alive` pode vir de `FightVitals` ou do `body.alive` do modelo de dano.
- As acelerações dos membros puxados pelos motores chegam a 20–45° por quadro nas reações. É movimento rápido de verdade, não estalo,
  mas aparece.

### 8.4 Explosão na multidão

São 24 pessoas de quatro perfis (1,58 m mulher, 1,68 m mulher, 1,76 m homem, 1,90 m homem). Cerca de 30 % correm. Andam e correm com
os ciclos `walk` e `run` do boneco (`DEMO_SEQUENCES`), a 1,4 m/s e 3,4 m/s, numa praça de 14 m.

Quando a carga explode no centro:

- os **N com mais energia** (`knockOf`) viram ragdoll a partir da pose e da velocidade de cada osso (`placeActiveDollMoving`: a
  velocidade de cada parte vem das duas últimas poses);
- os outros derrubados caem por clipe e são arrastados por `stepKnock`;
- quem só é empurrado foge correndo;
- quem fica fora do raio continua andando.

O modelo de dano (`person.hit` explosivo, que passa por `segmentBlast`) decide quem morre e fica no chão. Quem está nocauteado
(`wounded`, ou atordoado por mais de 2,5 s) também fica no chão. Os outros levantam.

Não há cambaleio para quem é empurrado mas não cai: ele foge correndo. O `game-crowd` não foi usado. As pessoas são bonecos ricos
andando pelos clipes do kit, não o fluxo de pedestres; 24 bonecos de 115 malhas cada já pesam no desenho.

Distância à carga contra a distância percorrida, com 8 kg (prints e `index.json` em `.omc/queda-fisica/r3/cenas`):

| distância à carga m | velocidade do kit m/s | percorrido m | como caiu |
|---|---|---|---|
| 2,2 | 8,9 | 8,1 | ragdoll, morto |
| 2,6 / 2,9 / 3,3 / 3,4 / 3,5 / 3,6 / 4,2 | 6,1 / 6,4 / 5,7 / 6,9 / 6,8 / 5,7 / 5,5 | 3,7 / 5,7 / 2,6 / 5,9 / 6,4 / 4,1 / 4,1 | ragdoll, nocauteado |
| 4,2 / 5,4 / 6,0 / 6,6 / 6,8 / 7,2 / 8,1 | 4,4 / 3,6 / 2,5 / 3,3 / 2,8 / 3,0 / 2,6 | 1,9 / 1,3 / 0,5 / 0,8 / 0,6 / 0,6 / 0,5 | clipe (`stepKnock` arrasta) |
| 6,3 a 8,9 (8 pessoas) | 1,6 a 2,4 | (correm para longe) | não cai, foge |

Nenhum ragdoll saiu com salto de pose da caminhada (`takeoverDeg` 0,0 nos 8). No pico, a física ficou em **5,9 ms de média e 10,5 ms
de p95**, com 8 ragdolls e 7 clipes, GL por software e carga 22.

Dois problemas da primeira rodada estão corrigidos. A velocidade de cada parte saía das duas últimas poses divididas por 1/60 s,
enquanto o quadro real era de 50 ms com GL por software: andar virava correr a 10 m/s, e um corpo voou 36 m. Agora a divisão usa o
tempo do quadro de verdade, e cada parte fica limitada a 10 m/s. O outro: dois pedestres que se cruzam podiam virar ragdolls um dentro
do outro. Agora, um pedestre a menos de 0,6 m de outro ragdoll cai por clipe.

### 8.5 Recomendação (atualizada)

A física não é mais o gargalo com 16 corpos: com N=8 e o solver leve, ficou em 3–5 ms por quadro. O próximo lag a atacar é o
**desenho**: 115 malhas por boneco. A proposta é um nível de detalhe para corpos longe da câmera, com malha mesclada por segmento ou o
corpo instanciado de `game-characters-three`.

Isso precisa ser medido na máquina do dono, com o mostrador (ms da física e do quadro) e com o `webgl.info.render.calls`, antes de
mexer.

## 9. Rodada 3 (2026-12-21, feedback do dono na página publicada)

Prints: `r4/cenas/` (botões da multidão, quedas de lado e para trás, rasteiras, frente) e `r4b/cenas/` (desmaio, tenta levantar e morre, empurrão para trás mole, estômago), cada um com `index.json`. Números de Node: `diag3.test.ts` → `diag3.log`.

### 9.1 Causas

1. **Botões da multidão sem efeito.** Os botões disparam a ação (cliques reais no Playwright funcionaram). O problema é que a explosão não fazia nada em dois casos. Primeiro, se vinha antes de os clipes das quatro silhuetas da multidão estarem resolvidos no worker: não havia ragdoll nem clipe, e nada acontecia. Segundo, numa segunda explosão: quem já tinha caído era pulado, e quem estava de pé tinha fugido. Agora uma explosão pedida antes fica pendente e dispara assim que os clipes ficam prontos. Na segunda, os ragdolls que já estão no chão são arremessados de novo de onde estão.
2. **A multidão voltava para a fila numa queda.** `act()` chamava `setBodies(wanted)` (a grade) em qualquer tecla de queda. Agora a queda age em cada corpo onde ele está: o ragdoll parte da pose e da velocidade atuais (`ActiveFallParams.from`), e quem já está deitado por clipe fica como está. Só Backspace reinicia.
3. **Braços para cima logo depois de cair.** Eram três causas:
   - O clipe do kit `knockout_get_up_back` começa com os braços levantados (punhos a 0,45 m do chão com o peito a 0,12 m). Os motores puxavam o corpo de costas para essa pose logo depois da queda. O clipe saiu das opções de levantar; de costas, o corpo agora senta (`shove_get_up_back`).
   - Num corpo mole os braços giravam por cima da cabeça como pêndulo enquanto o tronco caía: os dois punhos chegavam a 0,7 m acima do peito no contato. Agora os braços recebem uma parte do empurrão, na proporção da massa, e ficam presos enquanto a pelve desce (`fallingArms`). As pernas continuam soltas.
   - A pose de proteção continuava ativa depois de o corpo estar no chão.
4. **Braço no ar no repouso.** Havia duas causas. Com o corpo mole (motor 0), o atrito das juntas segurava um braço equilibrado em pé enquanto o boneco "dormia" (punhos a 0,4–0,8 m no repouso). Além disso, a pose de proteção continuava ativa a 0,3 de força depois do pouso. Agora:
   - o corpo mole mantém um tônus de 0,05 em direção a `RELAXED_ANGLES` (braços ao longo do corpo);
   - o corpo consciente solta a guarda 0,25 s depois do pouso.
5. **Bug encontrado no caminho:** o ragdoll em repouso dorme e o motor sozinho não o acorda. As reações novas que começavam no chão não se mexiam. Agora cada fase dá um impulso desprezível nas partes para acordá-las.
6. **Sementes:** sementes seguidas davam o mesmo primeiro sorteio (0,63, 0,73, 0,72...), então a fileira inteira escolhia o mesmo jeito de cair. Agora a semente é espalhada pelo multiplicador de Knuth.

### 9.2 Números (Node, adulto de 1,75 m; `diag3.log`)

Altura do punho no repouso, em m (pedido: espessura do corpo ou menos):

| queda | antes | depois |
|---|---|---|
| empurrão para trás, mole | 0,40 / 0,40 | 0,23 / 0,23 |
| empurrão de lado, mole | 0,30 (braço de cima) | 0,09 |
| empurrão de lado, consciente | 0,37 / 0,28 | 0,04 / 0,17 |
| desmaio | 0,76 / 0,51 | 0,03 / 0,04 |
| tenta levantar e morre | 0,80 | 0,03 |
| rasteiras e quedas de frente | até 0,41 | ≤ 0,15 |

Mãos acima do peito no contato com o chão (quedas moles): eram 0,7–0,87 m e agora ficam em 0,26–0,30 m.

### 9.3 Desmaio (`faintScript`, `faintWayOf`)

- Os braços e a cabeça ficam sem motor (`loose`) desde o início.
- Os joelhos cedem primeiro: a primeira parte a tocar o chão é sempre um joelho. O tronco dobra no quadril sobre os joelhos e tomba, com um pequeno empurrão de equilíbrio para o lado sorteado.
- Sorteio pela semente: 55 % frente-lado, 35 % lado, 10 % de costas.
- Cabeça sem proteção: bate a 2,3–3,6 m/s.
- Pelve no contato do joelho: cerca de 0,14 m do ponto de partida. No repouso: 0,75–1,0 m (deitado de frente, a pelve fica a um comprimento de coxa à frente dos joelhos) e 0,4 m de costas.

### 9.4 Tenta levantar e morre (`riseAndDieScript`)

A sequência inteira é em física, sem clipe e sem troca de pose:

1. Cai de frente (desmaio de frente).
2. As mãos vêm para baixo dos ombros e os braços empurram. O peito sobe 0,42 m e, pela semente, um joelho vem para baixo do quadril.
3. Os braços tremem, cedem, e o corpo desaba sem proteção.
4. Pela semente, há uma segunda tentativa mais fraca.
5. Fica morto.

Detalhes:
- Deitado de costas, o corpo primeiro rola para um lado.
- Com o torque nominal do boneco (0,8) o peito não sobe: sobe 2 cm. O empurrão usa `riseEffort` 1,5.
- Maior salto por quadro (página a ~20 fps): 62° em `reacting` e 0° em `dead`. É o movimento rápido do braço a 20 fps, não um salto de pose; o teste do Jolt garante menos de 45° a 120 Hz.

### 9.5 O que ainda não ficou bom

- **Empurrão para trás, mole:** termina com as mãos ao lado da cabeça (punhos a 0,17–0,23 m), em pose de "rendição". Não ficam mais apontadas para o céu, mas também não estão ao longo do corpo.
- **Desmaio de costas (10 %):** cai sentado sobre os calcanhares e tomba para trás com as pernas dobradas por baixo.
- **Golpe no estômago:** sem mudança; continua terminando de costas, encolhido, com uma mão na barriga (punho a 0,29–0,34 m).
- **Cabeça nos tombos moles para trás:** bate a 6,6 m/s. Com os braços presos durante a queda, eles não amortecem mais nada. Isso é coerente com um nocaute, mas é forte.
- **Quedas de frente:** a mudança no empurrão (os braços agora recebem parte dele) mudou os números. A queda com as duas mãos não chega a bater a cabeça; a pelve vai de 1,1 a 1,3 m.
- **Prancha de prints (`sheet.png`):** com mais de 100 prints o navegador fechava. Agora ela mostra só os 48 primeiros; os demais ficam na pasta.

## 10. Rodada 4 (2026-12-21): bonecos atravessando os móveis da sala

**Causa.** Os ragdolls já estavam no mesmo mundo do Jolt da sala, e a camada `character` colide com `static` e `prop`. Quem atravessava eram os bonecos fora da física:
- a 4ª coluna da grade (`placeOf`, x = -3,6) nascia dentro da estante da sala (x = -3,5);
- os pedestres (`walk`) andavam sem olhar nada;
- a queda por clipe (`createClipFall` + `stepKnock`) deslizava pelo chão sem checar nada;
- o boneco que vira ragdoll nascia onde o boneco de pé estava, ou seja, dentro do móvel.

**Correção, só com o SDK.** A física da sala responde com `overlapShape`/`overlapSphere`, camadas `static` e `prop`. Não foi criado mundo paralelo.
- `settle`: o boneco posto num lugar (grade, multidão, `place`) vai para o ponto livre mais perto, procurado em anéis de 30 cm até 4 m, longe dos outros bonecos. Isso acontece ao nascer e antes de cair.
- `walk`: a cada 0,12 s o pedestre olha à frente com uma cápsula de 40 cm. Se o caminho está bloqueado, tenta virar ±45°, ±90°, ±135° e 180°; se tudo estiver bloqueado, para.
- `createClipFall({ blocked })`, em game-characters: o arremesso por clipe que levaria o corpo para dentro de um móvel para onde estava e não desliza mais.
- API: `inFurniture`, `furnitureAt` e `place`.

**Medição** (`game-physics-jolt/tests/active-fall-furniture.test.ts`; cada parte é a cápsula do Jolt onde o motor a tem, como 9 esferas):

| caso | penetração máx. | móvel |
|---|---|---|
| empurrão → estante fixa | 1,0 cm (o `penetration` do motor: 1,0 cm) | — |
| empurrão → estante solta 60 kg | 2,6 cm | tomba (90°) |
| empurrão → armário baixo 150 kg / 12 kg | 1,4 / 1,3 cm | anda 0,2 cm / 3,9 cm |
| explosão → estante solta 60 kg | 1,9 cm | tomba |

Limites do teste: 4 cm pela cápsula e 2 cm pelo motor. Atravessar a estante daria dezenas de cm.

**Página** (`r5b/cenas`, seção `estante`):
- 16 na grade: 0 dentro dos móveis;
- multidão andando 5 s, amostrada a cada 0,25 s: 0 dentro dos móveis (antes do olhar mais largo, 1 pedestre raspava a quina da mesa);
- prints `estante-empurrao-*` e `estante-explosao-*`, de lado e de cima: o corpo bate na lateral da estante e cai ao lado dela, sem entrar.

**Fica:**
- o levantar volta aos clipes, que não olham os móveis: um corpo caído colado a um móvel pode encostar ao levantar;
- `tests/duel-handedness.test.ts` (game-characters) falha em 19 > 18 também sem esta mudança: é anterior a ela.

## 11. Rodada 4b (2026-12-21): explosão invisível e lag nas explosões

**Explosão invisível: causa.** A PoC nunca chamava efeito nenhum. `blastAll` e `crowdBlast` só davam o empurrão (`knockOf`, `fall.blast`). Agora o módulo chama `showBlast`, que usa o `host.effects.play` do SDK: o mesmo game-vfx da sala, efeito `c4`, com a escala da carga da bancada pela raiz cúbica (Hopkinson), relativa aos 0,76 kg de TNT do C4 de game-weapons.
- Enter e o botão do painel: uma explosão no ponto médio dos pontos de explosão de cada corpo.
- `=`: uma explosão no centro da praça.
- API: `blastShown`.

Prints em `r6-gpu/`, terceira pessoa:
- `explosao-1clarao`: clarão e bola de fogo;
- `explosao-2depois-0.3s`: fumaça;
- `explosao-lado-*`: corpo, ou 16 corpos, junto da explosão.

**Lag: medição.** Script `lag.mjs` (força no git) com o GPU da máquina, `ANGLE (Intel, Mesa Intel(R) Graphics (ARL))`, a mesma integrada do dono, em 1920×1080. Os tempos são medidos dentro da página, envolvendo os próprios métodos: `effects.play`/`update`, `webgl.render`, o quadro de cada módulo e as partes do quadro da PoC. Os quadros vêm do rAF, que é limitado a 16,7 ms pelo vsync.

| ação | antes: quadro parado | antes: média / p95 / máx depois | quadros > 33 ms | agora: média / p95 / máx | > 33 ms |
|---|---|---|---|---|---|
| Enter, 1 corpo | 16,7 | 16,7 / 16,8 / 16,8 | 0 | 16,7 / 16,8 / 16,8 | 0 |
| Enter, 16 corpos (8 em física) | 31,7 | 42,2 / 50,1 / 66,7 | 34 | 16,7 / 16,7 / 16,8 | 0 |
| botão "Explosão perto dos corpos" (16) | 29,4 | 37,6 / 50,0 / 50,1 | 35 | 16,7 / 16,8 / 16,8 | 0 |
| `=` na multidão (24) | 54,6 | 61,4 / 66,7 / 83,3 | 34 | 16,7 / 16,7 / 16,8 | 0 |

**As 3 maiores causas** (ms de CPU por quadro, antes):
1. **`mannequin.apply` do manequim rico** (game-characters-three): pele do tronco, pescoço e anatomia na thread principal, cerca de 1 ms por corpo por quadro.
   - Dá 14,7 ms parado e 19,5 ms (pico de 23,6) depois da explosão com 16 corpos; 30 ms (pico de 33) com a multidão.
   - Era o lag já com o boneco parado. A explosão só somava a física e a pose dos corpos.
2. **Render do three.js**: 10 a 15,6 ms por quadro com os manequins ricos (muitas malhas por corpo, mais as sombras).
3. **Física dos ragdolls depois da explosão**: média de 1,3 a 2,4 ms por quadro (antes 0,2). Criar os 8 ragdolls (o handoff) custa 5,7 ms num quadro só.

O que pesa pouco:
- VFX: o spawn custa 1,0 a 1,7 ms num quadro e o update 0,3 a 0,5 ms por quadro.
- Shaders: 0 programas novos na explosão, porque a sala já aquece os shaders.
- Estilhaços e destruição: 0, nenhum item perto.

**Correção, só com o SDK.** Os corpos são desenhados pelo `createMannequinCrowd` de game-characters-three (`mannequin-gpu`, o mesmo da rua de pedestres): uma chamada de desenho por tipo de corpo e os ossos numa textura. O bake de cada tipo roda fora do quadro (`OffFrame.solve`).
- Até o bake terminar, ou sem WebGL2, o manequim rico continua desenhando.
- Depois da troca: `apply` com 16 corpos em média de 0,06 ms, render de 3 a 3,5 ms, e o quadro do módulo em até 0,8 ms.
- Não escalonei a criação dos ragdolls em 2 ou 3 quadros: os 5,7 ms já cabem no quadro.

**Fica:**
- Na grade, cada corpo leva a sua explosão à mesma distância (o teste de bancada), mas só uma é desenhada, no ponto médio. Os corpos longe dela voam como se a explosão estivesse ao lado deles.
- A fumaça do C4 escalado para 2 kg é grande e dura 7 s: cobre a cena por uns segundos.
- O manequim do GPU não pisca nem respira como o rico.

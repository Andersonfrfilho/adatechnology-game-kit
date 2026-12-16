# Fase 0 medida: guardas do corpo de hoje (spec 027, 2026-12-11)

Branch `feat/spec027-fase0` (worktree `spec027-fase0`), 5 commits, só testes e dados; nada de comportamento em `src/` mudou (só o leitor da tabela, `game-characters/src/body/anthropometry.ts`). Cada guarda imprime a tabela com `BODY_GUARD_TABLE=1`. Teto = contado de hoje; controle negativo (teto menos um) falhou nas cinco.

Régua: só número com fonte aberta na T0.1 (`anthropometry.json`, chave de fonte em cada linha). Onde a T0.1 marca [F?]/[est.] o JSON não tem o número; a lista está em `noRuler`. Comprimento de junta usa de Leva M (centro de junta, S3); altura de ombro/quadril, largura de ombro e altura da cabeça usam pontos de superfície (S1, S4), então comparam definições diferentes do rig (dito na coluna de nota).

## 1. body-proportions, modelo puro (game-characters): 448 de 768 pares (corpo x segmento)
```
segment | fraction at h1.80/b1 | cited span (+-5%) | pairs failing / total
upperArm (joint-centre) | 0.1722 | 0.1539-0.1701 | 96/96
forearm (joint-centre) | 0.1667 | 0.1468-0.1622 | 96/96
thigh (joint-centre) | 0.2333 | 0.2304-0.2546 | 0/96
shank (joint-centre) | 0.2111 | 0.2368-0.2618 | 96/96
shoulderHeight (surface) | 0.8194 | 0.7771-0.8614 | 0/96 | joint centre against the acromion
hipHeight (surface) | 0.5000 | 0.4874-0.5565 | 0/96 | joint centre against the trochanter
shoulderBreadth (surface) | 0.3389 | 0.2460-0.3051 | 64/96 | joint centres against the bideltoid width
headHeight (surface) | 0.1111 | 0.1235-0.1365 | 96/96 | the hit sphere diameter against vertex to chin
TOTAL failing 448/768
```
Corpos: alturas dos tipos, bordas da faixa e varredura, 6 builds. O puro é o guia escalado, então a proporção não muda com a altura: o que falha falha em todos (braço +6%, antebraço +8%, canela -15% em junta; cabeça de acerto 0,111 H contra 0,13; largura de ombro 0,339 H contra 0,259-0,291 para build >= 0,88). Sexo não existe no puro.

## 2. body-proportions, desenhado (game-characters-three, pipeline B: altura e bulk do próprio construtor): 247 de 336
```
segment | cited span (+-5%) | pairs failing / total | worst (body, fraction, off by)
upperArm | 0.1539-0.1701 | 1/42 | zombie/screamer 0.1478 -4.0%
forearm | 0.1468-0.1622 | 1/42 | zombie/screamer 0.1430 -2.6%
thigh | 0.2304-0.2546 | 42/42 | zombie/screamer 0.2002 -13.1%
shank | 0.2368-0.2618 | 42/42 | zombie/screamer 0.1811 -23.5%
shoulderHeight | 0.7771-0.8614 | 42/42 | zombie/screamer 0.7031 -9.5%
hipHeight | 0.4874-0.5565 | 42/42 | zombie/screamer 0.4290 -12.0%
shoulderBreadth | 0.2460-0.3051 | 35/42 | zombie/bloater 0.4303 41.0%
headHeight | 0.1235-0.1365 | 42/42 | zombie/brute 0.2912 113.3%
TOTAL failing 247/336; worst three: zombie/brute/headHeight 113.3%; zombie/drowned/headHeight 105.8%; zombie/devourer/headHeight 60.9%
```
42 corpos: 12 profissões, 4 idades x 2 sexos x extremos de altura e build, 14 tipos de morto-vivo, jogador. Braço e antebraço passam em junta (o 0,186 da auditoria é de superfície); coxa, canela, altura de ombro e de quadril, e cabeça falham em todos: o desenhado é cabeça grande, perna curta. Largura de ombro falha em 35 de 42.

## 3. body-hit-matches-drawn (game-characters-three, pipeline A como a sala de teste): 712 de 712 pares (corpo x segmento)
```
segment | rows | fail joint (>2 cm) | fail inside (<60%) | fail air (>30%) | failing | mean joint cm | mean inside | mean outside box
pelvis | 42 | 42 | 42 | 42 | 42 | 8.8 | 40% | 74%
torso | 42 | 0 | 42 | 40 | 42 | NaN | 37% | 52%
neck | 42 | 0 | 42 | 42 | 42 | NaN | 47% | 84%
head | 42 | 42 | 42 | 2 | 42 | 15.2 | 6% | 18%
jaw | 42 | 0 | 42 | 40 | 42 | NaN | 11% | 72%
upperArm | 84 | 84 | 35 | 84 | 84 | 15.3 | 61% | 64%
forearm | 84 | 84 | 57 | 84 | 84 | 12.6 | 48% | 70%
hand | 84 | 84 | 84 | 84 | 84 | 10.1 | 8% | 89%
thigh | 84 | 84 | 16 | 84 | 84 | 8.8 | 70% | 55%
shin | 84 | 84 | 2 | 84 | 84 | 5.0 | 92% | 67%
foot | 82 | 38 | 82 | 0 | 82 | 2.0 | 8% | 9%
TOTAL failing 712/712; worst three: person/nurse/handL joint 11.1 cm, inside 0%, air 100%; person/nurse/handR joint 11.1 cm, inside 0%, air 100%; person/M-child-min/handL joint 5.5 cm, inside 0%, air 90%; farthest joints: zombie/brute/upperArmL 68.5 cm; zombie/brute/upperArmR 68.5 cm; zombie/brute/forearmL 57.2 cm
      Tests  1 passed (1)
```
Bate com a medição 1 (ombro 13,8 cm, cabeça 15 cm, cápsula cobre 6% dos vértices da cabeça e 8% da mão). Os 68 cm do Brutamonte são a escala em dobro da sala de teste (desenho já na altura do tipo, raiz escalada de novo); ver a medição 1. Junta de pelve usa o centro da bola da pelve (0,92). Pescoço, tronco, mandíbula e pelve não têm junta de mesmo significado nos dois lados: só cobertura e ar.

## 4. body-joint-limits (game-characters-three): 33 de 770 pares (fonte x canal), 70 fontes, 60 Hz
```
channel | pairs | failing | largest excess deg (source at time, peak vs limit)
shoulder.x | 70 | 0 | -
shoulder.z | 70 | 0 | -
elbow.x | 70 | 0 | -
hip.x | 70 | 17 | 63.1 (gait/Rastejante @0.00s, 83.1 vs 20.0)
knee.x | 70 | 1 | 14.4 (avatar/squat @1.00s, 154.7 vs 140.3)
trunk.x | 70 | 1 | 7.4 (posture/Rastejante @2.00s, 97.4 vs 90.0)
trunk.y | 70 | 6 | 24.4 (clip/hook @0.25s, 54.4 vs 30.0)
trunk.z | 70 | 0 | -
head.x | 70 | 8 | 42.7 (posture/Rastejante @2.00s, -87.7 vs 45.0)
head.y | 70 | 0 | -
head.z | 70 | 0 | -
TOTAL failing 33/770 over 70 sources; worst three: gait/Rastejante/hip.x 83 deg vs 20 (+63); posture/Rastejante/hip.x 83 deg vs 20 (+63); body/legs-cut/hip.x 83 deg vs 20 (+63)
channels the rig has but no cited range for: none
no ruler yet / no joint: pelvis (fixed, does not turn apart from the trunk); scapula and clavicle (no node); shoulder internal/external rotation (no node; no cited range under one convention); forearm pronation/supination (no node); wrist (only the person builder turns its hand group; not sampled); fingers (a curl on one axis, not sampled); hip abduction/adduction and rotation (the hip turns on x only); ankle and foot (rigid with the shin); knee rotation (no node; no cited range); neck apart from the head (one pivot)
      Tests  1 passed (1)
```
Fontes: 16 clipes (2 presets + 14 de golpe, por setPose), marcha e postura de cada um dos 14 mortos-vivos, corpo sem pernas, caminhada da pessoa (4), avatar em 22 estados. Sinais do rig e régua por canal estão no cabeçalho do teste. Régua = maior valor citado do movimento; folga de 0,5 grau. Rastejante e corpo sem pernas: quadril 83 graus para trás (stump a 1,45 rad, best-builder.ts) contra extensão 20. Cabeça do Rastejante -88 graus contra extensão 45. Giro do tronco no gancho 54 contra 30. Agachamento do avatar: joelho 155 contra 140. Nenhum clipe dobra joelho para trás nem passa o cotovelo da régua.

## 5. body-sides (game-characters-three): 16 contradições de 44 nomes lidos
Convenção: esquerda em +x (corpo puro, `BodySpec`). Puro, segmentos da pessoa e tomadas/ombros/grupos de mão do avatar obedecem. Contradizem todos os nomes de `setPose` (armR/armL, elbR/elbL, legL/legR, kneeL/kneeR) do corpo de morto-vivo e do avatar: `armR` move o braço em +x e `legL` a perna em -x. O avatar tem as duas convenções ao mesmo tempo (tomada `hand('R')` em -x, `armR` em +x).
```
zombie:setPose armR (arm) | named R | x 0.277 | CONTRADICTS at src/rich/best-builder.ts:291 + src/rich/animator.ts:172
zombie:setPose armL (arm) | named L | x -0.277 | CONTRADICTS at src/rich/best-builder.ts:291 + src/rich/animator.ts:172
zombie:setPose elbR (elbow) | named R | x 0.297 | CONTRADICTS at src/rich/best-builder.ts:291
zombie:setPose elbL (elbow) | named L | x -0.297 | CONTRADICTS at src/rich/best-builder.ts:291
zombie:setPose legL (leg) | named L | x -0.095 | CONTRADICTS at src/rich/best-builder.ts:187 + src/rich/animator.ts:158
zombie:setPose legR (leg) | named R | x 0.095 | CONTRADICTS at src/rich/best-builder.ts:187 + src/rich/animator.ts:158
zombie:setPose kneeL (knee) | named L | x -0.095 | CONTRADICTS at src/rich/best-builder.ts:187
zombie:setPose kneeR (knee) | named R | x 0.095 | CONTRADICTS at src/rich/best-builder.ts:187
avatar:setPose armR (arm) | named R | x 0.277 | CONTRADICTS at src/player/avatar.ts:643 + src/player/avatar.ts:416
avatar:setPose armL (arm) | named L | x -0.277 | CONTRADICTS at src/player/avatar.ts:644
avatar:setPose elbR (elbow) | named R | x 0.329 | CONTRADICTS at src/player/avatar.ts:645
avatar:setPose elbL (elbow) | named L | x -0.326 | CONTRADICTS at src/player/avatar.ts:646
avatar:setPose legL (leg) | named L | x -0.095 | CONTRADICTS at src/player/avatar.ts:649 + ../game-characters/src/gait/profile.ts:25
avatar:setPose legR (leg) | named R | x 0.095 | CONTRADICTS at src/player/avatar.ts:650
avatar:setPose kneeL (knee) | named L | x -0.095 | CONTRADICTS at src/player/avatar.ts:651
avatar:setPose kneeR (knee) | named R | x 0.095 | CONTRADICTS at src/player/avatar.ts:652
TOTAL contradictions 16/44
```

## Sem régua ainda
- Idade: sem tabela aberta de fração de segmento para criança; criança fica só com o valor de hoje (as 8 linhas de criança entram na tabela do adulto, o que é conservador a favor do adulto).
- Comprimento feminino em centro de junta (de Leva F é incoerente), pescoço isolado, altura dos olhos, largura bitrocantérica.
- Juntas sem nó no rig, listadas na guarda 4: pelve, escápula e clavícula, rotação do úmero, pronação, punho (a pessoa só), dedos, abdução e rotação do quadril, tornozelo e pé, rotação do joelho, pescoço separado da cabeça.
- Amplitude por sexo e por idade: só médias agrupadas. Velocidade angular: só atletas, nenhuma régua.
- Corpo deitado (`lying`) do construtor de morto-vivo devolve um grupo sem `userData.rig`: sem ângulo para ler.
- Pontos de definição diferente (ombro e quadril de superfície contra junta) estão marcados na nota; um corpo certo em junta pode falhar em superfície por convenção, não por erro.

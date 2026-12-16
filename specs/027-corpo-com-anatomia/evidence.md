# Auditoria do corpo inteiro (agente só leitura, 2026-12-11; números de referência de memória, [F?]/[est.])
GC = packages/game-characters/src, GT = packages/game-characters-three/src.

## Esqueleto
- Modelo puro: 17 juntas só de posição, sem rotação nem limite (GC/body/body-spec.ts:6-25, rig.ts:22-40); comprimentos fixos para 1,8 m, escala uniforme por altura (body-spec.ts:57-80).
- Faltam: escápula/clavícula, coluna em segmentos, dedos do pé, tornozelo; mão e pé são esferas de 5 cm (describe.ts:26,47-49).
- Rig desenhado: fig → upper (pivô em y=0,9) → U → headG; braço g/el; perna g/kn; pé é elipsoide dentro de kn (GT/rich/person-builder.ts:60-114).
- DOIS TAMANHOS: o desenhado é ×0,908 (`RICH_HEIGHT_NORM`, rich/deviations.ts:6-9): ombro desenhado ~1,34 m contra 1,475 m no puro, quadril 0,82 contra 0,90.

## Proporções (padrão Winter/Drillis [F?] | puro | desenhado)
braço 0,186H | 0,172 (−7%) | 0,156 (−16%) · antebraço 0,146 | 0,167 (+14%) | ok · coxa 0,245 | 0,233 | 0,212 (−13%) · perna 0,246 | 0,211 (−14%) | 0,192 (−22%)
quadril 0,53H | 0,50 | 0,454 (−14%) · ombro 0,818H | ok | 0,744 (−9%) · tronco 0,288 | 0,319 (+11%) | ok · cabeça 0,13 | – | 0,183 (+41%, estilizada)
largura de ombros 0,47 m | 0,61 m (+31%) | 0,55 m; `GUIDE` contradiz `bodyMeasures` (0,26 → 0,468 m). Criança = adulto em escala.

## Limites
- Só cotovelo e punho têm limite (GT/joint-limits.ts:10-21). `setPose` grava Euler cru sem limite (rich/animator.ts:164-184): joelho dobra para trás, quadril só em x,
  ombro só x e z (sem rotação do úmero), coluna um nó (lean/twist/side), cabeça livre, sem tornozelo.
- `RAGDOLL_LIMITS` (GC/body/ragdoll.ts:23-34) só para cadáver; ombro 80° e quadril 69° curtos, torção da coluna 17°.

## O que move
- Clipes: 2 de pegar (GC/presets/pose-clips.json); people/data/attack-clips.json já tem punch_right, jab, hook, uppercut, fight_guard, shove_two_hands, front_kick, 2 recuos, 5 de ferramenta.
  Nenhum de defesa, bloqueio de perna ou reação a golpe.
- IK: `solveTwoBone` só nos braços e na perna do chute em 1ª pessoa (GT/first-person/arms.ts:678-685). Corpo em 3ª pessoa sem IK de perna, coluna, cabeça ou pé.

## Massa, equilíbrio, acerto
- `MASS_SHARE` por segmento (describe.ts:12-24), massa no meio da cápsula. Sem centro de massa, sem polígono de apoio. Ragdoll só para cadáver (body/doll.ts:87-91).
- Dano puro: 17 segmentos em 6 regiões, por cápsula mais próxima (damage/resolve-part.ts:15-27). Jogador como vítima: `hurt(amount)` sem zona, só `hurtFlash` (game-player/src/player.ts:250-259).
- Jogador batendo na multidão: região por dado (player.ts:324), nunca pernas; chama região 1 de "braço", a multidão a define como tronco.

## Esquerda/direita
- Corpo simétrico por construção; `mirrorPoseClip`. Convenções de nome se contradizem (puro L em +x; rich arms[0]=armR em +x rotulado "esquerdo"; avatar R em −x).
- Mão dominante não é propriedade do personagem: só opção da arma (`leftHanded`, game-weapons-three/src/box-fx.ts:103).

## Corpos
- Pessoas, fardados e zumbis: um rig só. Multidão: corpo próprio de 12 ossos, sem mão, pé nem bacia.

## 5 lacunas, por dependência
1. Juntas sem graus de liberdade nem limites no rig de pose (coluna, cabeça, quadril, joelho).
2. Sem cadeia/IK de perna e coluna no corpo em 3ª pessoa.
3. Sem bacia separada do tronco; quadril sem abdução nem rotação.
4. Sem centro de massa, apoio, nem ragdoll para vivo.
5. Sem reação a golpe por zona; jogador apanha sem zona; golpe do jogador nunca pega perna.

## Pedidos do dono para a spec do corpo (2026-12-11)
- Olhos piscam (levantar o que o rosto desenhado tem: pálpebra? olho é peça? `GT/rich`), e olhar acompanha o alvo dentro do limite do olho e do pescoço.
- Respiração do corpo: hoje é `upper.scale.y` (person-builder.ts:204), uma escala do tronco inteiro. Fazer direito: caixa torácica e ombros sobem, ritmo ligado ao fôlego
  (`game-player`), ofegante depois de correr ou golpear; em 1ª pessoa a arma e a câmera acompanham. Zumbi não respira (ou respira diferente): dado por tipo.
- Também na lista: defesa com o item, golpes de mão, chute e defesa com a perna, levar golpe por zona, escudo, destro/canhoto como propriedade do personagem.
# Medição do corpo 1: cápsulas de acerto (puro) contra a malha desenhada (2026-12-11)

Medido em node puro (happy-dom + three 0.160), sem navegador, sem mudar `src/`. Worktree `golpe-pose`, branch `feat/spec026-fase0`. A sonda era um teste temporário
(`packages/game-characters-three/tests/zz-probe-medicao.test.ts`), apagado ao fim; `git status` igual ao do começo.

## Resposta curta

- O 0,908 é real para o acerto. Em todo corpo medido (jogador, 5 pessoas, em A e B), cada junta desenhada fica em 0,908 da junta pura, em y e em x:
  ombro y 1,340 contra 1,475 m, quadril 0,818 contra 0,900 m. Nenhuma escala no spawn compensa isso (item 2).
- Pior distância de junta anatômica (ombro) no jogador 13,8 cm; a cabeça 15,0 cm; o "pior" absoluto é o tronco (23,2 cm), mas esse número mistura definições (ver caveat 3).
- O 0,908 sozinho não explica tudo: a estatura bate (pura 1,840 contra desenhada 1,795 a 1,800 m; +4 cm), mas a cabeça desenhada é 0,32 m contra 0,20 m da pura, e os membros desenhados são mais curtos: o corpo desenhado é "cabeção e perna curta" dentro de uma cápsula de adulto de 1,8 m.
- Brutamonte (regra da área de teste): desenhado 3,34 m contra puro 2,48 m, junta 52 a 63 cm fora. É escala em dobro, ver item 2.
- O jogador não tem corpo puro de acerto (`game-player` não importa `game-characters`; `hurt(amount)` sem zona). A linha "player" usa a pessoa de 1,80 m que o kit criaria.

## Como rodar

```
export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH
cd /home/miyazaki/Documents/personal/adatechnology-game-kit-wt/golpe-pose/packages/game-characters-three
npx vitest run tests/zz-probe-medicao.test.ts --maxWorkers=2     # carga ficou entre 2,4 e 3,6; 1,3 s por rodada
```
A sonda gravou JSON em `/tmp/claude-1000/s/455132310642/scratchpad/medicao.json` e um script (`render.mjs`, mesma pasta) gerou as tabelas abaixo. A sonda e o `medicao.json` não entram no repositório.

## Montagem e definições (leia antes dos números)

- Pose de repouso = todas as rotações do rig em 0 (tronco, cabeça, ombros, cotovelos, quadris, joelhos, `fig.position.y = 0`), corpo sem yaw (frente em +z), personagem na origem. As posturas embutidas do tipo (`neck`, `headFwd` do Brutamonte) ficam.
- Pessoas do catálogo desenhadas sem acessórios (`ex = []`, sem chapéu, sem item na mão): a mochila e o colete aumentariam a caixa do tronco. Cabelo e rosto ficam (entram em "head").
- Cápsula pura: `kit.create(...).describe().parts`; cilindro de `shape.height` em torno de `position` com o eixo de `rotation` (Euler XYZ), raio `shape.radius`, pontas hemisféricas; folhas (cabeça, mandíbula, mão, pé) são esfera (ponta A = B). Posição de personagem = origem, sem rotação, então local = mundo.
- Malha desenhada por segmento (classificada pela hierarquia do rig):
  - head = tudo sob `headG` menos a esfera da mandíbula (raio 0,12); jaw = essa esfera.
  - neck = cilindro de raio 0,058 filho de `U`.
  - torso = só a malha-núcleo (`torsoGeo`, primeira filha de `U`); trapézios, peitorais, colete e mochila ficam de fora (contados em `ignoredTorsoExtras`, 2 a 4 por pessoa).
  - pelvis = malhas diretas de `fig`.
  - upperArm / forearm / hand = sob `arms[k].g` / `.el` / `.hg`; no corpo do zumbi e no do jogador sem `hg` próprio, hand = malha de `el` com `position.y <= -0,3` (no jogador a mão é o grupo `hand_group_*`).
  - thigh / shin / foot = sob `legs[k].g` / `.kn`; foot = malhas filhas de `kn` com `position.y <= -0,40` (sapato e sola).
  - Lado L/R pelo sinal do x mundial da junta (L = +x), nunca pelo índice.
- Juntas desenhadas: ombro/cotovelo/quadril/joelho = o nó do rig; cabeça = `headG`; punho = `el` + (0, -0,3, 0) (é onde o person-builder põe `hg`); tornozelo = `kn` + `SHOE_ANKLE` (0, -0,38, 0); pescoço = base do cilindro `U`(0, 1,56, 0); pelve = centro da bola da pelve; "spine" = pivô do tronco (`upper`, y 0,9); mandíbula = centro da esfera.
- Fração de vértices dentro = vértices da malha do segmento a ≤ raio do eixo da cápsula. Como o catálogo tem malhas esparsas (coxa 100 vértices, só nos anéis das pontas), acrescentei a mesma fração por área (6000 pontos sorteados pela superfície, semente fixa).
- Ar que pode ser acertado = 21x16 pontos do cilindro + 240 de calota (≈ 560 amostras) na superfície da cápsula; "fora da caixa" = fora da caixa alinhada ao mundo do segmento desenhado (pedido); "a mais de 3 cm da superfície" = distância ao ponto de superfície mais próximo (acrescentei: a caixa de um membro inclinado é generosa).
- Cada tabela mostra a média de L e R (maior assimetria: 3,2 pontos nos vértices dentro, 1,3 pontos fora da caixa, 0,00 cm na junta).

### Pipelines medidos
- A = regra da área de teste: desenhado construído sem altura (1,8 m, bulk 1) e `object.scale.setScalar(spec.height / 1,8)` (`test-area/module.ts:191-192`); puro com `height`/`build` explícitos.
- B = parâmetros nativos do construtor: `heightMetres = H`, `bulk = build`, sem escala de raiz. Mesmo puro.
- Elenco (altura, build): nurse F 1,65 / 1,00; police_officer M 1,93 / 1,18 (alto, forte); teacher M 1,62 / 1,00 (baixo, idoso); unemployed M criança 1,00 / 0,72; mechanic M 1,80 / 1,00 (referência); brute (zumbi `Brutamonte`, `undead.create({seed:5},{type:'brute'})`, regra A). As únicas mulheres do catálogo de profissões são `nurse` (só 1 de 12).
- Elenco sem acessórios é o ponto fraco da medida: o catálogo real vem com mochila, colete, chapéu.

## Caveats

1. Só há uma integração "pessoa desenhada + puro" neste repositório: a área de teste (`game-characters-three/src/test-area/module.ts`). O jogo ZombiAdA não está aqui; se ele constrói o corpo de outro jeito, vale o pipeline dele, não o A.
2. Não tracei o teste de acerto fino de `game-destruction` para as partes do corpo. Duas leituras da mesma geometria existem no código: `ragdoll.ts:98` trata o cilindro como cápsula (usado aqui); `damage/resolve-part.ts:15-27` escolhe o segmento pela esfera de raio `shape.radius` ao redor do centro da parte (uma esfera de 17 cm no meio do tronco de 51 cm).
3. "Distância de junta" de pelve, tronco e pescoço compara coisas de definição diferente (a junta pura `spine` fica no peito, em 1,05 m; o desenhado não tem nó ali, usei o pivô do quadril, 0,82 m). Por isso o 23,2 cm do tronco é um limite superior de definição, não um erro de acerto. As juntas com o mesmo significado nos dois lados são ombro, cotovelo, punho (derivado), quadril, joelho, tornozelo (derivado), cabeça.
4. O comprimento da mão e do pé desenhados é a caixa da malha (a mão tem dedos); o puro é o diâmetro da esfera (0,10 m). Não é comparação de osso, é de volume.
5. O Brutamonte medido tem a postura do tipo (`neck -0,07`), com `fig.position.y = 0` forçado; a cabeça pré-escala fica em 2,477 m (declarado 2,56 m).
6. Pose, mão e rosto do jogador são os do `createPlayerAvatar` padrão com a pose zerada; a altura 1,795 m do crânio (4,5 mm abaixo de 1,80) vem do avatar.


## 1. Cápsula pura contra malha desenhada, em repouso

L/R asymmetry max over all rows: joint 0.00 cm, inside 3.2 pts, outside-box 1.3 pts (so the tables show the mean of L and R).

### player  (pure spec height 1.800 m, build 1.00)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 8.4 | 0.160 | 39% | 38% | 74% | 87% | 221 |
| torso | 23.2 | 0.170 | 36% | 39% | 53% | 64% | 775 |
| neck | 14.3 | 0.060 | 50% | 20% | 85% | 70% | 100 |
| head | 15.0 | 0.100 | 10% | 9% | 11% | 36% | 1411 |
| jaw | 10.7 | 0.050 | 14% | 3% | 74% | 55% | 221 |
| upperArm | 13.8 | 0.085 | 70% | 58% | 58% | 51% | 321 |
| forearm | 11.0 | 0.065 | 67% | 62% | 74% | 55% | 321 |
| hand | 8.4 | 0.050 | 10% | 10% | 85% | 70% | 1065 |
| thigh | 8.3 | 0.100 | 90% | 97% | 61% | 42% | 100 |
| shin | 4.5 | 0.080 | 100% | 100% | 70% | 42% | 321 |
| foot | 1.3 | 0.050 | 11% | 17% | 7% | 6% | 221 |

### nurse|A  (pure spec height 1.650 m, build 1.00)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 7.7 | 0.147 | 40% | 35% | 74% | 81% | 663 |
| torso | 21.3 | 0.156 | 41% | 44% | 54% | 64% | 775 |
| neck | 13.1 | 0.055 | 50% | 20% | 85% | 69% | 100 |
| head | 13.8 | 0.092 | 7% | 11% | 9% | 20% | 2954 |
| jaw | 9.8 | 0.046 | 12% | 3% | 74% | 51% | 221 |
| upperArm | 13.1 | 0.078 | 64% | 51% | 52% | 57% | 697 |
| forearm | 10.7 | 0.060 | 51% | 47% | 68% | 62% | 476 |
| hand | 8.4 | 0.046 | 3% | 3% | 92% | 75% | 1065 |
| thigh | 7.6 | 0.092 | 57% | 55% | 44% | 34% | 255 |
| shin | 4.0 | 0.073 | 100% | 100% | 65% | 35% | 918 |
| foot | 0.8 | 0.046 | 6% | 10% | 3% | 2% | 333 |

### police_officer|A  (pure spec height 1.930 m, build 1.18)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 9.0 | 0.172 | 40% | 36% | 74% | 85% | 663 |
| torso | 24.9 | 0.182 | 36% | 39% | 53% | 68% | 775 |
| neck | 15.3 | 0.064 | 50% | 20% | 85% | 73% | 100 |
| head | 16.1 | 0.107 | 9% | 13% | 18% | 35% | 2502 |
| jaw | 11.5 | 0.054 | 12% | 3% | 74% | 56% | 221 |
| upperArm | 17.0 | 0.091 | 38% | 36% | 70% | 76% | 697 |
| forearm | 14.5 | 0.070 | 23% | 26% | 73% | 77% | 476 |
| hand | 12.3 | 0.054 | 0% | 0% | 100% | 97% | 1065 |
| thigh | 9.4 | 0.107 | 56% | 57% | 54% | 57% | 255 |
| shin | 5.6 | 0.086 | 85% | 75% | 69% | 59% | 918 |
| foot | 3.2 | 0.054 | 7% | 12% | 17% | 5% | 333 |

### teacher|A  (pure spec height 1.620 m, build 1.00)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 7.6 | 0.144 | 40% | 36% | 74% | 81% | 663 |
| torso | 20.9 | 0.153 | 36% | 39% | 53% | 61% | 775 |
| neck | 12.9 | 0.054 | 50% | 20% | 85% | 67% | 100 |
| head | 13.5 | 0.090 | 4% | 6% | 20% | 25% | 2843 |
| jaw | 9.6 | 0.045 | 12% | 3% | 74% | 51% | 221 |
| upperArm | 12.4 | 0.076 | 78% | 67% | 58% | 51% | 697 |
| forearm | 9.9 | 0.059 | 65% | 60% | 59% | 46% | 476 |
| hand | 7.6 | 0.045 | 10% | 10% | 85% | 67% | 1065 |
| thigh | 7.5 | 0.090 | 73% | 74% | 53% | 36% | 255 |
| shin | 4.1 | 0.072 | 98% | 97% | 61% | 38% | 918 |
| foot | 1.2 | 0.045 | 6% | 12% | 3% | 1% | 333 |

### unemployed|A  (pure spec height 1.000 m, build 0.72)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 4.7 | 0.089 | 40% | 36% | 74% | 68% | 663 |
| torso | 12.9 | 0.094 | 36% | 39% | 53% | 42% | 775 |
| neck | 7.9 | 0.033 | 50% | 20% | 85% | 51% | 100 |
| head | 8.3 | 0.056 | 7% | 10% | 16% | 12% | 2733 |
| jaw | 6.0 | 0.028 | 12% | 3% | 74% | 28% | 221 |
| upperArm | 8.2 | 0.047 | 61% | 49% | 67% | 50% | 697 |
| forearm | 6.7 | 0.036 | 45% | 40% | 69% | 48% | 476 |
| hand | 5.4 | 0.028 | 0% | 0% | 86% | 60% | 1065 |
| thigh | 4.7 | 0.056 | 67% | 65% | 54% | 29% | 255 |
| shin | 2.7 | 0.044 | 91% | 84% | 69% | 9% | 918 |
| foot | 1.2 | 0.028 | 7% | 13% | 9% | 0% | 333 |

### mechanic|A  (pure spec height 1.800 m, build 1.00)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 8.4 | 0.160 | 40% | 36% | 74% | 83% | 663 |
| torso | 23.2 | 0.170 | 36% | 39% | 53% | 64% | 775 |
| neck | 14.3 | 0.060 | 50% | 20% | 85% | 70% | 100 |
| head | 15.0 | 0.100 | 7% | 10% | 16% | 28% | 2733 |
| jaw | 10.7 | 0.050 | 12% | 3% | 74% | 56% | 221 |
| upperArm | 13.8 | 0.085 | 78% | 67% | 58% | 55% | 697 |
| forearm | 11.0 | 0.065 | 65% | 60% | 59% | 52% | 476 |
| hand | 8.4 | 0.050 | 10% | 10% | 85% | 70% | 1065 |
| thigh | 8.3 | 0.100 | 73% | 74% | 53% | 39% | 255 |
| shin | 4.5 | 0.080 | 98% | 97% | 61% | 44% | 918 |
| foot | 1.3 | 0.050 | 6% | 12% | 3% | 3% | 333 |

### brute|A  (pure spec height 2.424 m, build 1.36)

| segment | pure joint to drawn joint (cm) | capsule radius (m) | drawn vertices inside capsule | drawn surface area inside capsule | capsule surface outside drawn box | capsule surface >3 cm from drawn surface | drawn vertices |
|---|---|---|---|---|---|---|---|
| pelvis | 36.2 | 0.215 | 21% | 11% | 68% | 90% | 221 |
| torso | 15.2 | 0.229 | 0% | 0% | 29% | 93% | 775 |
| neck | 61.3 | 0.081 | 0% | 0% | 100% | 100% | 100 |
| head | 52.3 | 0.135 | 0% | 0% | 100% | 100% | 1560 |
| jaw | 62.7 | 0.067 | 0% | 0% | 100% | 100% | 221 |
| upperArm | 59.7 | 0.115 | 2% | 3% | 89% | 91% | 321 |
| forearm | 48.0 | 0.087 | 2% | 3% | 86% | 91% | 321 |
| hand | 36.9 | 0.067 | 0% | 0% | 100% | 100% | 221 |
| thigh | 35.7 | 0.135 | 22% | 6% | 40% | 75% | 100 |
| shin | 19.5 | 0.108 | 21% | 15% | 26% | 50% | 321 |
| foot | 6.3 | 0.067 | 1% | 2% | 0% | 48% | 221 |


### Resumo das juntas (distância pura/desenhada e razão)

`drawn/pure` = coordenada da junta desenhada dividida pela pura. Com 1,80 m é 0,908 exatamente (`RICH_HEIGHT_NORM` = 1,8 / 1,9815 = 0,9084); nos corpos A o x do ombro desenhado muda por causa da construção (ver tabela A contra B). No Brutamonte a razão 1,29 é a escala em dobro.

| character | worst joint (all) | cm | worst limb joint | cm | shoulder dist cm | head joint dist cm | drawn/pure shoulder y | drawn/pure hip y | drawn/pure shoulder half-width |
|---|---|---|---|---|---|---|---|---|---|
| player | torso | 23.2 | upperArmL | 13.8 | 13.8 | 15.0 | 0.908 | 0.908 | 0.909 |
| nurse|A | torso | 21.3 | upperArmL | 13.1 | 13.1 | 13.8 | 0.908 | 0.908 | 0.849 |
| nurse|B | torso | 21.3 | upperArmL | 12.6 | 12.6 | 13.8 | 0.908 | 0.908 | 0.926 |
| police_officer|A | torso | 24.9 | upperArmL | 17.0 | 17.0 | 16.1 | 0.908 | 0.908 | 0.770 |
| police_officer|B | torso | 24.9 | upperArmL | 15.6 | 15.6 | 16.1 | 0.908 | 0.908 | 0.847 |
| teacher|A | torso | 20.9 | upperArmL | 12.4 | 12.4 | 13.5 | 0.908 | 0.908 | 0.909 |
| teacher|B | torso | 20.9 | upperArmL | 12.2 | 12.2 | 13.5 | 0.908 | 0.908 | 1.009 |
| unemployed|A | torso | 12.9 | upperArmL | 8.2 | 8.2 | 8.3 | 0.908 | 0.908 | 1.261 |
| unemployed|B | torso | 12.9 | upperArmL | 10.8 | 10.8 | 8.3 | 0.908 | 0.908 | 1.635 |
| mechanic|A | torso | 23.2 | upperArmL | 13.8 | 13.8 | 15.0 | 0.908 | 0.908 | 0.909 |
| mechanic|B | torso | 23.2 | upperArmL | 13.8 | 13.8 | 15.0 | 0.908 | 0.908 | 0.909 |
| brute|A | jaw | 62.7 | upperArmL | 59.7 | 59.7 | 52.3 | 1.292 | 1.292 | 1.257 |

### A contra B: largura de ombro e distância do ombro

B (`heightMetres` + `bulk` nativos) escala só o y com a altura; o x fica `bulk * 0,908`. Resultado: a criança de 1,00 m sai com 0,399 m de ombro (adulto de 1,8 m = 0,554), mais larga que a cápsula pura (0,244 m). A regra A (escala uniforme) deixa a criança com 0,308 m, também mais larga que a pura, porque o desenhado ignora o `build` 0,72 que só o puro aplica. O `build` do puro multiplica x, e x também cresce com a altura (`rig.ts:59`: `x * scale * build`); o desenhado em A cresce com a altura mas não tem `build`.

| character | A shoulder dist cm | B shoulder dist cm | A head joint cm | B head joint cm | A drawn shoulder width m | B drawn shoulder width m | pure shoulder width m |
|---|---|---|---|---|---|---|---|
| nurse | 13.1 | 12.6 | 13.8 | 13.8 | 0.475 | 0.518 | 0.559 |
| police_officer | 17.0 | 15.6 | 16.1 | 16.1 | 0.594 | 0.654 | 0.772 |
| teacher | 12.4 | 12.2 | 13.5 | 13.5 | 0.499 | 0.554 | 0.549 |
| unemployed | 8.2 | 10.8 | 8.3 | 8.3 | 0.308 | 0.399 | 0.244 |
| mechanic | 13.8 | 13.8 | 15.0 | 15.0 | 0.554 | 0.554 | 0.610 |

## 2. Quem escala o corpo de acerto e quem escala o desenhado

Resposta: não. O puro e o desenhado são escalados cada um pela altura, mas nenhum aplica o 0,908 ao puro; o 0,908 está dentro da malha desenhada.

Corpo puro (acerto) de uma pessoa gerada (`kit.create`):
- `kit.ts:79` chama `createCharacterCore`; `character.ts:84-85` faz `createRig({ body, height: spec.height, build })` e `describeBody`. `spec.height` = `spec.height ?? body.heightMetres` (1,8, `character.ts:53`; o zumbi usa `1,8 * variance.height`, `game-characters-undead/src/kit.ts:152`).
- `rig.ts:55,59`: junta = `GUIDE` (coordenadas cruas do port, ombro 1,475 m, quadril 0,90 m, para 1,8 m) × `height/1,8` em y e z, × `height/1,8 × build` em x. `describe.ts:44` escala o raio igual.
- Nenhum fator 0,908 ou `RICH_HEIGHT_NORM` no caminho do puro.

Corpo desenhado:
- `person-builder.ts:58-59`: `H = heightFactor(h) * RICH_HEIGHT_NORM`, `fig.scale = (B, H, ...)` com `RICH_HEIGHT_NORM = 1,8 / 1,9815 = 0,9084` (`deviations.ts:6-9`). Isso põe o topo do crânio em 1,80 m, mas encolhe também ombro, quadril, joelho para 0,908 do valor cru do `GUIDE`.
- `best-builder.ts:143-144,183` faz o mesmo pelo `P.s` (zumbi e jogador).
- Jogador: `avatar.ts:399-404`: `assertHeight`, `heightFactor`, `best.build(spec)`; sem corpo puro. `game-player` não depende de `game-characters` (nem em `package.json` nem em `src`): `player.ts` só tem `hurt(amount)` e a cápsula de movimento (`game-test-room/src/player-body.ts:149`, altura, raio).

Pessoa gerada na área de teste (única integração aqui): `test-area/module.ts:191-192`: `scale = character.spec.height / kit.body.heightMetres; if (|scale-1| > 0.01) object.scale.setScalar(scale)`. É uma escala uniforme aplicada ao desenhado, por cima da altura que o construtor já normalizou. Para o adulto de 1,8 m o fator é 1 e fica o 0,908. Para o Brutamonte o desenhado já nasce em ~2,48 m (altura do tipo) e a escala 1,347 (altura pura 2,424 / 1,8) o leva a 3,34 m, enquanto o puro tem 2,48 m: escala em dobro (medido, ver tabelas de `brute|A`). Em A, as pessoas do catálogo só escapam disso porque o `height` é igual em puro e desenhado.

Então a afirmação da auditoria vale: sem compensação no spawn, a cápsula de acerto é a do `GUIDE` cru e a malha é 0,908 dela.

## 3. Altura total

`declared` = `height` dado ao puro (e `heightMetres` do desenhado em B; em A o desenhado nasce em 1,8 e a escala de raiz leva a declarada). Pura: topo da esfera de cabeça (centro da junta `head` + raio, `head.A[1] + 0,1 * escala`). Desenhada: topo da malha da esfera do crânio (`SphereGeometry` 0,165); "com cabelo" é a caixa de toda a cabeça.

| character | declared stature (m) | pure top of head (m) | drawn skull top (m) | drawn top incl. hair (m) | pure minus drawn skull (cm) |
|---|---|---|---|---|---|
| player | 1.8 | 1.840 | 1.795 | 1.818 | 4.5 |
| nurse|A | 1.65 | 1.687 | 1.650 | 1.670 | 3.7 |
| nurse|B | 1.65 | 1.687 | 1.650 | 1.670 | 3.7 |
| police_officer|A | 1.93 | 1.973 | 1.930 | 1.934 | 4.3 |
| police_officer|B | 1.93 | 1.973 | 1.930 | 1.934 | 4.3 |
| teacher|A | 1.62 | 1.656 | 1.620 | 1.620 | 3.6 |
| teacher|B | 1.62 | 1.656 | 1.620 | 1.620 | 3.6 |
| unemployed|A | 1 | 1.022 | 1.000 | 1.004 | 2.2 |
| unemployed|B | 1 | 1.022 | 1.000 | 1.004 | 2.2 |
| mechanic|A | 1.8 | 1.840 | 1.800 | 1.808 | 4.0 |
| mechanic|B | 1.8 | 1.840 | 1.800 | 1.808 | 4.0 |
| brute|A | 2.424 | 2.478 | 3.336 | 3.380 | -85.8 |

## 4. Proporções realmente desenhadas contra as do modelo puro (fração da estatura própria)

Estatura própria: topo do crânio desenhado, topo da cabeça pura (1,84 m a 1,8 m: o modelo puro ultrapassa em 4 cm a altura que declara). A última coluna divide o puro pela estatura declarada (1,8), a base que o `GUIDE` usa. Conferi contra a auditoria: os números dela batem (desenhado: braço 0,156, coxa 0,212, perna 0,192, quadril 0,454, ombro 0,744, largura de ombros 0,55 m; puro: braço 0,172, coxa 0,233, perna 0,211, ombro 0,819 da altura declarada).

### player: fractions of own stature (drawn 1.795 m, pure 1.840 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.282 | 0.157 | 0.310 | 0.168 | 0.172 |
| forearm | 0.273 | 0.152 | 0.300 | 0.163 | 0.167 |
| hand length | 0.165 | 0.092 | 0.100 | 0.054 | 0.056 |
| thigh | 0.382 | 0.213 | 0.420 | 0.228 | 0.233 |
| shank | 0.345 | 0.192 | 0.380 | 0.207 | 0.211 |
| foot length | 0.238 | 0.133 | 0.100 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.522 | 0.291 | 0.575 | 0.312 | 0.319 |
| head height | 0.320 | 0.178 | 0.200 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.554 | 0.309 | 0.610 | 0.332 | 0.339 |
| hip width (joint to joint) | 0.191 | 0.106 | 0.210 | 0.114 | 0.117 |
| hip height | 0.818 | 0.455 | 0.900 | 0.489 | 0.500 |
| shoulder height | 1.340 | 0.746 | 1.475 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.547 | 0.305 | | | |
| (extra) pelvis mesh width | 0.392 | 0.219 | | | |

### nurse|A: fractions of own stature (drawn 1.650 m, pure 1.687 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.258 | 0.156 | 0.284 | 0.168 | 0.172 |
| forearm | 0.250 | 0.151 | 0.275 | 0.163 | 0.167 |
| hand length | 0.151 | 0.092 | 0.092 | 0.054 | 0.056 |
| thigh | 0.350 | 0.212 | 0.385 | 0.228 | 0.233 |
| shank | 0.316 | 0.192 | 0.348 | 0.206 | 0.211 |
| foot length | 0.231 | 0.140 | 0.092 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.479 | 0.290 | 0.527 | 0.313 | 0.319 |
| head height | 0.302 | 0.183 | 0.183 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.475 | 0.288 | 0.559 | 0.332 | 0.339 |
| hip width (joint to joint) | 0.192 | 0.116 | 0.192 | 0.114 | 0.117 |
| hip height | 0.749 | 0.454 | 0.825 | 0.489 | 0.500 |
| shoulder height | 1.228 | 0.744 | 1.352 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.474 | 0.287 | | | |
| (extra) pelvis mesh width | 0.386 | 0.234 | | | |

### police_officer|A: fractions of own stature (drawn 1.930 m, pure 1.973 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.302 | 0.156 | 0.332 | 0.168 | 0.172 |
| forearm | 0.292 | 0.151 | 0.322 | 0.163 | 0.167 |
| hand length | 0.177 | 0.092 | 0.107 | 0.054 | 0.056 |
| thigh | 0.409 | 0.212 | 0.450 | 0.228 | 0.233 |
| shank | 0.370 | 0.192 | 0.407 | 0.207 | 0.211 |
| foot length | 0.270 | 0.140 | 0.107 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.560 | 0.290 | 0.617 | 0.312 | 0.319 |
| head height | 0.354 | 0.183 | 0.214 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.594 | 0.308 | 0.772 | 0.391 | 0.400 |
| hip width (joint to joint) | 0.205 | 0.106 | 0.266 | 0.135 | 0.138 |
| hip height | 0.877 | 0.454 | 0.965 | 0.489 | 0.500 |
| shoulder height | 1.437 | 0.744 | 1.581 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.586 | 0.304 | | | |
| (extra) pelvis mesh width | 0.421 | 0.218 | | | |

### teacher|A: fractions of own stature (drawn 1.620 m, pure 1.656 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.253 | 0.156 | 0.279 | 0.168 | 0.172 |
| forearm | 0.245 | 0.151 | 0.270 | 0.163 | 0.167 |
| hand length | 0.149 | 0.092 | 0.090 | 0.054 | 0.056 |
| thigh | 0.343 | 0.212 | 0.378 | 0.228 | 0.233 |
| shank | 0.311 | 0.192 | 0.342 | 0.207 | 0.211 |
| foot length | 0.226 | 0.140 | 0.090 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.470 | 0.290 | 0.517 | 0.313 | 0.319 |
| head height | 0.297 | 0.183 | 0.180 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.499 | 0.308 | 0.549 | 0.332 | 0.339 |
| hip width (joint to joint) | 0.172 | 0.106 | 0.189 | 0.114 | 0.117 |
| hip height | 0.736 | 0.454 | 0.810 | 0.489 | 0.500 |
| shoulder height | 1.206 | 0.744 | 1.327 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.492 | 0.304 | | | |
| (extra) pelvis mesh width | 0.353 | 0.218 | | | |

### unemployed|A: fractions of own stature (drawn 1.000 m, pure 1.022 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.157 | 0.157 | 0.172 | 0.168 | 0.172 |
| forearm | 0.151 | 0.151 | 0.167 | 0.163 | 0.167 |
| hand length | 0.092 | 0.092 | 0.056 | 0.054 | 0.056 |
| thigh | 0.212 | 0.212 | 0.233 | 0.228 | 0.233 |
| shank | 0.192 | 0.192 | 0.211 | 0.206 | 0.211 |
| foot length | 0.140 | 0.140 | 0.056 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.290 | 0.290 | 0.319 | 0.312 | 0.319 |
| head height | 0.183 | 0.183 | 0.111 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.308 | 0.308 | 0.244 | 0.239 | 0.244 |
| hip width (joint to joint) | 0.106 | 0.106 | 0.084 | 0.082 | 0.084 |
| hip height | 0.454 | 0.454 | 0.500 | 0.489 | 0.500 |
| shoulder height | 0.744 | 0.744 | 0.819 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.304 | 0.304 | | | |
| (extra) pelvis mesh width | 0.218 | 0.218 | | | |

### mechanic|A: fractions of own stature (drawn 1.800 m, pure 1.840 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.282 | 0.156 | 0.310 | 0.168 | 0.172 |
| forearm | 0.273 | 0.151 | 0.300 | 0.163 | 0.167 |
| hand length | 0.165 | 0.092 | 0.100 | 0.054 | 0.056 |
| thigh | 0.382 | 0.212 | 0.420 | 0.228 | 0.233 |
| shank | 0.345 | 0.192 | 0.380 | 0.207 | 0.211 |
| foot length | 0.252 | 0.140 | 0.100 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 0.522 | 0.290 | 0.575 | 0.312 | 0.319 |
| head height | 0.330 | 0.183 | 0.200 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 0.554 | 0.308 | 0.610 | 0.332 | 0.339 |
| hip width (joint to joint) | 0.191 | 0.106 | 0.210 | 0.114 | 0.117 |
| hip height | 0.818 | 0.454 | 0.900 | 0.489 | 0.500 |
| shoulder height | 1.340 | 0.744 | 1.475 | 0.802 | 0.819 |
| (extra) torso core mesh width | 0.547 | 0.304 | | | |
| (extra) pelvis mesh width | 0.392 | 0.218 | | | |

### brute|A: fractions of own stature (drawn 3.336 m, pure 2.478 m)

| measure | drawn (m) | drawn / drawn stature | pure (m) | pure / pure stature | pure / declared |
|---|---|---|---|---|---|
| upper arm | 0.539 | 0.162 | 0.418 | 0.169 | 0.172 |
| forearm | 0.522 | 0.157 | 0.404 | 0.163 | 0.167 |
| hand length | 0.220 | 0.066 | 0.135 | 0.054 | 0.056 |
| thigh | 0.731 | 0.219 | 0.566 | 0.228 | 0.233 |
| shank | 0.661 | 0.198 | 0.512 | 0.207 | 0.211 |
| foot length | 0.525 | 0.157 | 0.135 | 0.054 | 0.056 |
| trunk (hip joint to shoulder joint) | 1.001 | 0.300 | 0.774 | 0.313 | 0.319 |
| head height | 0.651 | 0.195 | 0.269 | 0.109 | 0.111 |
| shoulder width (joint to joint) | 1.401 | 0.420 | 1.115 | 0.450 | 0.460 |
| hip width (joint to joint) | 0.482 | 0.145 | 0.384 | 0.155 | 0.158 |
| hip height | 1.566 | 0.469 | 1.212 | 0.489 | 0.500 |
| shoulder height | 2.567 | 0.769 | 1.987 | 0.802 | 0.819 |
| (extra) torso core mesh width | 1.383 | 0.415 | | | |
| (extra) pelvis mesh width | 0.992 | 0.297 | | | |


## 5. Esquerda e direita

Convenção de frente verificada (medida, não lida do comentário): nos três corpos a frente é **+z local** com yaw 0 (dedos do pé desenhados em +z do tornozelo: de +0,028 m (criança) a +0,056 m; mandíbula pura em +z da cabeça: +0,033 a +0,064 m). Para olhar para -z (a frente do jogador na sala) o corpo gira π em y (`room.ts:1631`: `avatar.root.rotation.set(0, yaw + Math.PI, 0)`), e então o x local +x vira mundo -x. Em anatomia, de frente para +z a esquerda do personagem é +x; olhando para -z a esquerda é -x mundial.

Quem chama de "esquerda" qual x local (corpo sem yaw, frente +z; para frente -z inverta o sinal):

| onde | braços | pernas | anatomia certa (frente +z) |
|---|---|---|---|
| puro (`body-spec.ts:28`, medido: `upperArmL.pj.x = +0,305`, `thighL = +0,105`) | L = +x | L = +x | L = +x |
| `wounds/segment-nodes.ts:31` (`x >= 0 ? 'L' : 'R'`) | L = +x | L = +x | ok |
| person-builder, rótulos (`:165` `SIDE`, `LSIDE`) | `arms[0]` +x = "esquerdo" | `legs[0]` -x = "direita" | ok |
| person-builder, `[rightArm, leftArm] = arms` (`:153`) | `rightArm` = `arms[0]` = +x | n/a | contradiz o rótulo `:165`: "direito" fica em +x |
| person-builder, mão `sp.hand` / `sp.lhand` (`:154`) | mão "direita" montada em `arms[0]` (+x) | n/a | contradiz: mão direita no braço esquerdo |
| best-builder (`:291`, `:187`) | `P.armR` = +x, `cut.armR`/`shoulderR`/`dangleR` = s>0 = +x | `P.legL` = -x, `P.legR` = +x | contradiz puro e wounds: R = +x nos braços e nas pernas |
| animator (`animator.ts:172`, `:158`, `:179`) | `[armR, armL] = rig.arms`: `armR` = +x, `armL` = -x | `[legL, legR] = rig.legs`: `legL` = -x, `legR` = +x | R = +x; contradiz puro (L = +x) |
| avatar `armOf` (`avatar.ts:444`), `hand_group_L` (`:563`) | R = `arms[1]` (-x), L = `arms[0]` (+x) | `[legL, legR] = rig.legs` (`:1087`): `legL` = -x | braços ok com o puro; pernas e chaves de pose não |

Contradições dentro do mesmo corpo (jogador): `armOf.R` é `arms[1]` (-x) mas a chave de pose `armL` do animator também move `arms[1]` (`avatar.ts:962` comenta "`arms[1]` is the puppet's right arm at -x"; `avatar.ts:156` chama o braço do item de `armL`, `arms[1]`); a perna `legL` do avatar é a de -x enquanto o braço L é o de +x. O corpo do zumbi (best-builder) e o do jogador (que o usa) falam "R = +x" no animator e "L = +x" em wounds e no puro; um golpe/dano em `upperArmL` do puro cai visualmente no nó `arms[...]` de x = +0,277, que a pose/animator chama de `armR`.

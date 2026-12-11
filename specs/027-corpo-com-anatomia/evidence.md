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

---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-weapons-three': minor
---

Armas brancas e ferramentas na mão do boneco novo (PR 4 do plano de animação).

- `game-characters` (esqueleto puro): `createArmIk` (o braço alcança o punho por cinemática inversa sobre a própria cinemática direta do esqueleto, então todo limite de junta vale; alvo fora do alcance é reportado pelo erro, nunca cortado em silêncio; o giro em torno do cabo é livre) e `closureOf`/`applyClosure` (os dedos fecham no cabo pelas falanges, uma vez por configuração). `HAND_FRAME`, `palmOfWrist` e `wristOfHand` ligam a mão do jogo ao punho do esqueleto.
- `game-weapons-three`: `createMeleeInHand` monta a arma branca na mão pelo mesmo caminho do jogo (modelo, pegada de `holdOfProp`, golpe de `TOOL_MOTIONS` por fração do golpe, destro/canhoto por `mirrorToolMotion`, alcance e pesos de `box-fx`) sem alocar por quadro; `createMannequinTools` lista, para cada animação de golpe, as armas da família (contrato de `game-weapons`) e seus golpes. As 18 armas das famílias e a pá (cavar, aterrar, golpear) entram.
- `game-characters-three`: `createHeldRig` põe a arma no nó do punho, o braço no cabo e os dedos fechados; a sala do boneco ganha os seletores de arma, golpe, mãos e lateralidade (opção `tools`), e a fileira também empunha a arma.
- Limites declarados (testes e PR): só uma mão (duas precisa de cadeia fechada), sem ferramentas de oficina, arremesso, arco, mira e recarga; o giro da mão de trabalho fica até 1,9 rad do que o placement do jogo pede (os limites das juntas), a solução aloca cerca de 1 KB e o polegar fica a cerca de 1 cm do cabo.

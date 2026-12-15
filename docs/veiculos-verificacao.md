# Verificação dos veículos

Resultado do teste `packages/game-vehicles-fleet/tests/vehicle-acceptance.test.ts`, que roda na frota inteira (69 modelos), e do teste no jogo real. Regras em `CLAUDE.md` §7.

O teste automático cobre: tiro na direção de cada vidro chega no vidro; o ar acima do veículo não recebe tiro; tiro no meio de cada porta acerta a porta; o furo fica na porta e gira com ela; para-brisa e vidro traseiro ficam encostados na carroceria; a porta abre para fora do corpo. **Ele não substitui os 21 critérios** de `criterios-fisica-objetos.md`.

## Modelos com pendência

| Modelo | O que falta olhar |
|---|---|
| `beetle` | o capô fica 8 mm acima do paralama |
| todos com capô | o forro de baixo do capô (`MATERIALS.hoodLiner`, `#1c1d1e`) lê como preto puro com o capô aberto na sala; só aparência, sem defeito de forma (visto em 2026-12-01) |
| `apc_6x6` | o teste do capô mediu 561 mm: provável falso positivo, sem paralama ao lado |
| `armored_truck` | pane rear_viewport: the shots land on body_rear |
| `battle_tank` | pane commander_periscope: the shots land on turret |
| `police_helicopter` | a zona `taillight_right` mede 5 m ao longo do eixo errado e cobre a luz anticolisão do centro: tiro na lanterna direita deixa o brilho dela (teste `lamp-glow.test.ts`, `KNOWN_OPEN`) |
| `fastback_sedan` | pane windshield: the roof stands past it; pane windshield: the shots land on roof |
| `fishing_boat` | pane deckhouse_forward_windows: the shots land on deck |
| `midsize_suv` | pane quarter_glass: the shots land on roof |
| `single_engine_plane` | pane left_door_window: the fuel_tanks stands past it; pane left_door_window: the shots land on fuel_tanks; pane left_rear_window: the shots land on fuel_tanks; pane right_door_window: the fuel_tanks stands past it; pane  |

## Lanternas e pneu depois do tiro (frota inteira)

`lamp-glow.test.ts` e `flat-tyre.test.ts` rodam em todos os modelos de `fleetVehicleIds` (tiro de fuzil apaga o brilho dentro da caixa de cada lanterna quebrada; tiro de fuzil fura o pneu e nunca o arranca nos modelos com pneu; pistola, fogo e explosão sobre o pneu são testados só no `midsize_sedan`). Única exceção conhecida: `police_helicopter` (tabela acima); modelos sem peça de lanterna ficam em `NO_LAMPS`.

**Pendência:** depois de quebrar todas as peças de lanterna, continuam acesas peças que não têm peça de dano própria e ficam fora das caixas das lanternas: sinaleiras laterais, repetidores, o pisca do retrovisor e o farol de neblina do para-choque em vários carros, as sinaleiras de moto e ônibus, e os indicadores do painel (esses últimos são do painel, não de lanterna). Medido em 2026-11-16 com todas as lanternas quebradas: `compact_hatch` 10 meshes acesos, `scooter` 18, `quad_bike` 19, `armored_truck` 20, `school_bus` 12, `city_bus` 12. Correção: dar peça de dano a cada uma dessas luzes (ou casar por tipo de lâmpada em vez de por caixa).

## Porta aberta: nada atravessando o vão nem pendurado na porta

Corrigido em 2026-11-04 (prints do dono `bugs-1104/03` e `04`: barra na altura da janela atravessando o vão, haste vertical e placa solta embaixo da porta).
O teste da frota agora **reprova**, porta por porta, em toda a frota:

- **faixa atravessando o vão** (vinco, friso, moldura, pintura da carroceria) com a porta aberta. A faixa é cortada nas duas bordas da porta, um plano por
  corte: a faixa desenhada com poucos triângulos longos atravessava a porta inteira num só triângulo, e o corte pelo canto de dois planos errava a borda
  (o friso cromado do `midsize_sedan` ficava inteiro sobre a porta de trás). O forro do vão (`doorEdges`) não passa mais por cima da porta: o vão continua
  até o teto, e a faixa ali era uma barra na altura da janela;
- **peça da carroceria pendurada embaixo da porta**: o corte da zona da porta pegava a caixa de roda e o assoalho atrás da porta de trás (a "placa solta").
  A porta leva a pele e o que está a até 9 cm dela; o que fica mais fundo e olha para baixo ou ao longo do carro volta para a carroceria, no lugar;
- **friso de fechamento (a linha preta entre as portas) indo com a porta**: era a "haste vertical". Fica na carroceria e some enquanto uma das portas
  que ele marca está aberta.

## Furo de bala na lataria: encostado na chapa, pelo calibre (2026-11-28)

Print do dono: furo no carro visto de lado virava lasca preta solta no ar. Causa: a cada `hole` do carro o módulo de veículos pedia o efeito `impact_metal`
sem a normal da chapa, e o efeito deixava uma mancha de 5 cm no mundo virada para +z (fora do painel, a até 2 cm dele, e parada quando a porta abria). Agora
o pedido é `impact_bodywork` (`game-vfx`), com a normal e o caminho da bala: faíscas no reflexo, clarão, lascas de tinta e de chapa pelos pedaços de
detrito da oficina (os mesmos do tiro na parede) e nenhuma marca própria. O furo é só o do carro (`holeDecal`), filho da peça.

- **Forma pelo calibre** (`bulletHoleShape`, `game-vehicles`): 9 mm furo redondo e limpo; fuzil (5.56, 7.62) furo menor com pétalas e anel largo de
  tinta lascada; 12 ga slug e .50 furo grande rasgado; chumbo que para na chapa, só a covinha sem furo; bala de raspão (|cos| < 0,45), risco comprido.
  Sem tabela por arma: vem do diâmetro, da energia e da massa (ou da energia por mm² quando o tiro não traz a massa).
- **Encostado na chapa**: disco a 1 mm, normais em bacia (a luz lê o amassado), `polygonOffset` constante; perto de borda (porta, para-lama) o anel
  encolhe até a borda inteira estar sobre a chapa (`fitMark`).
- Testes: `game-vehicles/tests/hole-shape.test.ts` (calibres da tabela do SDK), `game-vehicles-fleet/tests/bullet-mark-on-skin.test.ts` (6 carros, tiro
  inclinado: o anel fica a no máximo 3,5 mm da pele e a marca olha para a normal da chapa), `game-vfx/tests/vehicle-effects.test.ts` (sem marca própria,
  lascas para fora da chapa, mais e maiores com calibre maior).
- No jogo real: `examples/test-room/car-holes-test.mjs` (sedã: 9 mm, 5.56, escopeta e .50 lado a lado, dois de raspão, vista rasante dos dois lados,
  de perto, no impacto e com a porta aberta); prints `examples/test-room/shots/car-holes-*.png` e `debris-pile-*.png`.
- **Lascas que se tocam** (`game-vfx`, `WorkshopEngine.setDebrisContacts`; a sala liga em `debris-contacts.ts`): os pedaços de detrito da oficina
  (os do efeito de impacto do concreto e os da lata) empilham sobre os que já estão parados e param no corpo do jogador, que os empurra ao andar; parados,
  não custam nada por quadro. Desligado, quicam só no chão como a página da oficina (os goldens dela não mudam). Teste `game-vfx/tests/debris-contacts.test.ts`;
  no jogo, `examples/test-room/debris-pile-test.mjs` (174 pedaços, 20 sobre outros, nenhum dentro do jogador).
- **Som na lata pelo calibre** (`skinHitSound`, módulo de veículos): gravação `metal_thin` (chapa fina) para chumbo, fuzil e pistola, mais alta quanto maior
  o furo; `metal_bullet` para slug e calibre pesado.
- **Pendência:** a lasca do tijolo é outro sistema (partículas `chips` de vida curta, de `vfx.burst`), que só quica no chão e some em 2 a 4 s: não empilha.

## Golpes na lataria e o tiro visto por dentro (2026-11-28)

- **Golpe de mão** (`strikeMarkShape`, `game-vehicles`; dados de energia e raio do golpe do `game-weapons`, linha de contato da família `bat_swing`):
  soco = amassado pequeno e raso; chute = amassado mais fundo, com a tinta trincada em volta; taco e cano = vinco comprido ao longo do cabo; faca = risco que
  mostra o primer; facão = corte até o metal; katana e machado = rasgo na chapa. O risco e o vinco seguem o movimento do golpe (`MOTION_SWEEPS` e `sweepOf`
  do `game-weapons`; `Hit.sweep` e `Hit.contactLength` no contrato). O amassado move os vértices da chapa (`dent-at.ts`), então quem olha de dentro, com a
  porta aberta, vê a mesma deformação.
- **Tiro que atravessa** (`exit-marks.ts`): saída com pétalas viradas para dentro na face interna da chapa, furo no forro da porta e saída do forro do lado
  da cabine. Tudo é filho da porta e vai com ela. O que está além (o banco) recebe o tiro do mundo como peça própria.
- **Testes:** `game-vehicles/tests/strike-shape.test.ts` (armas do SDK) e `game-vehicles-fleet/tests/blows-on-the-skin.test.ts` (sedã: soco e chute afundam
  a chapa no ponto e não a um palmo dele; o vinco do taco é comprido ao longo do golpe; o risco da lâmina fica deitado na chapa ao longo do golpe; o tiro deixa
  saída na face interna e furo e saída no forro). No jogo real, `examples/test-room/car-blows-test.mjs`, com prints em `shots/car-blows-*.png`.
- **Pendência:** a faca de cozinha (`knife`) tem alcance de 0,4 m medido do centro do corpo e não alcança a lateral do carro em pé (o corpo tem 0,3 m
  de raio). A faca tática (0,6 m) alcança. É um dado do arsenal para revisar.

## Porta aberta: nada saindo além da borda da porta

Corrigido em 2026-11-28 (o dono viu as portas "soltas, com formatos e coisas no ar" na sala). A cabine desenha o forro interno da porta **por fileira de
banco**, não por porta: no `compact_hatch` o forro de trás ia de x -1,44 a -0,64 numa porta de -1,19 a -0,53, e abria 25 cm para fora da borda de trás,
uma placa cinza no ar ao lado da porta. Faixa de pintura (táxi, 38 cm), estribo e friso longo (picapes, `light_4x4`) faziam o mesmo. Medido em 23 modelos.

- O que a porta leva e passa das bordas dela ao longo do carro é **cortado nas duas bordas**, como a faixa que atravessava o vão (`fitToDoor` em
  `destructible/visual.ts`, com `cutStripOverDoor`): o pedaço sobre a porta vai com ela, o resto fica na carroceria. Pedaço com menos de 3 cm sobre a porta fica todo na carroceria.
- A moldura escura da janela, acima da linha da porta, não é mais pintada com o cinza do forro: só o painel abaixo da janela é forro.
- O teste da frota (`vehicle-acceptance.test.ts`) agora **reprova** peça da porta, abaixo da janela, que passa mais de 4 cm da pele dela ao longo do carro.
  Antes da correção ele reprovava 23 dos 69 modelos; depois, passa nos 69.

**Vidro da porta mais largo que a porta** (corrigido em 2026-11-28): nos hatches (`boxy_hatch`, `family_hatch`, `rideshare_hatch`, `turbo_hatch`), no `large_suv` e no
`monster_truck`, a janela da porta seguia a coluna de trás e passava até 19 cm da borda de trás da porta (que termina no arco da roda); aberta, a moldura
ficava no ar atrás da porta. Agora a janela é dividida na borda da porta (`doorGlassSplits` e `splitSidePolys`, `game-vehicles/src/door-edges.ts`, as mesmas
bordas que as zonas de dano usam, `carDoorEdges`): a parte sobre a porta vai com ela, o que sobra atrás vira um vidro fixo da carroceria sob uma barra
preta de 4 cm, o canal da janela (ou carroceria, quando sobra menos de 15 cm de largura). A barra é estreita de propósito: fica sobre as caixas dos dois
vidros e colide junto com eles; a de 12 cm caía na caixa do teto e o casco do teto descia até a janela (v8_coupe: +800 bolas no livro K4). Os três
construtores de carro (`kit.car` e os dois da frota) usam a mesma divisão. O teste da frota reprova vidro da porta que passa mais de 4 cm da pele dela:
antes reprovava 6 modelos, depois passa nos 69. Mudam 7 modelos (os 6 e o `v8_coupe`, cuja janela de trás também cruzava a borda); as referências deles
foram regravadas com a aprovação do dono: `golden-door-glass.json` (frota), `exact-fleet.json`, `exact-vehicles-three.json`, `team-golden/lite-door-glass.json`
(`suv` da Frota Leve) e os livros de casco K3/K4, que somados descem em 5 dos 7 e sobem até 0,8% em `large_suv` e `boxy_hatch` (a divisão adaptativa
redistribui os 256 cascos quando entra uma peça de vidro).

**Vão da porta aberta, segunda rodada** (2026-11-28, prints do Anderson no `family_hatch` com a porta de trás aberta):

- *Risco até a roda e tracinhos ao lado do vão*: a linha da porta que os construtores desenham ficava até 9 cm fora da borda onde a porta abre
  (`family_hatch`: 7 cm atrás) e ficava na lataria com a porta aberta. Agora ela é desenhada na borda (`seamOnDoorEdge`, `door-edges.ts`, nos três
  construtores), 4 mm para dentro da porta de que é borda, e some quando ela abre (`isDoorSeam` aceita a linha curta sobre o arco e a que acompanha a curva da lateral).
- *Coluna de trás lisa*: o vidro fixo atrás da porta fica a partir de 12 cm de largura e 0,008 m² (o triângulo do `family_hatch`).
- *Aba clara embaixo da porta*: a porta levava o pedaço da lateral que dobra para baixo do carro e virava uma aba pintada de 20 cm. Agora a pele dela
  termina onde a lateral deixa de ser face (`sideFaceBottom`, `visual.ts`); a soleira fica na carroceria.
- *Placa flutuando no teto*: era o forro de dentro, reto na altura do teto da frente, atravessando o teto que desce até o vidro de trás. Agora ele segue
  o teto (`roofRear` e `roofCrown` em `kit.interior`), numa peça dobrada que não é casco de colisão (`userData.liner`): quem colide ali é o teto
  (o forro reto, sob um teto reto, continua como era).
  O espaço para a cabeça atrás cai onde o forro passava por fora do teto (o `cabin-spaces.json` foi regravado; os 69 seguem dentro da tabela R6).

Mudam 24 modelos; as referências deles e a régua de cascos K3/K4 foram regravadas com a aprovação do dono. Somando os 24, a régua desce
(K4 -1085 bolas, K3 -1445), mas 32 lados sobem no K4 (até 9,3%) e 29 no K3 (até 22%): a divisão adaptativa redistribui os 256 cascos quando
o forro sai deles e entram as peças de vidro novas.

**Vão da porta aberta, terceira rodada** (2026-11-29, mais prints do Anderson no mesmo `family_hatch`):

- *Arco da roda cortado e pneu cortado*: a faixa pintada que contorna o vão descia reta pela borda da porta de trás, por cima do arco e do
  pneu. Agora cada ponto dela que cai sobre a roda ou sobre o forro escuro do arco sobe até onde a lataria começa (`doorEdges`, `visual.ts`),
  e a faixa segue o arco.
- *Pontos pretos na lataria*: a linha da porta era uma barra reta a uma largura fixa do carro; a lateral curva a escondia e só sobravam pedaços.
  Agora ela é um fio sobre a lataria (`doorSeam` nos dois construtores, `userData.doorSeam`), contínuo de cima a baixo, e não é casco de colisão.
- *Barra preta solta no alto do vão*: o canal onde o vidro da porta termina (`userData.doorChannel`) ficava em pé no vão; agora some enquanto a
  porta está aberta (a moldura da própria porta fecha o vidro dela).
- *Topo da porta repartido*: o painel de dentro da porta acompanhava a curva da lataria e cruzava o forro da porta que a cabine desenha, e os
  frisos sobre a porta ganhavam um painel e uma dobra próprios (piscavam). Agora o painel de dentro é o plano reto logo atrás do forro
  (`flat` em `doorShell`, pelo menos `DOOR_SHELL_MIN_DEPTH` atrás da lataria), e a casca fecha só a chapa (`DOOR_SHELL_PANEL`).
- *Friso entrando na lanterna*: o friso do `family_hatch` termina antes da lanterna.

Mudam 14 modelos (a linha da porta); as referências deles foram regravadas. Na régua de cascos, os 14 somam K4 -1206 e K3 -1333; 7 lados
sobem no K4 (o maior, `taxi` de lado, +41, 1,5%) e 6 no K3 (`taxi` de lado, +28, 1,2%), pela redistribuição dos cascos sem a barra reta.

**Frestas, borrachas e acabamentos** (2026-11-29, pedido do Anderson: "pelo menos os traços das portas, meio disfarçado igual as montadoras fazem", "e todas as outras peças que deveriam ter"; e prints `lanterna.png`/`ponto-preto-paralama.png`):

- *Frestas*: portas, tampa traseira, capô e portinhola de combustível têm um fio de 2 mm sobre a lataria, da cor da pintura a 45% (`gapMaterial`
  nos dois construtores, `userData.gap`, fora dos cascos). O capô ganhou o fio em volta dele na carroceria e o vão dele caiu de 22 para 8 mm
  (`gap` em `makeHood`). A portinhola só existe onde o modelo diz onde ela fica (`fuelDoor` no `FleetCarSpec`); por enquanto, o `family_hatch`.
- *Vidros*: a borracha em volta de cada vidro lateral era um tubo preto de 2,2 cm. Agora o vidro fixo tem borracha de 8 mm rente à lataria e o
  da porta tem canaleta de 12 mm (`seal` em `sideWindows`).
- *Risco preto reto*: o canal da divisão do vidro da porta ia do peitoril ao teto; agora cobre só a altura dos vidros dos dois lados (`divisionSpan`).
- *Canto do capô e base do retrovisor*: o acabamento preto sob o para-brisa passava da faixa preta do vidro e ficava como degrau sobre os
  para-lamas; agora para onde o topo da carroceria cai e 2 mm antes da faixa.
- *Bloco preto na frente da roda de trás*: o friso da soleira passou a ser a faixa sobre o painel que a lateral nova do sedã (#647) já desenha.
- As linhas das portas são as da lateral nova (#647, `shutLinePoints`); aqui elas só passam para a cor da fresta.
- Faces sobrepostas (§13): o friso cromado da cintura ficou 4 mm mais saliente que a canaleta nova; nenhum modelo passou do registro.
- Golden da página da garagem: a fresta do capô é o único objeto a mais (um por estado); a página leve grava as chamadas de desenho depois da
  mudança (o `hatch` em alta desenha uma a mais).

Mudam os mesmos 14 modelos; as referências deles foram regravadas. Na régua de cascos os 14 somam K4 -801 e K3 -114; sobem 11 lados no K4 e
17 no K3, quase todos abaixo de 1% (a borracha do vidro, mais fina, deixa o casco um pouco mais à frente do desenho). Os maiores: `turbo_hatch`
embaixo K4 +141 (2,4%) e K3 +112 (2,8%), e `classic_six_sedan` em cima K3 +10 (3,6% de 278).

## Folha traseira: porta-malas, tampa do hatch e tampa da caçamba (2026-12-01)

Revisão pedida pelo dono (abrir e fechar porta-malas e tampas em todos os casos). Quatro defeitos, uma causa: a folha traseira era a **caixa da zona de
dano** do `lid`, que existe para o mapa de dano (começa 15 cm atrás da traseira, vai 22 cm acima da linha de cintura e pega quase a largura toda do carro),
e não o que o modelo desenha.

- **caixa do porta-malas saindo do carro** (24 modelos): o forro (`buildTrunkBay`) era construído do tamanho da caixa da zona, 10 cm atrás do para-choque e
  acima do deck. Agora o espaço é medido na lataria fechada (`bayOf` em `destructible/lid-opening.ts`): atrás da pele traseira, sob o deck, entre as
  laterais e as rodas; onde o veículo não cobre um canto (a cauda afilada do helicóptero), não há forro;
- **tampa do sedã no ar e levando o topo dos para-lamas**: a dobradiça ficava no canto de cima da caixa (17 cm sobre o deck no sedã, até 90 cm no SUV) e o
  corte era a caixa. Agora o corte é a linha da tampa que o modelo desenha (`K.lid` grava `VehicleMeta.lidSeam`) e a dobradiça fica no deck, na borda da
  frente dessa linha;
- **hatch e SUV abrindo só a chapa de baixo, com o vidro traseiro parado no ar**: um vidro traseiro que desce até a traseira está sobre uma tampa. A folha
  é a chapa entre os montantes da linha, o vidro e a moldura dele (pelo contorno do vidro, os montantes ao lado ficam na carroceria), com a dobradiça no
  teto. O forro vai do piso ao peitoril, até o encosto do banco de trás (`VehicleContext.seats`);
- **caçamba da picape subindo como tampa de porta-malas** (o piso da caçamba levantava 1 m, com um forro preto dentro): a zona `cargo_bed` tem
  `hinge: 'down'`, que a camada antiga (`lidHang`) respeitava e a nova não (§7, camada nova). A folha é a parede de trás da caçamba, com a dobradiça no
  piso, e baixa até ficar nivelada; o piso e as laterais ficam.

Testes: `packages/game-vehicles/tests/lid-opening.test.ts` (o cálculo, sem three.js) e `packages/game-vehicles-fleet/tests/rear-openings.test.ts`, que
passa por **todo veículo da frota** sem citar nenhum: nada do que a abertura mostra fica fora da lataria fechada, a dobradiça está na carroceria (a menos
de 10 cm de uma superfície), folha com dobradiça embaixo baixa e as outras sobem, e vidro que está sobre a folha vai com ela. No código antigo reprova 26
dos 69 veículos; no novo passam os 69. `openings.test.ts` deixou de exigir a dobradiça no canto da caixa da zona.

Prints na sala (página de veículos, `open_trunk`): sedã, hatch, SUV e picape de quatro ângulos, antes e depois, em `revisao-carro/` dos arquivos do projeto.

## Vidro quebrado: o efeito é do vidro do carro, não de vitrine (2026-12-01)

Um tiro no para-brisa espalhava 75 cacos azulados de 5 a 18 cm em volta do carro, com o para-brisa ainda inteiro no lugar; no vidro da porta o mesmo
estouro tocava duas vezes. Causa: o módulo do veículo (`test-area/module.ts`) pedia `glass_burst`, a receita da **vitrine** (vidro recozido), para todo
evento `hole` e `fracture` de vidro. Um carro não tem vidro recozido: o para-brisa é laminado (trinca e fica na moldura, preso pelo filme) e os outros
vidros são temperados (a folha inteira vira grãos de poucos milímetros, que o próprio veículo já solta e deixa no chão).

O pedido agora é por tipo de vidro e um por vidro (`glassEffectsOf`): `vehicle_glass_chip` no ponto do tiro num laminado (pó e grãos de até 4 mm, ao
longo da normal) e `vehicle_glass_shatter` quando um temperado se desfaz (brilhos e pó, sem caco: os grãos são do veículo). As duas receitas moram em
`game-vfx` (`effects/vehicles/game-effects.ts`). O que é vidro vem do modelo de peças (`paneIdsOf`: material vidro com o papel de vidro),
nunca do nome da peça: a lente de um farol e uma peça chamada `window_switch` não são vidros de janela. Testes: `game-vehicles-three/tests/glass-effect.test.ts`
(com os eventos reais de um tiro em **cada vidro dos 69 veículos**, blindados incluídos: laminado pede a lasca, temperado pede o estilhaço, uma vez) e `game-vfx/tests/vehicle-effects.test.ts` (nenhum pedaço maior que 5 mm). Print na sala: `revisao-carro/` dos arquivos
do projeto (`antes-vidro-cacos-de-vitrine.png`, `depois-vidro-parabrisa-sem-cacos-de-vitrine.png`).

## Porta aberta depois de quebrar o vidro: pontas de chapa no vão (2026-12-01)

Atirando no vidro de uma porta e abrindo a porta depois, sobravam pontas de chapa da cor do carro no pé da coluna, a moldura do vidro ficava parada no ar
e, na ambulância, dois grãos de vidro caídos no banco giravam junto com a porta. Com o vidro inteiro a mesma porta abria certo. Causa: a porta só é
recortada da carroceria na primeira vez que abre (`takeSkin`, `destructible/visual.ts`), e o recorte **lia o vidro naquela hora** (`windowsOver`, que
só enxerga vidro visível). Vidro quebrado está escondido, então a porta "não tinha vidro": o recorte parava no topo da zona de dano em vez da linha
do vidro, uma faixa da pele da porta ficava na carroceria e a moldura e as borrachas do vidro não iam com a porta. O que uma folha é (onde é
recortada, o que carrega) é um fato do modelo e não muda com o dano.

Agora os vidros de cada porta, o vidro traseiro e as caixas deles são lidos uma vez, no veículo inteiro, quando a camada visual nasce (`leafGlass`,
`leafGlassBox`, `paneBox`), e o recorte, as molduras e as faixas ao longo da lateral usam esses. Da mesma causa: peça da cabine (`userData.cabin`) e
os grãos de vidro que caem no banco (agora marcados como da cabine em `glass-damage.ts`) nunca são seguidores de porta, pele de porta nem faixa da
lateral (`followersIn`, `doorTrimIn`, `framesAround`, `cutStripsAcross`, `cutPanel`).

Teste: `game-vehicles-fleet/tests/leaf-after-glass.test.ts`, nos 69 veículos: monta dois iguais, quebra todos os vidros de um, abre portas e tampa
nos dois (`open_doors`, `open_trunk`) e exige a mesma chapa na carroceria e em cada folha, triângulo por triângulo. **No código antigo falha em 26
dos 69.** Print na sala: `revisao-carro/antes-porta-apos-vidro-quebrado.png` e `depois-porta-apos-vidro-quebrado.png`.

Verificação genérica, para o mesmo defeito por outro caminho: `game-vehicles-fleet/tests/leaf-after-damage.test.ts` faz três danos em cada porta dos
69 veículos antes de abrir (dois tiros de 9 mm, um golpe de 900 J que amassa, todos os vidros quebrados) e lança uma grade de raios pelo vão, do pé
da porta até 10 cm acima da zona: nenhum raio pode achar chapa mais perto do que acha no mesmo veículo aberto limpo. No código antigo reprova 24
veículos (a faixa de pele que sobrava na linha do vidro); hoje passa nos 69 para os três danos.

## Interior: banco, painel e volante são peças (2026-12-01)

Um tiro num banco não acontecia: o raio do tiro (`surfaceRay`) chegava na malha do banco e, como nenhuma peça do modelo era o banco, procurava a caixa
de lataria a 8 cm do ponto. Num carro não achava nenhuma e o tiro atravessava o banco sem evento, sem marca e sem perder energia; no ônibus achava a
lateral e o banco respondia como **aço** (`body_left`: furo de chapa, faísca, som de lata). O painel e o volante tinham o mesmo defeito. Causa: o modelo
de peças (`destructible/model.ts`) não tinha o interior, só zonas de lataria, vidros, lâmpadas e mecânica.

Agora os construtores do interior marcam o que desenham (`cabin-part.ts`: `userData.cabin` em `kit.seat`, `kit.dashboard`, `kit.steeringWheel`,
`kit.yoke` e no console) e o modelo cria uma peça por tipo com a caixa dessas malhas: `seats` (material `fabric`) e `dashboard` (`plastic`). O raio
responde com a peça da malha atingida; um ponto sem peça nomeada continua indo para a lataria (a caixa dos bancos é a cabine inteira, então ela só
responde pela malha desenhada). Num banco a bala passa quase inteira (40 J de 500 num 9 mm), deixa o furo com a espuma à mostra, sem faísca e sem som
de chapa (`cabinIdsOf` no módulo). No caminho apareceu outro defeito da mesma causa: a tela do painel do ônibus urbano, por estar a menos de 45 cm do
nariz, era contada como **farol** (`lamp_front_2`); peça de cabine nunca é lâmpada da carroceria (`stray-lamps.ts`).

Teste: `game-vehicles-fleet/tests/cabin-furniture.test.ts`, nos 69 veículos: raios nas seis direções contra cada malha do interior respondem com a peça
do interior, e o 9 mm no banco fura, não amassa, não ricocheteia e segue com mais de 80% da energia. No código antigo falha em todos os veículos com
banco. Os goldens exatos (`exact-vehicles.json`, `exact-fleet.json`) foram regravados: o desenho é o mesmo (mesmo número de objetos), mudou a marca
`userData.cabin` nas malhas do interior. Na sala (4280), o 9 mm atravessa a porta do sedã, fura o banco (`hole:seats`, 40 J a menos) e para amassando a porta do outro lado; o tiro pelo para-brisa responde `hole:dashboard`. Print: `revisao-carro/depois-interior-banco-furado.png`. Pendente: o estofado ainda não pega fogo (falta o ponto de ignição do tecido no modelo).

## Motorista: entrar, sentar, dirigir e sair com o corpo (2026-12-01)

Antes, "dirigir" na pista de provas só pulava a câmera para dentro: não havia corpo no banco, as mãos não iam ao volante, a porta não abria e a troca de
marcha não tinha gesto. Tranca, chave, ligação direta, alarme e câmbio (manual e automático) já existiam em `game-vehicles-driving`, só pelo teclado.

O que cada pacote dono faz agora:

- **`game-vehicles`**: o volante gira sobre a própria coluna (`userData.steeringWheel`, raio do aro), a alavanca do console é um grupo que inclina pela
  marcha (`userData.gearLever`), o assento registra o encosto (`SeatSpace.recline`) e toda porta tem o ponto onde a mão pega por fora
  (`vehicle.userData.doorGrips`), com maçaneta desenhada ou não: na borda livre, na pele, na altura das maçanetas da frota (0,84 da altura da porta).
- **`game-vehicles-three`** (`driverStation`): o banco do motorista como assento da sala (o mesmo caminho de toda cadeira, §17), a maçaneta e a dobradiça da
  porta dele, o puxador de dentro, os pontos do aro para as duas mãos, o pomo da alavanca e a posição da alavanca por marcha (`leverGate`: duplo H no manual,
  fila R N D no automático).
- **`game-player`** (o tempo e as fases, §18): `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao contrário; porta trancada
  só balança; sem lugar para levantar a porta volta a fechar) e `createDrivingHands` (as mãos giram com o aro, a que desce solta primeiro e pega de novo
  adiante, nunca as duas soltas; na troca a mão do lado da alavanca vai ao pomo, move a alavanca e volta).
- **`game-test-room`**: o assento que anda leva o corpo sentado (posição, altura e direção), o corpo reclina com o encosto (`ItemSeat.recline`),
  `HostSeatState.progress` diz quanto do sentar já foi, `HostReach.walkSeconds`/`onMiss` (a mão que não chega não agarra de longe) e, fora da arena, o
  corpo levanta onde nada o impede (a pista de provas fica fora da arena e a sala recusava todo lugar de saída).

Causas achadas no caminho: a cabeça passava do teto porque o corpo sentava reto e sobre a espuma cheia (agora reclina com o encosto desenhado e afunda
4 cm); 4 carros (`taxi`, `electric_hatch`, `light_4x4`, `classic_six_sedan`) não tinham maçaneta reconhecida na porta do motorista, e o ponto de pega passou
a vir da porta, não do desenho da maçaneta; numa curva rápida as duas mãos soltavam o aro juntas (o teste achou), agora alternam.

Testes: `game-player/tests/vehicle-boarding.test.ts` (9) e `driving-hands.test.ts` (5); `game-vehicles-three/tests/driver-station.test.ts` (os 69
veículos: aro ao alcance das duas mãos, a mão acompanha o giro, maçaneta do lado do banco e por fora, puxador ao alcance e girando com a porta, pomo na
outra mão, alavanca inclinando por marcha); `game-test-room/tests/seating.test.ts` (assento que anda, encosto, progresso).

| Pendência | Onde |
|---|---|
| 13 veículos com volante sem alavanca desenhada (caminhões, ônibus, vans, fusca, 4x4): a mão não sai do aro na troca | `game-vehicles` (interior de cada família) |
| Opção de interação pelo menu da sala (entrar, sair, trancar, destrancar, alarme); hoje é o botão Dirigir e as teclas da pista de provas | `game-vehicles-three/test-area` |
| De longe ou do outro lado do carro o botão Dirigir ainda põe o corpo direto no banco (sem caminho em volta do carro) | `game-test-room` (`reachFor`) |
| Moto, barco e aeronave: senta e sai, sem gesto próprio no guidão ou no manche | `driverStation` |

## Porta quebrada por explosão continua levando tiro (2026-12-14)

Relato do dono: o tiro do M32 na porta do carro parece atravessar a porta. Medido na sala (`game-vehicles-three`): o primeiro tiro estoura na porta em toda
a frota; a explosão quebra a porta (`fracture`), e o segundo e o terceiro tiro passavam por ela e estouravam na porta do outro lado ou no chão 20 m depois
do carro, com a porta ainda desenhada no lugar. Causa: o `surfaceRay` do veículo (`game-vehicles/src/destructible/impl.ts`) pulava toda superfície de
peça já perdida (`p.lost`) e só lia o que está debaixo do nó do veículo. Desde o PR #845 a pele da porta só sai da carroceria alguns passos depois da
explosão (fila de consequências e corte no worker), e depois vira uma peça solta que o motor segura parada no vão; nos dois estados ela é desenhada e
nenhum raio a encontrava. Correção: o raio responde pelo que está desenhado, peça perdida também (a peça inteira primeiro), e lê as peças que saíram do
veículo (`VehicleVisuals.thrown`) onde estiverem. Vale para tiro, granada, foguete e toda peça arremessada (porta, tampa, capô, roda, retrovisor).

Testes: `game-vehicles-fleet/tests/broken-door-rays.test.ts` (frota inteira, 26 modelos com porta reprovam no código antigo) e
`game-vehicles-three/tests/launcher-at-doors.test.ts` (M32 na sala, três tiros por porta em 7 tipos de veículo; 38 tiros reprovavam no código antigo).

| Pendência | Onde |
|---|---|
| A porta arrancada pela explosão fica parada no vão (antes do #845 ela caía para fora do carro) | `game-vehicles-three/src/crash-parts.ts`, corpo da peça solta |
| Uma peça solta longe de todas as caixas das peças do veículo só é lida se o raio passar por alguma caixa do veículo (o mundo filtra pelas caixas antes de perguntar ao `surfaceRay`) | `game-destruction`, `implBoxesOf` |

## Fumaça do motor presa pelo capô (2026-12-01)

Com o capô fechado, a fumaça e o vapor do motor avariado atravessavam a chapa. Causa: a fonte nascia acima da tampa (o ponto do motor mais uma altura
fixa) e o cofre do motor não existia para os efeitos do host, só a cabine. Agora o cofre é um espaço fechado igual à cabine (`bayEnclosure`,
`trackBayEnclosure`, declarado como `<id>/bay` pelo `cabin-smoke` de `game-vehicles-three`): com a tampa fechada a fumaça nasce embaixo dela
(`underLid`) e só sai pelas frestas de verdade (grade junto ao para-brisa, frestas dos para-lamas e grade da frente, cada uma com a sua vazão); com a
tampa aberta ou arrancada o topo inteiro abre e ela sobe direto. Vale para a frota inteira (lê o `meta.bay` que o kit já gravava).

A chama do motor tinha duas causas a mais, achadas no print da sala: nascia no tamanho cheio com o meio embaixo da tampa e a metade de cima para
fora (agora nasce inteira embaixo e não é maior que o cofre), e a abertura da grade da frente subia até a tampa (agora é só a metade de baixo da
parede da frente).

Testes: `game-vehicles/tests/bay-smoke.test.ts` (4, reprovam no código antigo) e `game-vehicles-three/tests/vehicles-area.test.ts` (o cofre declarado
junto com a cabine). Prints da sala (sedã, motor em chamas): capô fechado, a fumaça sai pela grade junto ao para-brisa; capô aberto, sobe direto.

| Pendência | Onde |
|---|---|
| O que sai pela grade da frente sobe rente ao bico do capô. Medido em 2026-12-01: a caixa do cofre fica abaixo da chapa do capô em todo o comprimento, então não é a caixa que deixa passar | conferir no print depois da regra da chama (`game-vfx`) |

## Carro parado custa zero e a carcaça queimada apaga (2026-12-01)

O teste de custo por componente (`tools/cleanup-check/tests/frame-cost.test.ts`) achou que todo carro parado pedia raios e gerava lixo a cada quadro, e
que a carcaça queimada queimava para sempre. Causas, todas em `game-vehicles`:

- o escapamento soltava fumaça com o motor desligado, e cada baforada pedia um raio do ar ao mundo: `engineRunning` no contexto (o kit monta o
  veículo em marcha lenta, `createVehicleDestructible` o estaciona, quem dirige liga);
- `update` recalculava o estado mecânico, criava uma lista de eventos nova e andava por todas as peças a cada quadro: agora guarda o estado até uma
  peça mudar, devolve a mesma lista vazia e só chama o fogo quando há peça quente ou vazando;
- o raio do carro refazia a lista de malhas a cada raio (`surface-snapshot`), e a fumaça da cabine e a cobertura de chuva refaziam a conta com o
  carro parado: agora só quando o carro se move ou uma peça muda;
- o raio curto (o passo de uma baforada) testava os triângulos ao longo da linha inteira em que está, não só do trecho que anda (`tri-index`): agora a
  caixa em que o raio só entra depois do `far` não é lida, com o mesmo resultado do three.js;
- os três emissores da carcaça queimada não tinham fim. Decisão do dono: o fogo queima e apaga. `SHELL_FIRE`: cabine 150 s, motor 180 s, fumaça
  300 s, baixando nos últimos 30 s (`burnShare`); depois a carcaça não emite nada.

Medido no livro de custo (`frame-cost.json`, KB por 120 quadros no Node 22): hatch 113 para 6,7; sedã para 5,4; picape para 0; carcaça do hatch 568
para 188 enquanto queima, e de 137 para 19 triângulos testados por quadro (sedã 104 para 10). O que sobra no carro parado é da sala (pé e obstáculo do jogador perto do carro), não do veículo.

Testes: `game-vehicles/tests/parked-cost.test.ts` (5), `shell-fire.test.ts` (3) e `tri-index.test.ts` (raio curto igual ao three.js, com menos triângulos).

## Fogo e fumaça dentro da cabine (2026-12-01)

O banco em chamas mostrava a chama acima do teto e a fumaça passando pelo para-brisa. Causas achadas, cada uma no pacote dono:

- **o estofamento não pegava fogo** (`game-vehicles`, `cabin-part.ts`): banco e painel não tinham temperatura de ignição, então a cabine só queimava
  na carcaça já destruída. Agora `CABIN_PARTS` dá a de cada um (tecido 230 °C, plástico 400 °C) e a parte da massa que é combustível;
- **a chama não era segurada por nenhum espaço fechado** (`game-vfx`): os sprites aditivos (a chama do veículo é `particle_glow`, e o tipo fixo
  `fire`) ficavam fora da regra dos espaços fechados, que só valia para fumaça, poeira e vapor. Chama é gás queimando: agora é carregada pelo ar como a
  fumaça (`SpritePool` sem a exceção, `fire` com `carried`); brasa e gota, que caem, continuam de fora;
- **dentro do espaço o efeito era segurado pelo centro** (`game-vfx`, `enclosures.ts`): uma baforada grande encostada no teto passava metade para
  fora. Agora quem está dentro fica a meio tamanho da parede fechada (`ConfineMove.inner`), sai livre por abertura inteira (porta aberta, vidro
  quebrado, capô aberto) e, por fresta com vazão, quando sai já aparece do lado de fora.

- **a cabine era uma caixa reta na altura do ponto mais alto do teto** (`game-contracts`, `game-vfx`, `game-vehicles`): o teto desce para o
  para-brisa e para o vidro traseiro, então junto aos vidros a caixa ficava até 35 cm acima da chapa (medido no sedã) e o que estava dentro aparecia
  por cima. O espaço fechado ganhou a linha do teto (`Enclosure.ceiling`: alturas ao longo do comprimento), lida uma vez do corpo desenhado
  (`roofLine`, `destructible/roof-line.ts`: a superfície mais alta em cada ponto, sem contar o que fica em cima do teto, como o giroflex, menos a
  espessura da chapa). O que está na caixa acima da linha é ar de fora e passa livre por cima do vidro. O cofre do motor não precisou: medido, a
  caixa dele fica abaixo do capô em todo o comprimento.

Testes: `game-vehicles/tests/upholstery-fire.test.ts` (3), `game-vfx/tests/enclosures.test.ts` (folga de dentro, saída por abertura e por fresta, chama
do Workshop inteira embaixo do teto, fogo dos tipos fixos preso na cabine, teto inclinado) e `game-vehicles-fleet/tests/roof-line.test.ts` (linha do
teto abaixo da chapa em três carros, giroflex não conta), todos reprovando no código antigo. Prints da sala: banco em chamas com o
carro fechado e com as portas abertas.

## Comandos do motorista: a mão vai ao comando (2026-12-01)

Levantamento do que o SDK já tinha (`game-vehicles-driving`, `game-vehicles-three`): lanterna, farol baixo e alto com luz projetada (`createVehicleLamps`),
lampejo, neblina, setas e pisca-alerta, limpador em três velocidades com a palheta varrendo e esguicho, buzina por categoria, rádio com fontes e
faixas, sirene contínua e rápida e giroflex nas viaturas. Tudo respondia ao teclado na hora, sem o corpo se mexer (§18). Faltavam o gesto e o rádio de
comunicação.

- `game-player` (`driving-hands.ts`): `work(mão, comando, segurado?, lugar?)`. A mão sai do aro, chega ao comando em 0,2 s, o comando responde quando
  ela chega (`update` devolve qual) e ela volta. Uma mão sempre fica no volante. Toques seguidos esperam a vez (até 4) e, no mesmo lugar, a mão fica e
  clica de novo. Comando segurado (buzina, lampejo, esguicho, falar no rádio) mantém a mão nele enquanto a tecla está apertada.
- `game-vehicles-three` (`driver-station.ts`): `controlPlaceOf`, `controlGrip`, `controlHand`. Buzina no miolo do volante, alavanca do lado da porta
  (luzes, alto, lampejo, neblina, setas), alavanca do outro lado (limpador, esguicho) e painel (rádio, pisca-alerta, sirene, giroflex, rádio de
  comunicação, ar, desembaçador, luz interna). Vale para os 69 veículos (teste da frota).
- `game-vehicles-driving` (`controls.ts`): rádio de comunicação. Comando `comm` (`[`) liga o aparelho e `talk` (`\`, segurado) transmite; evento
  `transmit`; `commRadio` (padrão: viaturas) e recusa `no_comm_radio`. Sons novos em `game-audio`: `comm_key` (clique do botão) e `comm_squelch`
  (cauda de chiado e bipe ao soltar).

Custo: a chama agora pergunta ao mundo sólido a cada passo, como a fumaça (é o que a segura na parede). Na carcaça queimada isso subiu os raios por
quadro enquanto ela queima (sedã 126,2 para 129,4; hatch 133,2 para 133,5 no `frame-cost.json`), dentro da decisão do dono de aceitar o custo maior
da carcaça enquanto queima.

Testes: `game-player/tests/driving-hands.test.ts` (8), `game-vehicles-three/tests/driver-station.test.ts` (lugares nos 69 veículos) e
`proving-area.test.ts` (o farol só acende quando a mão chega; sirene e rádio de comunicação na viatura), `game-vehicles-driving/tests/phase5.test.ts`.

| Pendência | Onde |
|---|---|
| O feixe do farol quase não clareia o asfalto na sala: os dois focos existem em cada nível (baixo 2,4 a 32 m, alto 3,6 a 70 m, conferido na cena), mas com a sala escurecida para o print o chão ganhou 0,2 em 255. A sala não tem noite nem exposição de noite, então não dá para calibrar o feixe por print sem inventar número | noite e exposição no host (`game-weather-three`, `game-render-three`) e depois `LAMP_RULES` (`game-vehicles-three`) |
| O microfone do rádio de comunicação não é uma peça: a mão aperta o botão no painel em vez de levar o microfone à boca | `game-vehicles` (interior das viaturas) |
| Os comandos não são peças desenhadas uma a uma (botão do rádio, chave do pisca-alerta): a mão vai ao lugar certo do painel, não a um botão modelado | `game-vehicles` (painel) |

## Vidro embaçado por dentro

Desde 2026-11-05: `createWindshieldMist` (`game-vehicles-three`) põe uma película clara em cada vidro do `context.glass`, **filha do próprio vidro** (desce com a
janela, vai com a porta) e na geometria dele. A película não tem `raycast`: tiro, golpe e a mira passam para o vidro de baixo, e o vidro continua respondendo
como vidro. Ela não escreve profundidade e sai no `dispose` com o material dela; a geometria é do vidro e fica. Vidro quebrado leva a película junto.

## Modelos que passam no teste automático (62)

`adventure_bike`, `ambulance`, `amphibian_turboprop`, `apc_6x6`, `armored_car_6x6`, `attack_helicopter`, `beetle`, `bicycle`, `box_truck`, `boxy_hatch`, `cargo_van`, `city_bus`, `classic_six_sedan`, `commuter_motorcycle`, `compact_hatch`, `compact_pickup`, `compact_suv`, `crop_duster`, `crossover_pickup`, `cruiser`, `delivery_bike`, `electric_hatch`, `entry_hatch`, `family_hatch`, `highway_police_bike`, `highway_police_sedan`, `hybrid_suv`, `jet_ski`, `large_suv`, `light_4x4`, `light_attack_turboprop`, `light_jet`, `midsize_pickup`, `midsize_sedan`, `monster_truck`, `naked_bike`, `patrol_boat`, `piston_helicopter`, `police_helicopter`, `police_sedan`, `quad_bike`, `regional_turboprop`, `rescue_dinghy`, `rescue_helicopter`, `rideshare_hatch`, `river_skiff`, `sailboat`, `school_bus`, `scooter`, `speedboat`, `sport_bike`, `step_through_scooter`, `tandem_trainer`, `tanker_truck`, `taxi`, `trail_bike`, `trainer_helicopter`, `transport_helicopter`, `troop_truck`, `turbine_helicopter`, `turbo_hatch`, `v8_coupe`

Só o `midsize_sedan` foi visto no jogo real até agora (sala de testes, `?scene=doors`).

## `midsize_sedan` nos 21 critérios

| # | Critério | Situação |
|---|---|---|
| 1 | Material e massa | Parcial: peças com material; porta com 8 a 12 kg, leve para uma porta real |
| 2 | Tiro | Testado no jogo: ponto, peça e calibre certos; impulso no carro não verificado |
| 5 | Destruição no padrão da latinha | Parcial: furo e trinca no ponto; deformação e vazamento não revistos |
| 7 | Usar (abrir porta) | Testado no jogo: porta com borda, soleira, vidro, borracha e espelho; a base preta do espelho ainda fica no corpo |
| 18 | Desgaste visual | Furo fica e acompanha a porta |
| 3, 4, 6, 8 a 17, 19 a 21 | Demais critérios | Não verificados nesta rodada |

## Aceitação com o motor e os cascos (spec 008, T6.12, 2026-11-26)

A mesma aceitação da frota roda com o motor físico e os cascos convexos no lugar: `pnpm --filter @adatechnology/game-vehicles-fleet test` passa inteira (42 arquivos, 1 478 testes) e nenhum golden da geometria intacta mudou. O que cada parte cobre: tiro no desenhado (`surface-ray-exact`, `vehicle-acceptance`); marca na peça e junto dela quando a porta gira (`vehicle-acceptance`, `fragments-on-the-car`); todo vidro é peça de vidro (`vehicle-acceptance`); cascos K1 a K7 nos 69 modelos (`game-vehicles-three/tests/vehicle-hulls.test.ts`); peças que soltam como corpos e memória em ciclo (`crash-parts.test.ts`). A sonda de memória do carro que bate (`LEAK_PHASE=vehicle node examples/test-room/leak.mjs`) está escrita e **não foi rodada**: fica para a T8.5.

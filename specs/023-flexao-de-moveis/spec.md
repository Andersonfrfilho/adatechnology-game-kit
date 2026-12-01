# 023 — Flexão de móveis: o móvel cede como o material e a construção dele mandam

**Dono:** Anderson · **Aberta em:** 2026-11-30 · **Regras:** CLAUDE.md §1 (SDK primeiro), §6 (21 critérios), §10 (tudo tipado), §11 (estrutura real),
§12 (objetos quebrados), §15 (quadro), §16 (causa raiz, nunca remendo)

## Problema

Na sala de teste (4280) o dono quebrou a tiro o pé de trás da mesa de testes (`gourmet_table_small`, 4,4 × 0,9 × 0,78 m) e a mesa ficou em pé, plana, sobre três
pés. A pergunta dele: "se eu removo o pé de uma mesa, quando ela vai ficar em pé?".

**Causa raiz.** O kit trata o móvel como corpo perfeitamente rígido. Uma mesa rígida sobre três pés tem o centro de massa exatamente em cima da linha entre dois
deles: equilíbrio indiferente. Para decidir, `loosenIfFootless` (`game-destruction-three/src/renderer.ts`) usava dois números sem fonte: `STAND_LEAN = 0.1` (o quanto
o centro precisa estar para dentro) e `EDGE_NUDGE = 1` rad/s (um empurrão para começar a queda). O empurrão é um substituto do que acontece de verdade, e erra nos
dois sentidos: dá 1 rad/s a qualquer mesa, curta ou comprida, e não desloca o peso. No mundo real o tampo torce, o canto sem pé desce centímetros, o peso anda para
o lado do vão e a estrutura solta de uma vez a energia elástica que o pé segurava. É isso que derruba (ou não) a mesa.

## O que muda

1. **Dados do material** (`game-destruction/src/data/materials.json`, `MaterialDef.elastic`): módulo de elasticidade ao longo e através da fibra e módulo de
   cisalhamento (tabela 1). Material sem esses dados não entra na conta (ver "Dívida declarada").
2. **Kernel puro** `assemblyFlex` (`game-destruction/src/assembly-flex.ts`): monta o pórtico do móvel a partir das peças e juntas do spec e resolve o equilíbrio
   duas vezes, com as peças que acabaram de sair e sem elas. Devolve para onde o centro de massa foi (`shift`), a energia elástica solta (`released`) e o giro que
   essa energia começa em torno da aresta dos pés (`spin`, com `energy` e `barrier`).
3. **Mundo** (`DestructionWorld.assemblyFlex(id, { lost, loads })`): entrega ao kernel as peças do grupo que ficou, as juntas fechadas e o que saiu agora.
4. **Renderer** (`loosenIfFootless`): móvel que perde um pé vira corpo com o centro de massa onde a flecha o pôs (`PieceBody.massShift`, que o adaptador Jolt aplica
   com `setMassProperties`) e com o giro calculado (`PieceSystem.ruleTurn`, regra `frameRelease` no livro de energia). O motor decide se cai. O que está em cima da
   mesa entra na conta como carga. `STAND_LEAN` e `EDGE_NUDGE` deixam de decidir esse caso.

5. **Segunda causa, achada no caminho** (`engine-pieces.ts`): uma queda que começa devagar era posta para dormir. O motor dorme o corpo que passa 0,5 s abaixo de
   0,08 m/s, e o kit o que passa 0,5 s abaixo de 0,12 m/s e 0,45 rad/s. Uma mesa que começa a tombar pelo peso de uma caixa leva mais de um segundo para passar
   disso, e parava inclinada 0,9°, no ar. Agora o corpo que ganhou velocidade em todos os passos por 0,25 s (`GAINING_SECONDS`, metade do tempo de dormir;
   `PieceBody.gaining`) não está em repouso e não dorme.

Não há empurrão, flag nem número por móvel: a mesma conta vale para toda peça de `kind: 'furniture'` cujos materiais tenham dados elásticos.

## Modelo

- **Peça = viga de Euler-Bernoulli** ao longo do lado mais comprido, seção pelos outros dois lados. Flexão com E ao longo da fibra, torção com G e a constante de
  torção do retângulo J = b t³ (1/3 − 0,21 t/b (1 − t⁴/12b⁴)) (Roark, *Formulas for Stress and Strain*, tabela 10.1; Timoshenko e Goodier, *Theory of Elasticity*,
  §109). Seis graus de liberdade por nó; elementos cúbicos (exatos para carga nos nós).
- **Junta = molas no lugar de cada fixador** (tabela 2). Rigidez lateral K_ser e axial K_ax de cada parafuso; a rigidez de giro sai de K_ax vezes o quadrado da
  distância até a borda comprimida (alavanca). Quantos fixadores cabem numa face segue as distâncias mínimas da norma (tabela 3). `glue`, `weld`, `fused`,
  `mortar` e `rebar` são rígidas. `hinge`, `slide`, `clip`, `tie`, `stem` e `resting` não seguram momento: o que elas prendem entra só como peso.
- **Pés**: os cantos de baixo das peças que tocam o chão. Só empurram (apoio unilateral, resolvido por conjunto ativo). Seguram de lado por atrito até μ·R; passou
  disso, o pé desliza (tabela 4).
- **Peso**: massa de cada peça repartida nos nós dela; viga esbelta deitada é cortada em pelo menos 4 trechos para a carga ficar distribuída. Cargas (`loads`) entram
  como massa no nó mais próximo.
- **Perda de apoio**: Δ = deslocamento sem a peça − deslocamento com ela. Energia solta = ½ Δᵀ K Δ. A estrutura passa pela forma nova com essa energia como
  velocidade (cada ponto ao longo do próprio deslocamento); a parte desse movimento que é o corpo inteiro girando em torno de uma aresta do polígono dos pés é
  ω = L/I (momento angular sobre momento de inércia em torno da aresta). A aresta escolhida é a de maior (energia do giro − barreira), barreira = m g (√(h² + d²) − h),
  o que custa levar o centro de massa por cima da aresta.

## Tabela 1 — Rigidez dos materiais

| Material do kit | E ao longo (GPa) | E através (GPa) | G (GPa) | Fonte |
|---|---|---|---|---|
| `wood_hard` | 12 | 1,42 | 1,02 | Wood Handbook (FPL-GTR-190), tabela 5-3a: carvalho vermelho, MOE 12,5 GPa a 12% de umidade (o kit já usava 12 em `bending.elasticGPa`); tabela 5-1: E_T/E_L 0,082, E_R/E_L 0,154 (média 0,118), G_LR/E_L 0,089, G_LT/E_L 0,081 (média 0,085) |
| `wood_soft` | 12,3 | 1,17 | 1,0 | Wood Handbook, tabela 5-3a: pinus loblolly, MOE 12,3 GPa; tabela 5-1: 0,078 e 0,113 (média 0,095), 0,082 e 0,081 (média 0,081) |
| `steel`, `spring_steel` | 200 | — | 77 | ANSI/AISC 360-16: E = 200 GPa, G = 77,2 GPa |
| `aluminium` | 69 | — | 26 | Aluminum Design Manual (Aluminum Association): E = 69,6 GPa, G = 26 GPa |
| `glass`, `tempered_glass` | 70 | — | 29 | EN 572-1: E = 70 GPa, ν = 0,2; G = E / 2(1 + ν) |
| `mdf` | 3,0 | — | 0,8 | EN 12369-1:2001, MDF.LA de mais de 12 a 19 mm (a chapa de móvel): E_m médio 3000 MPa, G_v médio 800 MPa, como transcritos em Swedish Wood, *Design of timber structures*, vol. 2 (2022), tabela 3.8. Confere com o Wood Handbook, tabela 12-1: MOE do MDF 3,59 GPa |
| `plywood` | 6,96 | — | 0,44 | Wood Handbook (FPL-GTR-190), tabela 12-1: MOE do compensado 6,96 a 8,55 GPa (fica o menor); cisalhamento de painel G_v 440 MPa do compensado de 600 kg/m³ pela EN 12369-2:2011, como transcrito em Swedish Wood, vol. 2, tabela 3.13 |

## Tabela 2 — Rigidez dos fixadores

| Grandeza | Fórmula | Fonte |
|---|---|---|
| K_ser lateral, parafuso e cavilha com pré-furo, por plano de corte | ρ_m^1,5 · d / 23 (N/mm) | EN 1995-1-1:2004, tabela 7.1 |
| K_ser lateral, prego sem pré-furo | ρ_m^1,5 · d^0,8 / 30 (N/mm) | EN 1995-1-1, tabela 7.1 |
| ρ_m de duas madeiras diferentes | √(ρ_1 · ρ_2) | EN 1995-1-1, 7.1(2) |
| Madeira contra aço | K_ser × 2, com a ρ da madeira | EN 1995-1-1, 7.1(3) |
| K_ax axial do parafuso | 234 · (ρ · d)^0,2 · l_ef^0,4 (N/mm) | Blaß, Bejtka e Uibel (2006), *Tragfähigkeit von Verbindungen mit selbstbohrenden Holzschrauben mit Vollgewinde*, Karlsruhe |
| l_ef (rosca dentro da madeira) | 6 d | EN 1995-1-1, 8.7.2: penetração mínima da parte roscada |

ρ é a densidade do material no kit (`MaterialDef.density`). Para `wood_hard` com parafuso de 4,5 mm: K_ser = 750^1,5 × 4,5 / 23 = 4.019 N/mm.

## Tabela 3 — Onde cabem os fixadores

| Regra | Valor | Fonte |
|---|---|---|
| Distância do parafuso à borda | 4 d | EN 1995-1-1, 8.7.2, tabela 8.6 (a_2,CG) |
| Distância entre fileiras | 5 d | EN 1995-1-1, tabela 8.6 (a_2) |
| Distância ao topo da peça | 10 d | EN 1995-1-1, tabela 8.6 (a_1,CG) |
| Espaçamento máximo ao longo de uma emenda | 200 mm (parafuso), 150 mm (prego) | EN 1995-1-1, 10.8.2 |

Uma face mais estreita que 2 × 4d + 5d leva uma fileira só. É o caso do pé de 5 cm da mesa: um parafuso, que não segura giro em torno do próprio eixo.

## Tabela 4 — Atrito dos pés

μ estático 0,4 (madeira contra madeira), o menor par seco da tabela de atrito que o kit já usa (`game-destruction-three/src/friction.ts`; The Engineering ToolBox,
"Friction and Friction Coefficients": madeira 0,25 a 0,5). Quem chama pode passar o par real (`friction`).

## O que não tem norma (hipóteses declaradas)

| Hipótese | Valor | Por quê |
|---|---|---|
| Diâmetro do parafuso de móvel | 4,5 mm | Bitola comercial comum de parafuso de madeira para móvel (4,0 a 5,0 mm). O spec da peça não diz a bitola. |
| Diâmetro do parafuso passante (`bolt`) | 8 mm (M8) | Bitola comum de ferragem de móvel e bancada. |
| Diâmetro do prego | 3 mm | Prego 17×27 e vizinhos. |
| Rigidez axial de prego e de parafuso passante | igual à lateral | Não achei regra publicada. |
| Pé que desliza | fica livre de lado (o atrito de até μ·R é desprezado) | Simplificação: deixa a estrutura um pouco mais mole do que é. |
| Folga do furo do parafuso passante | não entra | EN 1995-1-1 manda somar a folga à parte; não está implementada. |
| Folga de 0,5 a 1,5° na junta parafusada | **não usada** | Circulou na conversa anterior, mas não tem fonte. |

Nenhum desses valores foi ajustado olhando o resultado na sala.

## Dívida declarada

- **Compensado com um módulo só**: a tabela 1 dá um E (6,96 GPa, o menor da faixa do Wood Handbook) e a conta o usa nas duas direções do painel
  (`sectionOf` usa `acrossGPa` quando o material o traz, e o compensado não traz). O compensado é ortotrópico e a direção atravessada às lâminas de face é
  menos rígida; não tenho o valor atravessado conferido numa fonte para o compensado do kit, então ele não foi preenchido. Enquanto isso a peça de compensado
  que trabalha atravessada cede menos na conta do que cederia.
- **Tábua larga sobre apoio largo** (achado ao fixar os números de MDF e compensado, igual para todo material): uma prateleira de 0,92 x 0,018 x 0,20 m sobre dois
  blocos cede 0,94 de P L³ / 48 E I; a mesma com 0,40 m de fundo cede 3,2 vezes a fórmula (vão de 0,9 m) ou 0,69 (vão de 2 m). A causa não foi achada neste PR
  (suspeita: onde a junta colada liga a tábua ao bloco quando o bloco é mais comprido no fundo que na altura). O teste dos números usa a tábua de 0,20 m.
- **Plástico** não tem E e G publicados numa fonte que eu tenha conferido para o plástico de móvel do kit. Sem `elastic`,
  `assemblyFlex` devolve `null` e o móvel segue pela regra antiga (`STAND_LEAN`, `EDGE_NUDGE`). Esses dois números continuam no código só para esse caso e saem
  quando o dado entrar. MDF e compensado entraram na fase 2 (tabela 1); o kit não tem material de aglomerado.
  Isso vale para a peça que sustenta (tem pé no chão ou está parafusada, colada ou soldada). A peça sem dado que só é carregada (a toalha amarrada no
  tampo da mesa de jantar) entra na conta só com o peso dela, em cima do que a carrega; antes ela fazia o móvel inteiro voltar à regra antiga (achado no print do PR 674).
- **Primeira ordem**: pequenos deslocamentos, sem P-Δ e sem ruptura da junta por excesso de momento.
- **Altura do peso**: o motor guarda o centro de massa de toda peça na meia altura da caixa dela, e a mesa tem o peso no tampo. Aqui só entra o deslocamento da
  flecha a partir desse ponto. Com o peso na altura real a conta e o motor concordam na margem, mas a mesa capota de cabeça para baixo no quique do canto
  (restituição 0,5 da madeira, medida para corpo pequeno). Fica para quando a restituição de peça grande tiver fonte.
- **O canto cedendo só aparece em móvel com a conta**: móvel com peça que sustenta de material sem `elastic` (hoje só o plástico) volta `null`, segue a
  regra antiga e é desenhado reto. Com MDF e compensado na conta são 19 os tipos do catálogo desenhados cedendo com um pé a menos
  (`catalogue-frame-gives.test.ts` lista e confere cada um contra a conta): sofás, poltronas, mesas, escrivaninhas, estantes, o guarda-roupa grande e o pergolado.
- **A peça é desenhada reta entre as pontas**: a malha de uma tábua só tem pontos nas pontas, então a flecha do meio de uma prateleira (0,6 mm no guarda-roupa)
  não aparece; o que aparece é quanto cada ponta desce. O teste do catálogo compara nas pontas.
- **A flecha é desenhada, a colisão não cede** (fase 3): o móvel que fica em pé é desenhado com cada parte descida pela flecha dela (`AssemblyFlex.settlement`,
  pelo mesmo desenho do recalque de solo, `SettlementView`); a forma de colisão continua a do móvel reto, então um objeto pousado no canto cedido fica até 4 cm acima
  do desenho. O móvel que tomba não é desenhado cedido: a flecha estática não é uma forma que ele chega a ter.
- **Esparsa contra cheia**: a conta cheia ficou só nos testes, como oráculo (`game-destruction/tests/helpers/dense-linear.ts`). As duas são comparadas em 21
  casos de mesa e no catálogo inteiro (inteiro, cada pé perdido por vez, e um pé perdido com 20 kg em cima): os mesmos pés seguram e deslocamento, energia,
  giro e flecha batem até 1e-7 do maior valor de cada grandeza. Não é 1e-9 porque a matriz junta rigidezes doze ordens de grandeza distantes (pé no chão contra
  giro que nada segura): dos dezesseis dígitos do double, os oito últimos são da ordem das somas. O limite do teste é 1e-6.
- **Custo**: a conta roda no quadro em que o pé quebra, uma vez por parte perdida. Com MDF e compensado na conta, quase todo móvel do catálogo passa por ela, e
  a matriz cheia custava até 207 ms (sofá grande, 1.470 graus de liberdade). A causa era a matriz guardada cheia e fatorada inteira a cada rodada da busca de
  quais pés seguram. Agora ela é esparsa, numerada por grau mínimo com os nós dos pés por último, e só as linhas dos pés são fatoradas de novo a cada rodada
  (`sparseOf`, `factor`). Medido no catálogo inteiro, pior de 12 chamadas: penteadeira 18 ms (era 173), cômoda e aparador 15 ms (eram 89 e 122), sofás e
  poltronas 8 a 12 ms (eram 103 a 207), guarda-roupas 7 a 8 ms, mesas 2 a 4 ms. Ainda é um quadro perdido no pior móvel: o caminho certo continua sendo uma
  categoria do `game-workers` (§14), que fica como dívida.
- Estrutura com mais de 1.500 graus de liberdade não é resolvida (`MAX_DOF`).

## Resultados medidos (mesa de 4,4 m da sala, pé `wood_4` perdido)

| Carga na ponta oposta (x = −1,9 m) | Centro de massa anda (cm, x / y / z) | Energia solta (J) | Giro (rad/s) | Energia do giro (J) | Barreira (J) | Resultado |
|---|---|---|---|---|---|---|
| nada | 0,37 / −1,91 / 1,60 | 18,6 | 0,51 | 11,1 | 0,4 | cai |
| 5 kg | 0,37 / −1,93 / 1,61 | 12,0 | 0,39 | 6,9 | 1,0 | cai |
| 10 kg | 0,37 / −1,95 / 1,61 | 7,6 | 0,30 | 4,2 | 2,0 | cai |
| 20 kg | 0,37 / −1,99 / 1,62 | 5,5 | 0,24 | 2,9 | 4,6 | fica, com o canto 4 cm mais baixo |
| 40 kg | 0,38 / −2,07 / 1,64 | 5,9 | 0,22 | 2,7 | 12,0 | fica |

O canto sem pé desce 4,1 cm (torção de cerca de 3°, que bate com T·L/G·J feito à mão: 603 N × 0,39 m × 4,28 m / (1,02 GPa × 6 tábuas × J)). A mesma mesa com
1,6 × 0,8 m anda 0,08 cm, solta 0,17 J e gira a 0,07 rad/s: balança e fica.

Um contrapeso de 20 kg ou mais na ponta oposta segura a mesa de verdade: o centro de massa do conjunto fica 5 cm para dentro do triângulo dos três pés.

### Os parafusos dos pés que sobram aguentam?

Conferido, porque seria o outro jeito real de a mesa cair. Tração no parafuso de cada pé (rigidez axial × abertura da junta, com a alavanca de 2,5 cm do pé de 5 cm):

| Caso | Pé 1 | Pé 2 | Pé 3 |
|---|---|---|---|
| Mesa inteira (4 pés) | 1,58 kN | 1,58 kN | 1,58 kN |
| Sem o pé 4, vazia | 0,85 kN | 2,23 kN | 3,01 kN |
| Sem o pé 4, 25 kg na ponta oposta | 1,21 kN | 2,62 kN | 3,13 kN |
| Sem o pé 4, 100 kg na ponta oposta | 2,30 kN | 3,80 kN | 3,48 kN |

Resistência média ao arrancamento de um parafuso de 4,5 mm com 27 mm de rosca em madeira de 750 kg/m³: 0,6 · √d · l_ef^0,9 · ρ^0,8 = 4,9 kN (Blaß, Bejtka e Uibel,
2006, a regressão em que a EN 1995-1-1 8.7.2 se baseia; a norma só dá fórmula fechada para 6 ≤ d ≤ 12 mm). O parafuso não arranca em nenhum dos casos, então a
ruptura da junta não foi implementada. Na mesa de 1,6 m a tração máxima é 0,54 kN.

### No jogo (teste sem tela, `game-test-room/tests/table-loses-a-leg.test.ts`)

| Caso | Main | Com a conta |
|---|---|---|
| Mesa de 4,4 m vazia, pé de trás | tomba (42,5°) | tomba (42,5°) |
| 4,4 m, caixa de 11,7 kg ao lado do pé que saiu | tomba | tomba |
| 4,4 m, duas caixas (23,4 kg) na ponta oposta | para inclinada 3,3° | fica em pé, nivelada |
| 4,4 m, uma caixa (11,7 kg) na ponta oposta | tomba | balança 1,6° em dois pés e volta nivelada (0,00°), com o canto desenhado 3,8 cm mais baixo (a conta dá queda por margem pequena; ver dívida da altura do peso e "Quando a peça comprida descansa") |
| 1,6 m vazia | tomba (48°), pelo empurrão de 1 rad/s | balança 0,2° e fica |

### Quando a peça comprida descansa

No jogo (4280, main `ce48cb8dc`), a mesa de 4,4 m com dois caixotes leves na ponta oposta ficou em pé mas **parada inclinada 3,96°**, com um pé no ar. A causa
não estava na conta do móvel: estava em quem decide que uma peça parou.

- **Onde**: `game-destruction-three`, `EnginePieces.readBack` (`engine-pieces.ts`) e `hasComeToRest` (`pieces.ts`). O motor (Jolt) põe o corpo para dormir
  quando três pontos perto do meio dele ficam 0,5 s dentro de uma esfera de 4 cm (`sleepSpeed` 0,08 e `sleepAfter` 0,5 do `KIT_WORLD`); a regra do kit dava a
  peça por parada com o meio abaixo de 0,12 m/s e o giro abaixo de 0,45 rad/s, **qualquer que fosse o tamanho dela**.
- **Por que errava**: uma mesa de 4,4 m que balança devagar sobre dois pés gira a 0,19 rad/s. O meio quase não anda, mas a ponta anda a 0,4 m/s. As duas
  regras olhavam o meio, e a mesa dormia no meio da volta, 0,49° inclinada (uma caixa) ou 3,96° (duas, no jogo).
- **Correção (vale para toda peça)**: `isStillMotion` (`internal.ts`) é a única regra de "parou" das duas casas, e passa a exigir também que cada canto da
  caixa da peça ande abaixo de 0,12 m/s: a velocidade real do canto (a do meio mais o giro vezes o braço dele, no eixo em que a peça gira), não o giro vezes a
  meia diagonal, que é só um teto. Uma viga girando no próprio comprimento mexe os cantos pela espessura e dorme; uma peça de 10 m para quando as pontas
  dela param (`tests/still-motion.test.ts`). Enquanto a peça está no chão, devagar no meio mas com a ponta andando, o kit a mantém
  acordada no motor (o mesmo `setPose` que já mantinha a que ganha velocidade). Nenhum número novo: é o mesmo 0,12 m/s, medido onde a peça mais anda.
- **O desenho da flecha**: quando a conta previu queda e o motor mostrou que a peça voltou a ficar em pé, a flecha calculada é guardada (`sagAtRest`) e
  desenhada quando a peça dorme em pé (até 2,5° do prumo, o `UPRIGHT_COS` que já existia). Antes, nesse caso a mesa ficava em pé com o tampo reto.
- **Outra peça da mesma classe**: no cenário gravado das vigas de 0,3 a 4,2 m jogadas (`tests/sleep-scenes.ts`), uma viga de 4,2 m atravessada sobre as outras
  era congelada com o meio a 0,22 m/s caindo e a ponta a 0,6 m/s, 2,3 cm acima de onde ela para. Agora ela termina de assentar. Medido na main daquela hora o cenário passou de 207 para 282 passos; na
  main de agora (depois do #718) passa de 153 para 193, 0,7 s a mais de simulação de três vigas, e o `steps-to-sleep.json` foi regravado com o que cada cenário leva hoje.
- **Registros regravados, causa por causa** (cada causa foi posta sozinha em cima da main e os registros da main rodados):

  | Causa sozinha | `steps-to-sleep` | `exact-floorplan` (casas) | `step-equivalence` (sala) |
  |---|---|---|---|
  | Regra de repouso | vigas 153 → 193 na main de agora (o registro ainda dizia 207); mesas iguais (93, 139, 144) | igual | muda |
  | Dados de MDF e compensado | igual | igual | igual |

  A lasca que subia nas vizinhas ainda no ar (achada no caso 13 da varredura, o guarda-roupa, quando o MDF entrou na conta) saiu deste PR: a main a corrigiu
  no #719 (a lasca só sobe na peça em que já estava em cima) e a regra que eu tinha escrito ficou sobrando. Ficaram os testes dos dois lados da regra
  (`debris-in-the-air-holds-nothing.test.ts`). Os registros das casas são os da main, sem regravar.
- **Sauna quebrada parte a parte** (`broken-catalogue-spin.test.ts`): com os painéis terminando de cair, um de 103 kg cai deitado a 2,9 m/s em cima de uma ripa de
  0,4 kg no chão, cinco quadros depois da quebra seguinte, e a ripa vira (4,6 m/s na ponta). É pancada, não giro dado pela quebra: o teste deixa de medir a
  peça parada no quadro em que encosta nela uma peça que **já estava em movimento antes da quebra** (a lista é tirada ao montar as paradas; peça que a quebra
  cria ou põe em movimento nunca entra nela). O limite de 4,5 m/s não mudou. Prova por mutação (a A2 da spec 021): com `reachAlong` trocado pela maior
  meia-medida em `goOverIfBalanced`, o teste reprova em "three times as long" e "three times as deep" (`sofa_l` 4,6, `sofa_xl` 6,0, `pergola` 5,5, `car` 5,0 e
  `car_small` 4,6 m/s). Uma mutação mais fraca (braço do impulso até a raiz da peça em vez do centro) não é pega pelo teste com o filtro; sem o filtro não medi.
- **Teste que reprova no código antigo**: `table-loses-a-leg.test.ts`, "one crate on the far end" (antes: 0,49° no fim; agora 0,00° e flecha de 3,8 cm).

### O peso em cima do que está em cima, e o tampo como uma superfície só

Achados no jogo (4280, main `1c62d58`), com a mesa de 4,4 m em pé sobre três pés:

- **O que está empilhado não pesava.** Dois, quatro ou cinco caixotes na ponta davam o mesmo canto, 3,84 cm mais baixo.
  - **Onde**: `game-destruction-three`, `restingOn` (`renderer.ts`), que diz à conta do móvel o que pesa nele. Só entrava a peça cujo centro estava a até meia
    medida dela acima de uma parte do móvel: a que encosta no tampo. A que está em cima dessa fica mais alta que isso e ficava de fora.
  - **Correção (vale para todo móvel)**: cada peça que está no móvel traz consigo o que o motor tem apoiado nela (`pieceSys.loadOn`, o mesmo `restingLoad` que já
    pesa as pilhas no chão), cada peça contada uma vez. Nenhum número novo.
  - **Medido** (mesa de 1,6 m, caixote de 11,7 kg no meio do tampo, pé `wood_4` perdido): canto 3,97 mm vazia, 5,12 mm com um caixote, 6,70 mm com dois
    empilhados. Antes o segundo acrescentava um terço do primeiro (o pouco que o de baixo se mexia). Peso em cima dos pés que sobram continua não mexendo no
    canto, como na conta: ele desce direto pelos pés.
  - **Teste que reprova no código antigo**: `table-loses-a-leg.test.ts`, "what is piled on what stands on the table weighs on it too".
- **As tábuas do tampo eram desenhadas em degraus.** Na ponta sem pé, cada tábua aparecia 8 mm abaixo da anterior, reta de lado a lado.
  - **Onde**: `game-destruction`, `settlement` da conta do móvel (`assembly-flex.ts`), e `settlementAt` (`ground-loss.ts`), que o desenho usa. A conta resolve
    cada tábua como viga com seis graus de liberdade por nó, inclusive o giro em torno do próprio comprimento, mas entregava ao desenho só a descida da linha
    do meio da tábua. O desenho baixava todos os pontos de uma seção pela mesma medida.
  - **Correção (vale para toda peça de todo móvel)**: `PartSettlement` ganha `turn`, o giro da seção em cada ponto da linha, e `settlementAt` soma o que esse
    giro dá à distância do ponto até a linha. O recalque do solo não tem `turn` e fica igual. Nenhum número novo: o giro já estava na solução.
  - **Medido** (4,4 m, dois caixotes na ponta oposta): 48,6 mm de um canto ao outro da ponta sem pé, maior degrau entre tábuas 0,11 mm (o que os parafusos
    entre elas cedem), contra 8,4 mm antes. O canto mais baixo do tampo fica 3,6 mm mais baixo que no desenho antigo, porque é a borda da tábua, não o meio dela.
  - **Testes que reprovam no código antigo**: `assembly-flex.test.ts`, "the boards of a top that twists meet at their edges"; `table-loses-a-leg.test.ts`,
    "two crates on the far end" (degrau abaixo de 0,5 mm); `ground-loss.test.ts`, "the drop of a settlement at a point".
  - **Dívida declarada**: a malha de cada tábua só tem vértices nas pontas, então a barriga no meio do vão é desenhada como reta entre as pontas.

## Critérios de aceite

1. Kernel confere com as fórmulas fechadas: K_ser da tabela 7.1, constante de torção, flecha P L³/48 E I de uma tábua biapoiada, torção T L/G J da mesa
   (`game-destruction/tests/assembly-flex.test.ts`).
2. Mesa de 4,4 m que perde o pé de trás: tomba vazia ou com peso do lado do vão; fica com contrapeso na ponta oposta; a de 1,6 m fica
   (`game-test-room/tests/table-loses-a-leg.test.ts`; os casos da mesa curta e do contrapeso reprovam na main).
3. Controles no kernel: banquinho inteiro de 3 e de 4 pés não solta energia nem gira; banquinho colado que perde um pé não cede.
4. Print na 4280.
5. `pnpm build && pnpm test && pnpm typecheck && pnpm lint` verdes.

## Fases

- **Fase 1 (este PR)**: dados, kernel, mundo, renderer, testes, print.
- **Fase 2 (em parte feita)**: dados elásticos de MDF e compensado com fonte (tabela 1) e a conta dez vezes mais barata (ver "Custo"). Falta: plástico com fonte; conta fora do quadro; folga do parafuso passante; ruptura da junta pelo momento.
- **Fase 3 (feita)**: a flecha desenhada. A mesa de 4,4 m em três pés com dois caixotes na ponta oposta aparece com o canto sem pé 4,0 cm mais baixo (medido no
  desenho, `table-loses-a-leg.test.ts`; a conta dá 4,1 cm); a de 1,6 m, 3,7 mm. Falta a colisão ceder junto.

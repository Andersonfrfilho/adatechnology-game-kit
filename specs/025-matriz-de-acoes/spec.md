# 025 — Matriz de ações: toda ação que o dono fez na sala roda no catálogo inteiro

**Dono:** Anderson · **Aberta em:** 2026-12-04 · **Regras:** CLAUDE.md §1, §4 (contrato genérico), §5 (todas as câmeras), §6 (21 critérios), §7 (veículos),
§8 (memória), §9 (GPU fora do CI), §12 (objetos quebrados), §13 (dívida que só diminui), §16 (causa raiz), §17 (uma montagem), §18 (toda ação tem animação)
**Depende de:** spec 024 (G0 `houseCatalogueCases`, `checkCatalogueLedger`, G1–G11, P1, P2). Esta spec não repete nenhuma guarda da 024: cita.

## Problema

O checklist da sala (`docs/checklist-ajustes.md`, 2026-12-04) tem **111 itens abertos** (9 🟡, 7 🔧, 95 ⏳). Cada um foi achado pelo dono fazendo uma
**ação** num objeto: atirou com uma pistola, recarregou, mirou, explodiu um carro, entrou no carro, abriu uma gaveta, deitou na cama, escovou os dentes.
A spec 024 já transforma a §8 (casa completa, 47 itens) em guardas de catálogo. O resto (§1 a §7, 64 itens) continua sendo corrigido item por item.
O inventário feito para esta spec (≈ 105 guardas de catálogo ou ledger no CI) mostra o padrão: a **geometria em repouso** é bem guardada (z-fighting,
goldens exatos, cascos, colisores) e a **recarga parada** também (`reload-grip`, `reload-from-body`, `reload-audit`, `arm-joints-*`, `handgun-actions`,
todas sobre o catálogo vivo). O que não é guardado no catálogo inteiro é **a ação em movimento e a ação sobre os outros catálogos**:

- armas: mirar alta e baixa, andando, em nenhuma arma de fogo (só `melee-grip` em 5 ferramentas fixas, `arm-reach` em poses fixas e os prints de
  `handguns-test.mjs`, uma pistola e um revólver); tambor e cão só num revólver (`hammer-key`); guardar a arma numa lista (`holstered`); 1ª ↔ 3ª
  só para armas de fogo parado (`first-person-real-size`);
- veículos: `vehicle-acceptance` e as `leaf-*` rodam na frota inteira, mas olham vidro, porta, capô e o ar sobre o carro; entrar só no banco do
  motorista (`driver-seat-room`), sair em nenhum; fresta vista de fora e peça solta (antena) em nenhum; nascer e repousar em 8 modelos fixos;
- dano: tiro por calibre, golpe e fogo não rodam sobre todo material nem sobre plantas, cidade, pessoas e bichos (só nascimento e geometria);
  explosão em todo móvel só no navegador (`settle-test.mjs`);
- corpo e câmera: nenhuma guarda passa **todas** as ações das mãos (lavar, ensaboar, escovar, beber, chuveiro, pegar no armário) pelas duas câmeras;
  `first-person-whole-body` cobre só olhar para baixo.

Pedido do dono, 2026-12-04: *"antes seria bom analisar todos e criar testes que rodem com todas as ações que pegamos"*. Complemento do mesmo dia: as
guardas têm de achar também **os defeitos que ainda não vimos e os que vierem**, não só os 111.

## O que muda

1. **Cada ação vira uma guarda que roda em todo o catálogo a que ela se aplica.** Tiro por família de calibre, golpe, explosão, fogo, abrir, sentar,
   deitar, pegar, vestir, acender, entrar e sair, recarregar, mirar (alta, reta, baixa), guardar, em 1ª e 3ª pessoa, parado e andando.
2. **Catálogo vivo.** Toda guarda enumera o catálogo pelo SDK em tempo de teste (`WEAPONS`, `fleetVehicleIds`, `HOUSEHOLD_TYPES`,
   `houseCatalogueCases()` da 024, `GOODS_ITEMS`, `SPECIES`, as peças da cidade, `tests/catalog-cases.ts` de cada pacote, o mesmo arquivo que o §13 já
   exige). Nunca uma lista de ids escrita à mão: item novo entra testado sozinho.
3. **Ação × item completo.** Cada catálogo recebe **todas** as ações que se aplicam a ele, não só a que revelou o defeito: o tiro que achou a fresta do
   sedã roda em todo veículo, e todo veículo recebe também golpe, explosão, abrir, entrar e sair.
4. **A matriz se monta pelas propriedades** (resposta do dono 1): cada ação declara de que **propriedade do SDK** precisa (recarregar precisa de
   carregador ou tambor; sentar, de assento; vestir, de slot do corpo; tiro, de material com resposta), e a ação roda em **todo item que tem a
   propriedade**. Ninguém marca célula como "não se aplica": a célula vazia é calculada (nenhum item do catálogo tem a propriedade). Dois tipos de
   defeito: o item **tem a propriedade e falha na ação** (as guardas An), e o item **não tem a propriedade que o tipo dele exige** (cadeira sem assento,
   revólver sem tambor: a A0(f)). A A0 reprova ação sem a regra de propriedade declarada e catálogo novo sem o contrato de tipo.
5. **Invariantes gerais e sorteio por semente** ("O que pega no futuro"): além dos predicados de cada caso, cada guarda verifica uma regra geral (nada
   no ar, nenhuma malha vazia, mão presa ao que segura...) e roda também em casos extremos e num sorteio determinístico de ação, ponto e ângulo.
6. **Modelo de dívida da 024.** Cada guarda nasce em `REPORT=1`, lista **todos** os que falham, e o relatório vira ledger que só diminui
   (`checkCatalogueLedger` da 024 T0.1, a generalização de `checkZFightingLedger`). Nada de allow-list, nada de lista de exceção que cresce.

As guardas moram no **pacote dono** (§4). O que é contrato genérico (tipos do caso de ação, o sorteio, a matriz) mora em `game-contracts`,
`test-support/` e `tools/kit-audit`; nada de arma, carro ou móvel neles.

## Classes de defeito

Cada item do checklist cai em uma classe (às vezes duas). A tabela item a item está no **Anexo A**.

| Classe | O que é | Itens | Coberto por |
|---|---|---|---|
| C01 Mecanismo da arma | ferrolho, tambor, cão, bomba não acompanham tiro, recarga e engatilhar | 1.1, 1.4, 1.5, 1.6 | `handgun-actions` (ferrolho, 1.1) + **A1** |
| C02 Mão certa no gesto | a mão de apoio é a que municia; o gesto tem as fases declaradas | 1.2, 1.3 | `handgun-actions` (arco), `reload-grip` + **A2** (+ print do arco) |
| C03 Mão presa e visível na ação | a mão some, solta a pega ou deixa a lâmina no ar durante uma fase | 1.7 (polegar), 2.3, 2.7 | **A2** |
| C04 Mira da arma | a mira não fica no eixo da câmera ao mirar, ou o ponto fica solto da arma | 1.7 (mira), 2.2, 2.4 | **A3** |
| C05 Guardar a arma | coldre e bandoleira, com animação, sem atravessar o corpo nem tapar a vista | 1.8, 2.1 | **A4** |
| C06 Peça solta do modelo | parte desenhada sem contato com o resto (antena, isolador, fio, peça no vão, lâmina) | 2.7, 4.5, 4.10, 5.1 (isoladores, fio) | **A5** (+ print para 2.6) |
| C07 Ícone próprio | ferramenta da barra com ícone genérico | 2.8 | **A6** |
| C08 Projétil e meio | rastro do motor, entrada na água | 2.5, 3.3 | **A7** |
| C09 Efeito no tempo | fogo que dura demais e pisca; som que troca sozinho | 3.4, 3.5 | **A8** |
| C10 Fogo e fumaça fora do `game-vfx` | — | 3.6, 8.5.1 | 024 **G9** |
| C11 Marca que fica no ar | marca projetada na caixa ou que não sai com a peça | 3.7, 3.8 | 024 **G5** |
| C12 Dano que não parece o dano | círculo chapado, porta que fica branca, tecido sem furo nem rasgo | 5.1 (marcas), 5.8, 5.10 (marcas), 5.12, 5.13 | **A9** (+ G6 para tamanho) |
| C13 Nada no ar | o que estava em cima não cai; nasce flutuando | 5.1 (luminária), 5.4–5.7, 8.3.1–8.3.4 | 024 **G4** |
| C14 Destruição que responde | não quebra, quebra errado, fragmento fora do material | 5.10 (oca), 8.4.1–8.4.12 | 024 **G3**, **G6**, **G10** |
| C15 Parte desenhada é parte | camada à frente (TV), vidro que volta, moldura intacta | 5.9, 8.2.2–8.2.4 | 024 **G8** |
| C16 Ação oferecida e que muda o estado | U/E não oferece; ação não faz nada; caminho atravessa | 5.11, 8.1.1–8.1.9 | 024 **G2** |
| C17 Ação que muda o estado e não o desenho | lixeira vazia por dentro cheia; máquina sem tambor girando nem som; mão sem água | 5.2, 5.14, 7.8 | **A10** |
| C18 Ação de contexto | item na mão com uso no lugar e E não oferece | 7.10 | **A11** |
| C19 Casco fechado do veículo | fresta, vidro, camada sobreposta, tiro que atravessa, porta que não abre, entrar | 4.1–4.4, 4.9, 4.11, 4.12 | **A12** (+ `vehicle-acceptance`, `driver-seat-room`, z-fighting) |
| C20 Lugar do ocupante | roda no banco, lugar estreito, ombros | 4.6, 4.7, 4.8 | `seats-clear-of-wheel-housings`, `fit-matrix` + **A13** |
| C21 Corpo na câmera | câmera dentro do corpo, braço cortado ou solto, 1ª ≠ 3ª | 7.1, 7.6, 7.7 | **A14** |
| C22 Mão nos usos do corpo | palma, cotovelo, simetria, sentido do giro, objeto atravessando a mão | 7.2–7.5, 7.9 | **A15** |
| C23 Forma do modelo | recipiente sem fundo, peça virada, caixa lisa, porta sem profundidade | 5.3, 8.7.1–8.7.5 | 024 **G10** (+ print) |
| C24 Catálogo fora do SDK ou repetido | — | 8.6.1–8.6.7 | 024 **G1** |
| C25 Energia | regra do kit criando energia | 8.8.1 | 024 **G7** |
| C26 Custo do que dorme | corpo parado custando simulação | 6b.1, 8.8.2, 8.8.4 | **A16** |
| C27 Quadro em pico | explosão do carro, abertura, fratura em massa | 3.1, 8.8.3, 8.8.5 | em andamento (#779 e seguintes), 024 **P1**, **P2** |
| C28 Memória | página em 1,29 GB | 6b.2 | `examples/test-room/leak.mjs` (noturno) + invariante I7 |
| C29 Ferramentas da sala | F1 sem todos os botões; log que corta calado | 6.1, 6b.3 | **A17** |
| C30 Cratera | destroço tampando o buraco | 3.2 | `crater-debris.test.ts` (#766, 🟡) |

### Contagem

Cada item conta uma vez, pela cobertura principal (coluna "Cobertura" do Anexo A).

| Cobertura principal | Itens | Quais |
|---|---|---|
| Guarda que **já existe** no catálogo vivo | 9 | 1.1, 1.2, 1.3 (`handgun-actions`, `reload-grip`; 🟡 #757), 3.2 (`crater-debris`, 🟡 #766), 4.1 (`driver-seat-room`), 4.2 (`z-fighting`), 4.6 (`seats-clear-of-wheel-housings`, 🟡 #773), 4.8 (`fit-matrix`), 6b.2 (`leak.mjs`, noturno) |
| Guarda da **spec 024** (Gn, Pn) | 53 | 3.6–3.8, 5.3–5.7, 5.9, 5.11, e 43 da §8 |
| Guarda **nova desta spec** (An) | 45 | §1: 5 · §2: 7 · §3: 3 · §4: 8 · §5: 7 · §6/6b: 3 · §7: 10 · §8: 2 |
| **Em andamento** em outra frente (não duplicar) | 1 | 3.1 (explosão a 60 fps, #779 e seguintes) |
| **Só print** (gosto visual, sem predicado honesto) | 3 | 2.6 (cabo curvado), 8.6.7 (estilo gourmet: o G1 dá só relatório), 8.7.5 (deque) |
| **Total** | **111** | |

Dos 111, **107 ficam com guarda** (9 existentes, 53 da 024, 45 novas), 1 está em andamento e 3 dependem só do print. Oito itens têm guarda para uma
parte e print para o resto (marcados "+ P" no Anexo A: 1.2, 4.4, 5.1, 8.4.5, 8.7.1 e os três de estilo). Três itens do sedã (4.4, 4.9, 4.11) contam
como novos (A12), mas a correção está na frente D3/D4: a A12 entra com eles no ledger e não corrige nada. Os itens 🟡 com guarda existente (1.1–1.3,
3.2, 4.6) continuam abertos até o dono conferir na sala: guarda verde não substitui o print (regra do checklist).

Por classe (itens com guarda / itens da classe): C01 4/4 · C02 2/2 · C03 3/3 · C04 3/3 · C05 2/2 · C06 4/5 (2.6 só print) · C07 1/1 · C08 2/2 ·
C09 2/2 · C10 2/2 · C11 2/2 · C12 5/5 · C13 9/9 · C14 13/13 · C15 4/4 · C16 10/10 · C17 3/3 · C18 1/1 · C19 8/8 · C20 3/3 · C21 3/3 · C22 5/5 ·
C23 5/6 (8.7.5 só print) · C24 6/7 (8.6.7 só relatório) · C25 1/1 · C26 3/3 · C27 2/3 (3.1 em andamento) · C28 1/1 · C29 2/2 · C30 1/1. Um item pode estar
em duas classes (1.7, 2.7, 5.1, 5.10), por isso a soma por classe passa de 111.

## Matriz ação × catálogo

Cada célula: **teste existente** (nome), **Gn/Pn** (spec 024) ou **An** (nova desta spec). `—`: **hoje** nenhum item do catálogo tem a propriedade
que a ação exige (a razão do rodapé é o que o levantamento achou, não uma marcação; a A0 calcula a célula a cada execução e, no dia em que um item
ganhar a propriedade, a célula passa a exigir teste). Catálogos: **Armas** (`WEAPONS`, 182 defs), **Veíc.** (`fleetVehicleIds`, 69), **Móveis**
(`houseCatalogueCases()` da 024: `HOUSEHOLD_TYPES` + catálogo residencial), **Itens** (`GOODS_ITEMS`, 331), **Plantas** (`SPECIES`), **Cidade**
(peças de `game-urban-three`), **Pessoas** (corpos de `game-characters-three`: profissões, fardados, zumbis), **Bichos** (`game-animals-species`).

| Ação | Armas (como alvo) | Veíc. | Móveis | Itens | Plantas | Cidade | Pessoas | Bichos |
|---|---|---|---|---|---|---|---|---|
| Tiro por família de calibre (mais fraco e mais forte) | A9 | `vehicle-acceptance` (vidro, 9 mm), `glass-effect`, `flat-tyre`, `cabin-furniture`, `surface-ray-exact`, **A12**(b), A9 | G3, G6, G8, A9 | A9 | A9 | A9, G4, G5 | `bullet-mark-on-skin`*, A9 | A9 |
| Golpe (soco, chute, faca, contundente) | A9 | `blows-on-the-skin`*, A9 | G3, G6 | A9 | A9 | A9 | A9 | A9 |
| Explosão (granada e lançador, perto e longe) | A9 | `blast-lift`, `grenade-wave`, A9 | G3, G4, G5, P2 (+ `settle-test.mjs` noturno) | A9 | G4 (árvore), A9 | G4, G5, A9 | A9 | A9 |
| Fogo (acender, queimar até o fim) | A9 (por material) | `engine-heat`, `grenade-heat`, A9 | G2(e), G5, G9 | A9 | A9 | A9 | A9 | A9 |
| Abrir / usar parte | — (2) | `leaves-open-shots-land`, `leaf-after-damage`, `leaf-after-glass`, `rear-openings`, `openings`*, A12(c) | G2, A10, `z-fighting-poses`, `plan-hand-parts` | A10 | — (3) | A10 | — (3) | — (3) |
| Sentar / deitar | — (2) | `seat-places-on-the-cushion`, `seats-*`, `fit-matrix`, A13 | G2(f), `review`*, A14 | — (3) | — (3) | A14 (banco da praça) | — (4) | — (3) |
| Pegar / guardar no inventário | A4 (coldre, costas) | — (5) | G2(c) | A11 | — (3) | — (3) | — (4) | — (3) |
| Vestir | — (2) | — (2) | G2(d) | A11, A14 | — (2) | — (2) | — (4) | — (2) |
| Acender / ligar | — (2) | `lamp-glow`, `headlight-break`*, A10 | G2(e), G9, A10 | A10, A11 | — (2) | A10 (poste) | — (2) | — (2) |
| Entrar e sair | — (2) | `driver-seat-room` (entrar, motorista), **A12**(d) | — (2) | — (2) | — (2) | — (2) | — (4) | — (2) |
| Empurrar / esbarrar / dirigir | — (6) | `crash`, `proving-physics` | `furniture-push`* | — (6) | — (6) | — (6) | `crowd`* | — (6) |
| Atirar, recarregar, engatilhar (arma na mão) | `reload-grip`, `reload-from-body`, `reload-audit`, `checklist`, `animation`, `handgun-actions`, `muzzle-screen-*`, `casing-port`, `hammer-key`*, **A1**, **A2** | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) |
| Golpe com a arma na mão | `melee-grip`, `tool-grip-body`, `tool-motion-families`, **A2** | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) |
| Mirar alta, reta, baixa | `view-clearance` (reta), `sights-seated` (pistolas), `arm-reach`*, **A2**, **A3** | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) |
| 1ª e 3ª pessoa × parado e andando | `first-person-real-size` (parado), `arm-joints-*`, `hand-on-grip-*`, **A2**, **A3**, **A4**, **A14** | A12(d) (dentro do carro), A14 | A14 (sentar, deitar, pegar) | A15 | — (2) | — (2) | `first-person-whole-body`, A14 | — (2) |
| Usar com as mãos (lavar, ensaboar, escovar, beber, chuveiro) | — (2) | — (2) | A15, A10 | A15, A10, A11, `item-use`* | — (2) | — (2) | — (2) | — (2) |
| Projétil no meio (ar, céu, água, chão) | `launched-fuze`, **A7** | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) | — (2) |
| Nascer (pôr na sala) e repousar | `weapon-models-catalogue`, A5 | `dims`, `vehicles-rest-on-ground`*, A5, A12(g) | G4(a), G1, G10, `furniture-laid-still`, `hollow-catalogue` | `models`, A5 | `species`, G4(a) | A5, G4(a) | `height-normalization` | `ragdoll-rig` |
| Descartar (sair da cena) | I7 (`leak.mjs`) | I7 (`leak-vehicle.mjs`) | I7 | I7 | I7 | I7 | I7 | I7 |
| Qualquer ação: nada no ar, sem malha vazia, energia | I1, I2, I8 | I1, I2, I8 | G4, `property-break`, I2, G7 | I1, I2, I8 | I1, I2 | I1, I2 | I2 | I2 |

`*` teste existente que roda numa amostra fixa (`openings` 6 carros, `vehicles-rest-on-ground` 8, `review` 9 assentos, `hammer-key` 1 revólver,
`arm-reach` poses fixas, `item-use` ids fixos, `bullet-mark-on-skin` e `headlight-break` 3–6 carros, `blows-on-the-skin` 1 por família); a A0 os lista em
`matrix-samples.json` como "amostra", e a guarda An da mesma célula roda o catálogo vivo (a amostra não é apagada; fica como teste de caso).
O que o levantamento achou nas células `—` (a A0 confere pelas propriedades, não por este texto): (2) nenhum item do catálogo tem a propriedade que a
ação exige (não há `Action` nem comando que a ofereça); quando um ganhar, a A0 reprova a célula até ter teste;
(3) o catálogo não tem parte móvel nem assento (`PartSpec` sem `motion`; confirmado pela A0 lendo o catálogo, não por esta tabela);
(4) pessoas são agentes, não alvo dessa ação (o corpo do jogador está na linha "1ª e 3ª pessoa"); (5) veículo não é pego (massa > `maxCarryKg`);
a A0 confere a massa; (6) empurrar é critério 10 dos 21 e só os móveis têm hoje a propriedade "empurrável" (`furniture-push`, `crash`, `crowd`); se a A0 calcular
a propriedade em outro catálogo (item solto, por exemplo), a célula reprova até ter guarda, e essa guarda fica para outra spec (nenhum item do
checklist o pediu); (7) pessoas e bichos nascem pelo `game-crowd`, que já
os põe no chão; nenhum item pediu.

## Guardas novas

Formato de cada uma: onde mora, predicado, CI ou noturno, custo estimado, mutação que prova, o que não cobre, invariante e classe futura.
Todas: `REPORT=1` primeiro, depois ledger que só diminui (`checkCatalogueLedger`), `it.each` com um teste por item do catálogo, nenhum `it` acima de
60 s, entrada em `test-support/test-durations.json`. Os números de corte são propostas; a task `.1` de cada guarda mede e grava em `evidence.md`.

### A0 — Matriz viva, montada pelas propriedades (meta-guarda)
- **Mora:** a regra genérica em `tools/kit-audit/matrix.mjs` (lê as fontes, não monta three.js), chamada por `audit.mjs --check` (já no CI); as
  **regras de propriedade** de cada ação no pacote dono da ação (`action-requires.ts`: `game-weapons` para recarregar, mirar e guardar;
  `game-interactables` para abrir, sentar, deitar, acender; `game-items` para pegar, vestir e usar; `game-vehicles` para entrar e sair;
  `game-destruction` para tiro, golpe, explosão e fogo); os **contratos de tipo** no pacote dono do catálogo (`type-requires.ts`: categoria → propriedades
  obrigatórias). O tipo das duas tabelas (`ActionRequirement`, `TypeRequirement`) fica em `game-contracts`, sem nada de arma, carro ou móvel.
- **Predicado:**
  (a) **linhas** = todo item de todo catálogo: pacotes com `tests/catalog-cases.ts` (a lista do §13, achada pelo sistema de arquivos como faz
  `tools/z-fighting/coverage.mjs`), `houseCatalogueCases()` da 024 e os enumeradores exportados (`WEAPONS`, `GOODS_ITEMS`, `MATERIALS`);
  (b) **colunas** = as ações lidas das fontes que `actions.mjs` já lê (`Action` e `UseSpec` de `game-interactables`, `listActions` do menu da sala,
  `hand-uses.json`, os comandos de `weapon-commands.ts` e de `game-vehicles-driving`) mais as ações de dano (tiro por família de calibre de
  `CALIBERS`, golpe de `melee-families.json`, explosão de `EXPLOSIVES`, fogo);
  (c) **toda ação tem regra de propriedade** (`requires`: predicado sobre os dados do item, por exemplo `magazine || cylinder`, `seat`, `bodySlot`,
  `material.response`); ação sem regra reprova;
  (d) **a célula é calculada:** ação × item entra na matriz quando o item tem a propriedade; não existe marcação manual de "não se aplica";
  (e) **toda célula calculada tem guarda:** cada regra de ação cita o teste que a roda (`test`), e esse teste enumera os itens **pela mesma regra**
  (importa o `requires` e o enumerador do SDK; vetor literal de ids reprova como "amostra"; as amostras conhecidas ficam no ledger
  `matrix-samples.json`, que só diminui);
  (f) **defeito de tipo:** todo item cumpre o contrato do seu tipo (cadeira tem assento, revólver tem tambor, pistola tem ferrolho, veículo de
  passageiro tem banco com porta); o item que não cumpre vai para o ledger `type-contract-ledger.json`, que só diminui; catálogo sem contrato de tipo
  reprova.
- **CI.** **Custo:** < 5 s (dados e leitura de arquivos; as propriedades vêm dos JSON e dos dados exportados, sem montar three.js).
- **Mutação:** acrescentar uma ação `wave` ao `Action` de `game-interactables` sem regra de propriedade faz (c) falhar; tirar o `seat` de uma cadeira faz
  (f) falhar; trocar o enumerador de `holstered.test.ts` por um vetor literal faz (e) falhar.
- **Não cobre:** se o teste citado mede a coisa certa (isso é a revisão do PR e a mutação de cada guarda); propriedade que o SDK não declara (o objeto
  que tem gaveta desenhada sem `PartSpec`: isso é o G2(a) da 024).
- **Invariante:** toda ação × todo item com a propriedade tem guarda. **Classe futura:** item, catálogo ou ação nova sem teste; item novo que não cumpre o
  contrato do tipo; teste que volta a usar amostra.

### A1 — Mecanismo da arma acompanha a ação (C01)
- **Mora:** `game-weapons-three/tests/mechanism-catalogue.test.ts` (o mecanismo é desenho do `-three`; os estágios vêm de `reload-stages.ts` de
  `game-weapons`).
- **Já existe:** `handgun-actions.test.ts` (pistolas e revólveres do catálogo vivo: ferrolho trava e volta, arco da recarga, recarga tática) e
  `hammer-key.test.ts` (cão e tambor, **um** revólver). A A1 não repete o ferrolho na recarga; acrescenta o resto do mecanismo e as outras famílias.
- **Predicado:** para toda arma de fogo do `WEAPONS` com modelo, por categoria: **pistola** — no **tiro** (não só na recarga) o ferrolho corre
  ≥ 70 % do curso declarado e volta. **Revólver** (todos, não um) — o tambor mostra uma câmara por munição, com cartucho
  desenhado nas cheias e vazio nas gastas, em todo estágio de `round_in`; no tiro, gira 360°/n e o cão vai a trás e cai; a tecla de engatilhar
  (`hammer-key`) existe e leva o cão ao fim do curso. **Espingarda de bomba** — a telha corre no ciclo. **Ferrolho** — `bolt_open`/`bolt_close`
  movem a alavanca. Mede no espaço da arma, a 24 amostras por estágio.
- **CI** (pose e desenho no Node, sem renderizador). **Custo:** ≈ 100 armas de fogo × ≈ 6 estágios × 24 amostras: ≈ 20–40 s, um teste por arma.
- **Mutação:** fixar o ferrolho no tiro faz toda pistola falhar; fixar o ângulo do tambor faz todo revólver falhar (hoje só o do `hammer-key`).
- **Não cobre:** a beleza do arco (1.2, print); o som (já em `reload-sounds.test.ts`).
- **Invariante:** toda ação com efeito muda o estado do mecanismo (I5). **Classe futura:** arma nova sem mecanismo ligado; estágio novo de recarga.

### A2 — Mãos na arma durante toda a ação, em todas as câmeras (C02, C03)
- **Mora:** `game-weapons-three/tests/hands-through-action.test.ts`.
- **Já existe (parado e mira reta, catálogo vivo):** `hand-on-grip-*` (palma na pega no tiro), `arm-joints-*` (alcance, cotovelo, punho, tiro e
  recarga vazia), `reload-grip` (a mão do tiro fica na pega na recarga), `grip-anchors-seated`, `hand-clearance`, `view-clearance`. Em amostra:
  `support-hand` (6 armas longas), `melee-grip` andando e mirando alto/baixo (5 ferramentas), `arm-reach` (poses fixas). A A2 **não refaz** esses
  predicados: roda os mesmos números (`support/arm-joints.ts`, os limites de `melee-hold`) nas combinações que faltam — **andando** e **mira alta e
  baixa** em toda arma, toda ação da linha do tempo e não só tiro e recarga vazia — e acrescenta (b) a (d).
- **Predicado:** para toda arma × {1ª, 3ª} × {parado, andando} × {mira alta, reta, baixa} × cada ação da linha do tempo (sacar, atirar, cada estágio de
  recarga, mirar, guardar, golpe, arremesso), em 24 amostras: (a) cada mão está na pega declarada daquela fase (palma a ≤ 2 cm, fechamento ≥ 0,85, os
  limites de `melee-hold`) ou numa fase livre declarada; (b) quem municia e troca o carregador é a mão de apoio; (c) em 1ª pessoa, mão declarada
  visível na fase está dentro do frustum e com escala > 0 (as duas mãos que "somem" na calibre 12); (d) a parte que corta ou bate (lâmina, cabeça) está
  presa à pega: a distância lâmina–pega no espaço da mão é a do modelo, ± 5 mm (machado com a lâmina no ar).
- **CI, matriz completa** (resposta do dono 2). **Custo:** ≈ 180 armas × 2 câmeras × 2 andares × 3 miras = ≈ 2160 testes, cada um com a linha do tempo
  inteira (≈ 8 ações × 24 amostras); ≈ 0,2–0,4 s por teste, ≈ 7–14 min de CPU. Medido na TA.0 (2026-12-11): ≈ 1–1,2 s por caso, ≈ 40 min de CPU; 6 arquivos não cabem em 150 s. Decisão do dono: matriz completa no CI em ≈ 20 arquivos (câmera × mira × terço do arsenal) e ≈ 16 shards em `game-weapons-three`; o número exato sai da medição do passo 6 da TA.0.
- **Mutação:** inverter a mão de `round_in` do Colt Python faz falhar; zerar a escala da mão esquerda num quadro da recarga da CBC Pump faz falhar.
- **Não cobre:** o polegar que some ao mirar (1.7) só se a malha do dedo existir como osso; se for malha fundida, fica com A14 (corte de malha).
- **Invariante:** I6 (1ª espelha a 3ª: a posição da mão no mundo é a mesma nas duas, ± 2 cm) e I11 (mão presa ao que segura). **Classe futura:** arma
  nova, estágio novo, câmera nova (a câmera vem da lista da sala, não do teste).

### A3 — Mira da arma no eixo (C04)
- **Mora:** `game-weapons-three/tests/sights-on-axis-catalogue.test.ts` (estende `sights-seated` de pistolas e revólveres a toda arma com mira).
- **Predicado:** para toda arma com mira (alça e massa, óptica, ponto) × {parado, andando}: mirando, a linha alça–massa (ou o centro da óptica) fica no
  eixo da câmera de 1ª pessoa a ≤ 1 mrad e nada desenhado da própria arma ou da mão fica entre a câmera e a massa (raio da câmera ao ponto); o ponto
  da óptica está no plano da lente a ≤ 1 mm em todas as amostras do balanço de andar (ponto solto no ar).
- **CI.** **Custo:** ≈ 180 armas × 2 × 24 amostras: < 15 s.
- **Mutação:** deslocar a massa da calibre 12 em 5 mm no eixo y faz falhar; pôr o ponto da óptica na câmera (não na arma) faz falhar.
- **Não cobre:** se a mira "parece" boa (print §5).
- **Invariante:** I11. **Classe futura:** acessório óptico novo (`attachments.json`) entra pela lista de acessórios.

### A4 — Guardar a arma (C05)
- **Mora:** `game-weapons-three/tests/stow-catalogue.test.ts` (estende `holstered.test.ts`, que confere "fora do corpo, sem face no plano do corpo"
  numa lista de armas e lugares, para o catálogo vivo e para a 1ª pessoa).
- **Predicado:** toda arma tem ação de guardar pela categoria: pistola e revólver no coldre; arma longa com o acessório `sling` (`attachments.json`,
  resposta do dono 3) às costas; arma longa sem ele, ao ser guardada, cai no chão (corpo solto, nasce fora do corpo e repousa: I1). Guardada: a arma é filha do osso âncora, não cruza a cápsula do tronco além de 1 cm,
  não tem face no plano do corpo (§13) e, em 1ª pessoa, não fica dentro do frustum parada ou andando. A ação tem animação (§18, `actions.mjs`).
- **CI.** **Custo:** < 10 s.
- **Mutação:** pôr o coldre no centro do quadril faz a 1ª pessoa falhar.
- **Não cobre:** o gesto (print). **Invariante:** I11. **Classe futura:** arma nova, âncora nova do corpo.

### A5 — Nenhuma peça solta no modelo (C06)
- **Mora:** predicado genérico `looseParts(root)` em `game-shapes-three` (ao lado de `coincidentFacesOf`); cada pacote que desenha peças o roda sobre o
  seu `tests/catalog-cases.ts` em `tests/loose-parts.test.ts`, com ledger `tests/fixtures/loose-parts-ledger.json` — o mesmo desenho do §13.
  `tools/kit-audit/matrix.mjs` reprova pacote com `catalog-cases.ts` sem `loose-parts.test.ts` (como `coverage.mjs` faz com o z-fighting).
- **Predicado:** no modelo em repouso, o grafo de contato entre malhas desenhadas (caixas a ≤ 2 mm e triângulos a ≤ 2 mm) é **um componente só**, fora
  o que o modelo declara solto (`userData.loose`: cápsula ejetada, carga, decalque, efeito); toda malha tem ≥ 1 triângulo e caixa finita (I2). Fio
  (`cable`) tem as duas pontas em contato com o que o declara.
- **CI.** **Custo:** catálogos inteiros, ≈ 1,2 mil modelos; o z-fighting de cada pacote é a referência (o mesmo número de montagens), ≈ +30 % do tempo dele.
- **Mutação:** subir a antena do sedã 5 cm faz falhar; afastar a lâmina do machado 2 cm faz falhar.
- **Não cobre:** a forma da peça (cabo curvado, 2.6: print); peça que encosta mas está no lugar errado.
- **Invariante:** I2 e I4 (toda parte desenhada pertence ao objeto). **Classe futura:** toda peça nova de todo pacote que desenha.

### A6 — Ícone próprio na barra (C07)
- **Mora:** `game-weapons-three/tests/hotbar-icons.test.ts` estendido: hoje cobre o arsenal; passa a cobrir **tudo o que a barra aceita**
  (`HAND_ITEMS`, ferramentas de `game-items-goods` com `equip`).
- **Predicado:** o ícone de cada id é próprio (o hash da miniatura difere da miniatura genérica e das outras do mesmo grupo).
- **CI.** **Custo:** < 5 s. **Mutação:** mapear `hammer` para o ícone genérico faz falhar. **Não cobre:** a beleza do ícone.
- **Invariante:** I4. **Classe futura:** ferramenta nova equipável.

### A7 — Projétil e o meio (C08)
- **Mora:** `game-weapons/tests/projectile-media-catalogue.test.ts` (voo e espoleta são do `game-weapons`, puro) + `game-vfx/tests/trail-catalogue.test.ts`
  (o rastro).
- **Predicado:** para todo lançador × munição × {reto, 60° para o céu, na água, no chão}: enquanto o motor queima, o rastro emite a cada 0,1 s e o
  comprimento cresce; o projétil que toca a água não detona na superfície (entra, perde velocidade pela densidade e detona pela espoleta ou afunda),
  e o mesmo para granada e flecha; tudo com a semente fixa.
- **CI.** **Custo:** < 10 s. **Mutação:** desligar o rastro acima de 30° de elevação faz falhar; detonar no primeiro contato com qualquer superfície
  faz a água falhar.
- **Não cobre:** a aparência do rastro (noturno, print da sala). **Invariante:** I8 (o projétil não ganha energia na água). **Classe futura:**
  lançador e meio novos (lama, neve entram pela lista de superfícies do `game-terrain`).

### A8 — Efeito no tempo (C09)
- **Mora:** `game-vfx/tests/effect-envelope-catalogue.test.ts` e `game-audio/tests/loop-continuity-catalogue.test.ts`.
- **Predicado:** para toda receita de fogo e explosão do `game-vfx` × material que queima: a intensidade, depois do pico, só cai ou oscila com
  amplitude ≤ 15 %; a visibilidade não liga e desliga (≤ 1 transição); a duração fica na faixa do material. Para todo som em laço (fogo, motor,
  chuva) de duração T: o plano de som usa as mesmas camadas do início ao fim (nenhuma troca de receita depois de t > 0 sem mudança de estado).
- **CI.** **Custo:** < 10 s. **Mutação:** acender e apagar a chama do míssil a cada 0,1 s faz falhar; trocar a receita do fogo depois de 20 s faz falhar.
- **Não cobre:** se o fogo é bonito (print). **Invariante:** I5 (o efeito muda só quando o estado muda). **Classe futura:** receita e material novos.

### A9 — Dano × catálogo: tiro, golpe, explosão e fogo em todo material e todo catálogo fora da casa (C12)
- **Mora:** kernel em `game-destruction/tests/material-response-matrix.test.ts` (todo material de `MATERIALS` × calibre mais fraco e mais forte por
  família × golpe de cada família de `melee-families.json` × explosão perto e longe × fogo; puro) e, por objeto, `tests/damage-catalogue.test.ts` em
  cada pacote com `catalog-cases.ts` fora da casa (`game-weapons-three`, `game-items-three`, `game-vegetation-three`, `game-urban-three`,
  `game-characters-three`, `game-animals-three`, `game-vehicles-fleet`; os móveis ficam com G3/G6 da 024). Não repete o G5 (marca no ar) nem o G6
  (tamanho do fragmento): mede se a ação **respondeu** e se a marca é a do material.
- **Predicado:** (a) **responde:** toda peça destrutível × cada ação de dano perde `hp` ou emite `hole`/`dent`/`fracture`/`tear`/`char`/`melt`
  conforme o material (aço pode só amassar; nunca "nada"); inflamável acende com fogo e com explosão perto; (b) **marca do material:** a marca sai na
  peça atingida, no ponto, com o estilo do material (`hole`, `tear`, `dent`, `chip`, `crack`), e não um disco chapado de raio fixo (o raio cresce com
  o calibre e com a espessura); tecido e espuma ganham furo ou rasgo na superfície (sofá e colchão entram aqui pelo kernel, e por objeto pelo G3);
  (c) o material base da peça é o mesmo depois do tiro (a porta do forno não fica branca); (d) peça oca recebe furo passante.
- **CI.** **Custo:** kernel ≈ 40 materiais × ≈ 70 ações ≈ 3 mil casos puros, < 10 s; por pacote ≈ 15–30 s (um teste por item).
- **Mutação:** trocar o estilo do `fabric` para `none` faz o kernel falhar; trocar o material do vidro do forno pelo branco do decalque faz (c) falhar;
  tirar `burns` da madeira faz (a) falhar em toda arma de coronha de madeira.
- **Não cobre:** a textura da marca (print); o ferimento do corpo (a resposta de pessoas e bichos é dano no `game-characters`, a A9 só confere que
  ele acontece).
- **Invariante:** I5, I1 (depois do dano, o sorteio confere nada no ar). **Classe futura:** material, calibre, família de golpe ou catálogo novos.

### A10 — Ação que muda o estado muda o desenho (C17)
- **Mora:** `game-interactables-three/tests/state-draws-catalogue.test.ts` (estado → desenho dos objetos), `game-fluids-three/tests/use-shows-liquid.test.ts`
  (uso de líquido na mão), `game-audio` para o som do programa.
- **Predicado:** para todo tipo × toda ação oferecida que muda o estado (o G2(b) da 024 mede o estado): a parte ligada ao estado muda no desenho (hash
  das malhas da parte antes ≠ depois); conteúdo retirado sai do desenho (lixeira vazia não desenha lixo); programa que gira (máquina de lavar)
  anima a parte e tem plano de som; uso de líquido na mão (beber, lavar) desenha o líquido na mão enquanto dura.
- **CI.** **Custo:** ≈ 10–20 s. **Mutação:** esvaziar a lixeira sem tirar a malha do lixo faz falhar.
- **Não cobre:** a qualidade da animação (print, §18). **Invariante:** I5. **Classe futura:** ação nova com estado.

### A11 — Item: pegar, vestir e usar no contexto (C18)
- **Mora:** `game-items-goods/tests/item-actions-catalogue.test.ts` (dados) + o mundo de interativos sem navegador.
- **Predicado:** para todo item de `GOODS_ITEMS`: (a) no chão, com massa ≤ `maxCarryKg`, o E oferece pegar; acima, a sala diz por quê (critério 6);
  (b) item vestível (`wearable`) oferece vestir e trocar; (c) item com `use` × todo lugar onde o uso se aplica (chuveiro, pia, cama, fogão, mesa), com o
  item na mão e o jogador no lugar, a lista do E tem o uso; (d) guardado e tirado do inventário, volta com o mesmo dano (critério 21).
- **CI.** **Custo:** 331 itens, < 10 s. **Mutação:** tirar o lugar `shower` do uso do shampoo faz (c) falhar. **Não cobre:** o gesto (A15).
- **Invariante:** I5. **Classe futura:** item e lugar novos.

### A12 — Veículo: casco fechado, portas, entrar e sair (C19)
- **Mora:** `game-vehicles-fleet/tests/vehicle-actions-catalogue.test.ts` (frota inteira, `fleetVehicleIds`), ao lado do `vehicle-acceptance`.
- **Predicado:** (a) **linha de visão:** 512 raios de fora para dentro (esfera de direções com semente fixa) na altura da carroceria: raio que chega ao
  volume da cabine ou do motor sem tocar nada desenhado (vidro conta) é fresta; (b) **tiro:** o raio que toca a carroceria acerta a peça desenhada
  (`surfaceRay`) e a mesma peça no mundo de destruição — nada atravessa; (c) **portas:** toda porta e tampa abre até o batente sem cruzar outra peça e
  fecha de volta; depois de aberta, o tiro nela acerta a porta onde ela está (o `leaves-open-shots-land` já mede o tiro com a porta aberta: a A12(c)
  acrescenta o "abre até o batente sem cruzar" e cita o resto); (d) **entrar e sair:** toda porta com banco atrás (não só a do motorista, que o
  `driver-seat-room` já mede) leva o corpo de pé fora ao banco sem cruzar sólido, e **sair** (`stand()`, chamado e não conferido hoje) põe o corpo de pé
  fora do carro, no chão, sem cruzar nada; (e) **camada:** nenhuma peça tem duas malhas sobrepostas com a mesma face (o z-fighting do pacote já mede;
  a A12 só cita); (f) peça solta pela A5; (g) **nascer:** todo modelo nasce nivelado no chão e dorme em 2 s (hoje `vehicles-rest-on-ground` em 8).
- **CI.** **Custo:** 69 × (512 raios + portas + banco) ≈ 30–60 s, um teste por modelo.
- **Mutação:** abrir 1 cm entre o capô e o para-lama do sedã faz (a) falhar; tirar a porta do mundo de destruição faz (c) falhar.
- **Não cobre:** a curva do vidro (4.4, print até o sedã D3/D4 fechar); o desenho do engate.
- **Invariante:** I3 (nenhuma linha de visão atravessa peça fechada). **Classe futura:** modelo novo da frota, porta nova, categoria nova (barco,
  avião: a A0 exige a célula).

### A13 — Cada lugar do veículo tem espaço (C20)
- **Mora:** `game-vehicles-fleet/tests/seat-room-catalogue.test.ts` (ao lado de `fit-matrix`, que continua sendo a régua de quem cabe).
- **Predicado:** para todo lugar de todo modelo: a caixa de quadril (largura mínima por lugar: 0,40 m nas pontas e 0,32 m no meio, provisórios,
  resposta do dono 4; a lista da frota é mostrada ao dono antes de a guarda ligar) cabe sem
  cruzar caixa de roda, porta fechada nem o vizinho.
- **CI.** **Custo:** < 5 s. **Mutação:** estreitar o banco de trás do `boxy_hatch` faz falhar.
- **Não cobre:** conforto além da caixa. **Invariante:** I3. **Classe futura:** modelo novo, banco novo.

### A14 — Corpo na câmera (C21)
- **Mora:** contrato genérico em `game-test-room/tests/camera-body-contract.test.ts` (a câmera não está dentro do corpo; sem saber qual corpo) e o
  específico em `game-characters-three/tests/body-in-view-catalogue.test.ts`, que estende `first-person-whole-body.test.ts` (hoje só olhar para baixo,
  0,6–1,5 rad) a toda pose que uma ação põe no corpo.
- **Predicado:** para toda pose que uma ação põe no corpo (sentar, deitar, pegar no armário, cada uso da A15, mirar) × {1ª, 3ª}: (a) a câmera de 1ª
  pessoa não está dentro de nenhum volume do próprio corpo e nenhum triângulo do corpo cruza o plano próximo (a "massa azul" deitado); (b) todo
  segmento de braço visível tem o pai visível ou está fora do frustum (braço solto, manga cortada na base da tela); (c) a mão no mundo é a mesma nas
  duas câmeras, ± 2 cm (I6).
- **CI.** **Custo:** ≈ 60 poses × 2 câmeras × 24 amostras: < 20 s.
- **Mutação:** baixar a câmera deitada 10 cm faz (a) falhar.
- **Não cobre:** a aparência do corpo visto de dentro (print). **Invariante:** I6. **Classe futura:** pose nova, ação nova com o corpo, câmera nova.

### A15 — Mão nos usos do corpo (C22)
- **Mora:** `game-characters-three/tests/hand-uses-catalogue.test.ts`, enumerando `hand-uses.json` (`game-items`) e `item-uses.json` (`game-fluids`).
- **Predicado:** para todo uso × {1ª, 3ª} em 24 amostras: (a) o item da mão fica do lado da palma (normal da palma · item > 0) e não cruza a cápsula
  da mão (escova, sabonete); (b) cotovelo entre 5° e 150°, punho a ≤ 80° (braço torto); (c) uso declarado bimanual espelhado tem as mãos espelhadas no
  plano do corpo (lavar as mãos); (d) mão que gira uma parte gira para o mesmo lado da parte (sinal da velocidade angular igual: registro do chuveiro);
  (e) em comer e beber, o item fica na boca, ± 3 cm, durante toda a janela declarada da mordida ou do gole, não só no quadro da mordida (estende o
  `mouth-sweep`, acrescentado em 2026-12-11).
- **CI.** **Custo:** < 20 s. **Mutação:** inverter o sinal do giro da mão do registro faz (d) falhar.
- **Não cobre:** se o gesto parece natural (print). **Invariante:** I11. **Classe futura:** uso novo das mãos.

### A16 — Corpo que dorme não custa (C26)
- **Mora:** `game-physics/tests/sleeping-cost.test.ts` (contrato de motor, com o adaptador Jolt em `game-physics-jolt`), sem relógio.
- **Predicado:** com N corpos dormindo e k ativos, as unidades de trabalho por passo (pares testados, raios, chamadas de `update`) crescem com k, não
  com N: de N = 100 para N = 5000, com k fixo, a conta sobe ≤ 5 %. O tempo de quadro da `house_complete` (mediana ≥ 55 fps parada) é noturno.
- **CI** (unidades) + **noturno** (tempo). **Custo:** < 10 s.
- **Mutação:** acordar todos os corpos a cada passo faz falhar.
- **Não cobre:** o custo do desenho. **Invariante:** I9 (custo proporcional ao que se mexe). **Classe futura:** sistema novo que visita todo corpo.

### A17 — Ferramentas da sala (C29)
- **Mora:** `game-test-room/tests/help-lists-keys.test.ts` e `tests/log-keeps-session.test.ts` (contrato genérico, §4).
- **Predicado:** toda tecla registrada pela sala ou por um módulo carregado aparece no F1; o log baixado cobre a sessão inteira (linhas de
  desempenho repetidas resumidas) e, quando corta, tem a linha de aviso com quantas linhas saíram.
- **CI.** **Custo:** < 2 s. **Mutação:** registrar uma tecla sem texto de ajuda faz falhar. **Classe futura:** tecla nova de qualquer módulo.

### A18 — Arremesso solta na hora certa (C02, acrescentada em 2026-12-11)
- **Por quê:** a A2 confere a mão na pega durante o arremesso, mas não o objeto saindo dela. Hoje o momento da soltura é decidido na sala
  (`game-test-room/src/weapon-throw.ts`, `host.release`), não no SDK: a guarda não tem o que ler e cada sala pode soltar num quadro diferente (§17).
- **Pré-requisito (🧠):** a soltura vira dado do SDK: o clipe de arremesso declara a amostra de soltura (e, na granada, a do pino; no molotov, a do
  pavio aceso) no pacote dono do arremesso (`game-weapons`/`game-weapons-three`, decisão validada com `architect`); a sala só lê.
- **Mora:** `game-weapons-three/tests/throw-release-catalogue.test.ts`.
- **Predicado:** para toda arma arremessável (granada, molotov, faca, ferramenta com `thrown`) × {1ª, 3ª} × {mira alta, reta, baixa}, em 24 amostras:
  (a) antes da amostra de soltura, o objeto está na pega da mão, ± 2 cm; (b) na soltura, a posição inicial do corpo rígido é a da mão, ± 2 cm, e a
  velocidade inicial está a ≤ 10° da direção da mão naquela amostra; (c) depois da soltura nada fica desenhado na mão; (d) a ordem dos estados é a
  declarada (pino antes da soltura; pavio aceso antes da soltura).
- **CI.** **Custo:** ≈ 30 armas × 2 × 3 × 24 amostras: < 15 s. **Mutação:** atrasar a soltura em 6 amostras faz (a) e (b) falharem.
- **Não cobre:** o arco do voo (A7). **Invariante:** I11. **Classe futura:** arremessável novo, câmera nova.

### A19 — Articulações do corpo inteiro em toda pose de ação (C21, C22, acrescentada em 2026-12-11)
- **Por quê:** `ARM_JOINT_LIMITS` (`game-characters-three/src/joint-limits.ts`) só tem cotovelo e punho, e só as armas são medidas contra ele.
  Ombro, coluna, pescoço, quadril, joelho e tornozelo não têm limite, e é aí que estão o 10.19b (junta furando a pele) e os golpes que torcem o tronco.
- **Mora:** limites em `joint-limits.ts` (`BODY_JOINT_LIMITS`, cada número com a fonte anatômica citada no comentário; a lista vai ao dono antes de a
  guarda ligar); teste em `game-characters-three/tests/body-joints-catalogue.test.ts`.
- **Predicado:** para toda pose que uma ação põe no corpo (locomoção parado/andando/correndo/agachado, todo golpe de `attack-clips.json`, todo estágio
  de recarga, todo uso da A15, pegar do chão e do armário, arremesso) × {1ª, 3ª}, em 24 amostras: (a) toda junta dentro do seu limite; (b) a esfera de
  toda junta fica dentro da cápsula da pele do segmento (10.19b).
- **CI.** **Custo:** ≈ 150 poses × 2 × 24 amostras: < 30 s, 2 arquivos (por câmera). **Mutação:** joelho hiperestendido em 10° num quadro do correr faz
  (a) falhar.
- **Não cobre:** se o movimento parece natural (folha de aprovação). **Invariante:** I11. **Classe futura:** clipe novo, golpe novo, uso novo.

### Folha de aprovação de animação (acrescentada em 2026-12-11)
O que a guarda não decide (o gesto parece natural?) o dono decide de olho, numa folha por classe: família × ação × câmera × mira, tiras de quadros
(0, 6, 12, 18, 24) geradas pelo `writeStrip` de `tools/check-area/phase-zero.mjs`. Roda à mão (`pnpm check:<área> --sheet=<ação>`) e na rodada noturna
para as classes cujos arquivos de animação mudaram no dia; nunca no CI (§9). Todo PR que corrige animação anexa a folha da classe que mexeu.

## O que pega no futuro

### Invariantes gerais

Cada guarda, além do predicado do caso, verifica uma regra geral. A regra vale para todo catálogo e toda ação da matriz; a A0 confere que cada linha
da matriz tem pelo menos as invariantes marcadas abaixo.

| # | Invariante | Verificada por | Classe futura que pega |
|---|---|---|---|
| I1 | Nada fica no ar depois de qualquer ação | G4 (móveis), A5 (modelo em repouso), sorteio de ações em todo catálogo (abaixo) | apoio novo que some, destroço novo, conteúdo novo |
| I2 | Nenhuma malha vazia (0 triângulos, caixa infinita ou `NaN`) em nenhum momento da ação | A5, A12 (porta aberta, #780) e o sorteio | malha que some numa pose, numa quebra, num LOD |
| I3 | Nenhuma linha de visão atravessa peça fechada | A12, A13, `hollow-catalogue` | fresta nova, casco novo |
| I4 | Toda parte desenhada tem dono no SDK e pertence ao objeto | `kit-audit`, G1, G8, A5, A6 | peça desenhada à mão, camada a mais |
| I5 | Toda ação com efeito muda o estado e o desenho; nada muda sem ação | G2(b), A1, A8, A9, A10, A11 | ação muda, efeito que pisca sozinho |
| I6 | 1ª pessoa espelha a 3ª | A2, A14 | estado do jogador novo |
| I7 | Memória liberada após descartar | `leak.mjs` (noturno) + contador de `dispose` no sorteio (CI) | lista que não esquece o que saiu |
| I8 | Toda ação devolve energia balanceada | G7 (móveis), A7, sorteio (todo catálogo com física) | regra nova que empurra |
| I9 | Custo proporcional ao que se mexe | A16, P2 | sistema novo que visita tudo |
| I10 | Nenhuma face coincidente (§13), também nas paradas do curso | `z-fighting.test.ts`, `z-fighting-poses.test.ts` | peça nova |
| I11 | A mão fica presa ao que segura | A2, A3, A4, A15 | arma, uso ou pose novos |

### Casos extremos

Cada guarda de dano roda, além do caso comum: o **calibre mais fraco e o mais forte** de cada família (pela energia em `calibers.json`), golpe fraco e
máximo, explosão a 0,5 m e no raio máximo; o objeto no **tamanho mínimo e máximo** que o catálogo permite (as cinco proporções do
`broken-catalogue-spin`); ângulos de 5° (de raspão), 45° e 90°; mira no limite de cima e de baixo. Os extremos entram pela própria lista do SDK (o
calibre mais forte é calculado, não escrito), então um calibre novo mais forte passa a ser o extremo sozinho.

### Sorteio por semente (fuzz)

- **Contrato:** `ActionCase` e `CatalogueSource` em `game-contracts` (só tipos: um caso é catálogo, id, ação, ponto, ângulo, intensidade e semente);
  o sorteador em `test-support/action-fuzz.ts` (puro, `mulberry32` com semente).
- **Uso:** cada pacote dono chama `actionFuzz({ source, actions, seed, samples })` com o seu `catalog-cases.ts` e os adaptadores das ações que sabe
  aplicar; depois de cada caso, roda as invariantes da sua linha (I1, I2, I5, I7, I8).
- **CI:** 3 sementes fixas × 64 casos por pacote, ≤ 60 s por pacote, além da matriz completa (o sorteio procura o que a matriz não
  enumera: ponto, ângulo e intensidade intermediários). **Noturno:** semente do dia (`AAAAMMDD`) × 2000 casos; a falha imprime a semente e
  o caso, e o caso que falhou vira semente fixa no CI no PR que o corrige (regressão).
- **Determinismo:** o mesmo caso dá o mesmo resultado em dois processos (como `determinism.test.ts`); um caso não determinístico é falha.

### Regra para o futuro

**Item, catálogo ou ação novos entram na matriz automaticamente**: as linhas, as colunas e as células da A0 são calculadas das propriedades do SDK.
Ação nova sem regra de propriedade, catálogo novo sem contrato de tipo e célula calculada sem guarda reprovam no `audit.mjs --check`; item novo que não
cumpre o contrato do seu tipo entra com zero no ledger de tipo e reprova. Pacote novo que desenha peças entra com `catalog-cases.ts`, `z-fighting.test.ts` (§13) e `loose-parts.test.ts` (A5).
Esta regra vai para `specs/regras/04-testes-contratos.md` na Fase 8.

## Itens que não viram guarda (só print)

| Item | Por quê | Como valida |
|---|---|---|
| 1.2 Recarga "muito reta" | O arco é gosto; a A1 mede que as fases existem e a A2 que a mão certa faz cada uma, mas "natural" não tem número honesto | print da recarga em 1ª e 3ª pessoa, parado e andando (§5) no PR |
| 2.6 Martelo com o cabo curvado | A forma do cabo é desenho; a A5 só garante que o cabo está preso | print do martelo na mão e na vitrine |
| 8.7.5 Deque horrível | gosto | print da sala no passo do dono |
| 8.6.7 Mesa gourmet com outro estilo | o G1 da 024 dá relatório de estilo, mas quem decide é o dono | relatório do G1 + print |

Também ficam com print, além da guarda: a aparência de 8.4.5 (lareira explodida), 8.7.1 (piscina além da profundidade), 4.4 (curva do vidro traseiro),
3.4 (o fogo "parece"), 5.1 (o poste: regra `visual-fix-needs-room-print`, oito PRs "corrigiram" sem print).

## Em andamento (não duplicar)

- **3.1 explosão a 60 fps:** #779 (formas do veículo no Jolt) e os seguintes. A régua de 16,7 ms no pico é do `perf-gate` noturno; esta spec não
  acrescenta guarda.
- **Sedã D3/D4 (vidro e frestas, 4.4, 4.9, 4.11):** frentes `fix/sedan-lateral` e `fix/door-glass-fits-door`. A A12 entra com o sedã no ledger e
  não corrige nada; se o sedã sair consertado antes, entra com zero.
- **Spec 024 P1 e G0:** frentes `fix/room-boot-warmup-async`, `fix/warmup-parallel-compile`, `perf/warmup-first-blast` (P1) e a T0.1 da 024. Esta spec
  usa o `checkCatalogueLedger` e o `houseCatalogueCases()` da T0.1; a Fase 0 daqui espera a T0.1 da 024.

## Divisão no CI (resposta do dono 2)

Nenhuma guarda pesada vai para o noturno por custo: roda inteira no CI, dividida em arquivos e shards paralelos. Regra para toda guarda pesada desta
spec: **cada combinação é um teste próprio** (`it.each` por item × combinação), **nenhum teste síncrono passa de 60 s**, **nenhum arquivo passa de
150 s** no CI (o arquivo é a unidade que o `weighted-sequencer` distribui) e **nenhum job de shard passa de 8 min**. A task `.1` de cada guarda mede,
grava o tempo em `test-support/test-durations.json` e ajusta `SHARDS` no `ci.yml`.

| Guarda | Arquivos | Pacote e shards (`SHARDS` do `ci.yml`) | Tempo estimado |
|---|---|---|---|
| A2 | 6 (`hands-through-action-{first,third}-{high,level,low}.test.ts`) | `game-weapons-three`: 4 → **8** | ≈ 70–145 s por arquivo; ≈ 2 min de A2 por shard |
| A1, A3, A4, A6 | 1 cada | `game-weapons-three` (os mesmos 8) | < 40 s por arquivo |
| A12 | 4 (`vehicle-actions-fleet-{1..4}`, a frota dividida como `vehicle-hulls-fleet-1..4`) | `game-vehicles-fleet`: 8 (mantém) | ≈ 10–15 s por arquivo |
| A13 | 1 | `game-vehicles-fleet` | < 5 s |
| A5 | 1 por pacote, ao lado do `z-fighting.test.ts` (dividido como ele onde ele é dividido) | os shards de cada pacote | ≈ +30 % do z-fighting do pacote |
| A9 | kernel 1; por objeto 1 por pacote | `game-destruction` (grupo) e os shards de cada pacote | < 10 s kernel; ≈ 15–30 s por pacote |
| A14, A15 | 2 cada (por câmera) | `game-characters-three`: entra em `SHARDS` com **2** | < 20 s por arquivo |
| A10, A11, A16, A17, A7, A8 | 1 cada | grupos (`GROUPS`) | < 20 s por arquivo |
| Sorteio | 1 por pacote | o pacote | ≤ 60 s |

Soma nova no CI: ≈ 12–20 min de CPU, espalhados por ≈ 20 jobs; o tempo de parede do CI cresce pouco porque os shards novos rodam em paralelo (a conta
roda cerca de 20 jobs ao mesmo tempo).

## Respostas do dono (2026-12-04)

1. **"Não se aplica" vem das propriedades.** Ninguém marca célula na mão. Cada ação declara de que propriedade do SDK precisa; a matriz se monta das
   propriedades de cada item. Dois defeitos: item que tem a propriedade e falha na ação; item sem a propriedade que o tipo exige (cadeira sem assento).
   A A0 reprova ação sem regra de propriedade. → A0 reescrita (c)–(f).
2. **Custo da A2: rodar em paralelo.** A matriz completa (mira alta, reta e baixa, parado e andando, em toda arma) roda no CI, em shards paralelos,
   `it.each` por arma e cada combinação como teste próprio, nenhum teste síncrono acima de 60 s; a mesma divisão vale para as outras guardas pesadas. O
   sorteio continua: 3 × 64 no CI e 2000 no noturno. → "Divisão no CI".
3. **Bandoleira:** vem do acessório `sling`; arma longa sem ele, ao ser guardada, solta no chão. → A4.
4. **Banco de trás:** 0,40 m nas pontas e 0,32 m no meio, provisórios; mostrar a lista da frota antes de ligar a guarda. → A13 e T2.2.

Não há pergunta aberta.

## Anexo A — Item × classe

Coluna "Cobertura": **E** guarda existente, **024** guarda da spec 024, **N** guarda nova, **P** só print, **🔧** em andamento.

| Id | Ação que revelou | Catálogo | Classe | Oráculo (o que o teste mede, com que número) | Cobertura |
|---|---|---|---|---|---|
| 1.1 | recarregar (pistola) | armas | C01 | ferrolho trava e volta na recarga (catálogo vivo); no tiro, A1 | E: `handgun-actions` (🟡 #757) |
| 1.2 | recarregar (pistola) | armas | C02 | arco da recarga e fases na ordem (inclinar, soltar, trazer do cinto, encaixar, puxar) | E: `handgun-actions`, `reload-from-body` + P (arco natural) |
| 1.3 | recarregar (revólver) | armas | C02 | a mão do tiro fica na pega; quem municia é a de apoio | E: `reload-grip` (🟡 #757) + N: A2(b) explícito |
| 1.4 | recarregar (revólver) | armas | C01 | uma câmara por munição; cartucho desenhado só nas cheias | N: A1 |
| 1.5 | atirar (revólver) | armas | C01 | tambor gira 360°/n e cão vai e volta por tiro | N: A1 |
| 1.6 | engatilhar (revólver) | armas | C01 | tecla existe e leva o cão ao fim do curso em todo revólver | N: A1 (`hammer-key` só num) |
| 1.7 | mirar (pistola, revólver) | armas | C04, C03 | linha da mira a ≤ 1 mrad do eixo; polegar visível com escala > 0 | N: A3, A2 |
| 1.8 | guardar (pistola) | armas | C05 | coldre fora do frustum de 1ª pessoa; cápsula do tronco ≤ 1 cm | N: A4 |
| 2.1 | guardar (arma longa) | armas | C05 | costas com bandoleira, chão sem | N: A4 |
| 2.2 | mirar (todas) | armas | C04 | idem 1.7 em toda arma com mira | N: A3 |
| 2.3 | recarregar (calibre 12) | armas | C03 | mãos visíveis no frustum em toda amostra | N: A2 |
| 2.4 | mirar e andar (calibre 12) | armas | C04 | ponto a ≤ 1 mm do plano da lente | N: A3 |
| 2.5 | atirar (lançador, céu e reto) | armas | C08 | rastro emite a cada 0,1 s com motor | N: A7 |
| 2.6 | segurar (martelo) | armas | — | forma do cabo | P |
| 2.7 | segurar (machado, cutelo) | armas | C06, C03 | lâmina em contato com o cabo; lâmina–pega ± 5 mm | N: A5, A2 |
| 2.8 | equipar (martelo, machado, cutelo) | armas, itens | C07 | ícone ≠ genérico | N: A6 |
| 3.1 | explodir (carro) | veículos | C27 | pico ≤ 16,7 ms (noturno) | 🔧 #779 |
| 3.2 | explodir (chão) | terreno | C30 | destroço ≤ 14 cm, cor da camada, fora do buraco | E: `crater-debris` (#766) |
| 3.3 | atirar (míssil na água) | armas | C08 | não detona na superfície | N: A7 |
| 3.4 | explodir (míssil) | efeitos | C09 | ≤ 1 transição de visibilidade; duração na faixa | N: A8 |
| 3.5 | queimar | som | C09 | mesma receita do início ao fim | N: A8 |
| 3.6 | queimar (carro, MDF) | efeitos | C10 | nó do `game-vfx` na fonte | 024: G9 |
| 3.7 | queimar (estante) | móveis | C11 | marca a ≤ 2 mm de superfície que fica | 024: G5 |
| 3.8 | explodir (mesa) | móveis | C11 | idem | 024: G5 |
| 4.1 | entrar (sedã) | veículos | C19 | banco do motorista a ≤ `SEAT_TO_HIPS_M` do quadril (frota viva); sair e passageiros pela A12(d) | E: `driver-seat-room` (🟡 #760) + N: A12(d) |
| 4.2 | abrir porta | veículos | C19 | sem malhas sobrepostas | E: `z-fighting` (#764) |
| 4.3 | olhar (para-lama) | veículos | C19 | fresta por raio | N: A12(a) (#764 🔧) |
| 4.4 | olhar (vidros) | veículos | C19 | vidro sem buraco por raio; curva só print | N: A12(a) + P (correção 🔧 D3/D4) |
| 4.5 | abrir porta-malas | veículos | C06 | um componente só | N: A5 |
| 4.6 | sentar atrás | veículos | C20 | roda fora do banco | E: `seats-clear-of-wheel-housings` (#773, 🟡) |
| 4.7 | sentar atrás (pontas) | veículos | C20 | caixa de quadril ≥ 0,40 m | N: A13 |
| 4.8 | sentar atrás (meio, SUVs) | veículos | C20 | `fit-matrix.json` | E: `fit-matrix` |
| 4.9 | olhar (capô, para-choque) | veículos | C19 | fresta por raio | N: A12(a), 🔧 D3/D4 |
| 4.10 | olhar (antena) | veículos | C06 | um componente só | N: A5 |
| 4.11 | olhar (engate, para-choque) | veículos | C19 | fresta e contato | N: A12(a), A5; engate em `tow-hitch-clear-of-the-bumper` |
| 4.12 | abrir porta e atirar | veículos | C19 | porta abre; tiro acerta a peça | N: A12(b)(c) (+ `vehicle-acceptance`, #780) |
| 5.1 | atirar e destruir (poste) | cidade | C12, C13, C06 | marca do material; luminária cai (G4); isolador e fio presos | N: A9, A5 + 024: G4, G5 + P |
| 5.2 | usar (máquina de lavar) | móveis | C17 | tambor anima, há plano de som | N: A10 |
| 5.3 | olhar (porta da máquina) | móveis | C23 | profundidade do aro | 024: G10 |
| 5.4 | explodir (casinha) | móveis | C13 | nada parado sem apoio | 024: G4 |
| 5.5 | destruir (despensa) | móveis | C13 | conteúdo cai | 024: G4 |
| 5.6 | destruir (guarda-roupa) | móveis | C13 | idem | 024: G4 |
| 5.7 | destruir (pia) | móveis | C13 | torneira sem apoio cai | 024: G4 |
| 5.8 | atirar (forno) | móveis | C12 | material base igual depois do tiro | N: A9 |
| 5.9 | atirar (TV ligada) | móveis | C15 | imagem é parte da tela | 024: G8 |
| 5.10 | atirar (máquina de lavar) | móveis | C14, C12 | oca: furo passante; marca de tiro | 024: G10 + N: A9 |
| 5.11 | pegar (geladeira) | móveis | C16 | conteúdo oferece pegar | 024: G2(c) |
| 5.12 | atirar (poltrona) | móveis | C12 | furo ou rasgo no tecido | N: A9 |
| 5.13 | atirar (colchão) | móveis | C12 | idem | N: A9 |
| 5.14 | esvaziar (lixeira) | móveis | C17 | malha do lixo sai | N: A10 |
| 6.1 | F1 | sala | C29 | toda tecla no F1 | N: A17 |
| 6b.1 | ficar parado (casa completa) | sala | C26 | trabalho por passo não cresce com N dormindo | N: A16 |
| 6b.2 | sessão longa | sala | C28 | memória liberada | E: `leak.mjs` (noturno) |
| 6b.3 | baixar o log | sala | C29 | sessão inteira ou aviso de corte | N: A17 |
| 7.1 | deitar (cama) | pessoas | C21 | câmera fora do corpo | N: A14 |
| 7.2 | lavar a louça | pessoas | C22 | cotovelo 5°–150° | N: A15 |
| 7.3 | ensaboar | pessoas | C22 | item do lado da palma | N: A15 |
| 7.4 | lavar as mãos | pessoas | C22 | mãos espelhadas | N: A15 |
| 7.5 | escovar os dentes | pessoas | C22 | item fora da cápsula da mão | N: A15 |
| 7.6 | qualquer (1ª pessoa) | pessoas | C21 | braço visível tem o pai visível | N: A14 |
| 7.7 | pegar (geladeira, armário) | pessoas | C21 | idem | N: A14 |
| 7.8 | beber com a mão | pessoas, itens | C17 | líquido desenhado na mão | N: A10 |
| 7.9 | desligar o chuveiro | pessoas | C22 | sinal do giro da mão = da parte | N: A15 |
| 7.10 | shampoo no chuveiro | itens | C18 | E oferece o uso no lugar | N: A11 |
| 8.1.1–8.1.9 | U/E (9 objetos) | móveis | C16 | G2 (a)–(f) | 024: G2 |
| 8.2.1 | olhar (espelhos) | móveis | C15 | `MirrorSpec` + pixels (noturno) | 024: G11 |
| 8.2.2–8.2.4 | atirar (espelho, quadros) | móveis | C15 | vidro não volta; moldura é parte | 024: G8 |
| 8.3.1–8.3.4 | destruir, nascer | móveis, plantas | C13 | nada sem apoio; nasce no chão | 024: G4 |
| 8.4.1–8.4.12 | atirar, explodir | móveis | C14 | responde; fragmento do material | 024: G3, G6 (8.4.5 + P) |
| 8.5.1 | acender | móveis | C10 | nó do `game-vfx` | 024: G9 |
| 8.6.1–8.6.6 | olhar a sala | móveis | C24 | domínio e clone | 024: G1 |
| 8.6.7 | olhar a sala | móveis | — | estilo | 024: G1 (relatório) + P |
| 8.7.1–8.7.4 | olhar | móveis | C23 | volume, frente, caixa lisa | 024: G10 (8.7.1 + P) |
| 8.7.5 | olhar (deque) | móveis | — | gosto | P |
| 8.8.1 | log | móveis | C25 | `overs()` vazio | 024: G7 |
| 8.8.2, 8.8.4 | log | sala | C26 | idem 6b.1 | N: A16 |
| 8.8.3 | abrir a sala | sala | C27 | aquecimento por módulo | 024: P1 (🔧) |
| 8.8.5 | Carl Gustaf | móveis | C27 | unidades por passo | 024: P2 |

A numeração é a ordem do item dentro da seção (as linhas em branco do arquivo não contam). Se o checklist mudar de ordem, esta tabela segue o texto do
item, não o número.

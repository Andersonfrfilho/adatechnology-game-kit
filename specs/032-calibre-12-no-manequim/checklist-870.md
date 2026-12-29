# Checklist para fechar a 870 (teste do dono, 2026-12-27)

Modelo: **opus** = causa difícil de postura/câmera; **sonnet** = causa conhecida ou trabalho direto. `[x]` só com teste e print olhado.

## Do teste do dono

- [x] C1 (sonnet, B) Conferir munição (Z): aparece o cartucho e a abertura da arma (janela, ferrolho e latão no modelo)
- [x] C2 (sonnet, D) Engatilhar (F): sai cartucho toda vez, também depois de recarregar
- [x] C3 (opus, F) Coronhada em 3ª pessoa: movimento de corpo que se lê de fora (em 1ª já convence) — passo, quadril, tronco e braços em sequência, coronha chega ao alvo; dono julga. Falta: de joelhos ainda é o golpe antigo
- [x] C4 (sonnet, B) Acessórios com encaixe no ar: pés da luneta fora do trilho, vão no tubo da luneta, todos os outros
- [x] C5 (sonnet, D; opus, G) Animação de ligar e desligar lanterna e laser — feito, polegar a 1–7 mm do botão nos dois lados; print conferido (na página o destro não consegue pôr o laser no trilho esquerdo)
- [x] C6 (sonnet, D) Laser em TODAS as armas (dono, 2026-12-27): ponta visível onde bate, feixe saindo da lente e alinhado ao cano, 1ª e 3ª pessoa
- [x] C7 (sonnet, B) Cano serrado (e longo) muda a arma na sala — o cano muda; faltava o aviso dos 30 s (C8)
- [x] C8 (sonnet, A) Trocar mira ou acessório dá sinal na tela: painel com contagem até a peça entrar
- [x] C9 (sonnet, A) Menu de acessórios separado por categorias, todos os 13 alcançáveis
- [x] C10 (opus, E) 1ª pessoa mirando: faixa transparente embaixo (coronha cortada pela câmera)

- [x] C11 Braços soltos depois de guardar a arma, com e sem colete: parado 9–16° (antes até 48°), dedos curvos

- [ ] C12 Gatilho solto no ar (print dono/14.png): 82 armas; construtor comum corrigido (870 e mais 61), faltam 20 de construtor próprio — agente das 20 cancelado, aguardando o dono

## Da última lista de defeitos

- [ ] D1 (opus, E) 1ª pessoa: coronha e traseira da arma tapam a mira — no coice corrigido; parada igual, medida perto da arma real e da Glock (16,4% x 17,3% da metade de baixo); dono julga
- [x] D2 (opus, G) Bombear com colete: baixou de 38 para 15–20 mm; resta homem canhoto, braço no cinto de cartuchos 31,8 mm (limite 23): a escolha do cotovelo é instável na bombada — feito: < 12 mm, `onda14/shots/folha.png` conferida
- [x] D3 (opus, G) Recarregar 12,7 mm, agachado < 12, sacar pistola 14,2 (limite 15) — feito
- [x] D14 (opus) Guardar nas costas e trazer: a arma anda até ~40 cm num quadro e leva os braços (`long-gun-sling.ts`: `carry`/`clear`/`leaves`) — percurso contínuo feito (~100 mm por quadro, 28 casos). REPROVADO no print `onda16-costas/shots/folha.png`: mão aberta no punho e na telha durante o movimento; faltam também o tranco de 122 mm no 1º/último quadro e a tira que salta 250–360 mm no pescoço. Corrigido depois: `onda17/shots/folha.png` conferida, mão fechada, tranco no limite comum, tira contínua por cima da cabeça. Sobra a tira atravessar o braço de apoio por 1 quadro
- [ ] D15 (opus) Mulher canhota: coronhada 9,6 mm (limite 8) e golpe na cabeça 30,5 (limite 30); `inspect` com colete, cotovelo pula 96 mm; bombear logo depois deixa a mão 15 mm fora; coronhada ajoelhado (junto com D4); dedo médio reto na pegada de tiro com a arma no ombro; Mossberg e CBC entrarem no teste `long-gun-sling-hands` (dedos a 35 mm no último quadro)
- [ ] D4 (opus, G2) Bochecha na coronha: no ombro resolvido (0 mm); rastejando 12,4 mm; deitar e levantar 27–31 mm
- [x] D5 (sonnet, B) Trava (B): peça no modelo, que se mexe com o dedo
- [x] D6 (sonnet, A) "Canhoto" na sala volta o corpo para homem
- [ ] D7 (sonnet, I) Chumbo abre ~2,8 cm por metro (feito; serrado abre 1,6x mais). **Decisão do dono:** 12 tiros no mesmo ponto abrem buraco real de 8,5 cm e a granada de 40 mm passa; `launcher-shot-wall.test.ts` (rodada do dono de 2026-11-29) cobra que ela estoure na parede. 3 testes vermelhos até ele decidir
- [ ] D8 Capacidade: fica 6 (tubo estendido), salvo ordem do dono
- [x] D9 (sonnet, B) Item "bandoleira" do menu não muda nada: o boneco já a desenha sempre
- [x] D10 (sonnet) Miras em 1ª pessoa: red dot sem ponto aceso; luneta 3–9x é um tubo escuro com furinho, sem retículo; mesma coisa nas outras ópticas
- [x] D11 (sonnet) `stockDrop` da 870 em `models.json` nunca é aplicado: tirar; olhando ~69° para baixo aparece o buraco do pescoço
- [x] D12 (opus, G) Visto no print do colete (`agentes/onda12/juntas.png`): com a 870 nas costas a bandoleira passa por fora do braço esquerdo em vez de por baixo dele; ponta de tira solta nas costas do colete — feito, `agentes/onda14/folha.png` conferida
- [x] D13 (opus) Visto em `agentes/onda14/crop.png`, mulher com colete e bandoleira de cartuchos: bicos nas tiras dos ombros, 2 cartuchos deitados na borda da placa apontando para a frente, tira torcida virando um fio entre pescoço e placa — feito, `agentes/onda15-tiras/folha.png` conferida; falta custo de desenho da faixa (dobro de faces, em P2)

## Antes do PR

- [ ] P1 (sonnet) Dividir `firearm-in-hand.ts` (>1500 linhas); investigar falhas vistas por agentes: "three pistols on a body", 3 casos de `accessory-bench`, coronhada 55 x 53 mm; 10 vermelhos em `long-gun-moves` a investigar
- [ ] P2 Custo por quadro das peças que seguem a pele; custo de desenho; z-fighting; golden (Node 22); câmera a 2 cm em 1ª pessoa: conferir se algo pisca além de 25 m; gravar o custo das 3 espingardas de caixa aberta (870 8184→9480 triângulos, Mossberg 500 e Cruiser +1200); golden: 117 casos regravados de propósito, listar no PR; custo do quadro com a luneta; caso novo de golden `fitted/remington_870`; erro de eslint em `mannequin-range.ts:163`; custo e golden do furo do cano (lista em `agentes/onda13-furo-golden.txt`) — a 870 foi de 7 para 10 materiais (madeira, recartilha, soleira): reduzir se der ou aceitar por nome
- [ ] P3 Revisores: anatomia, naturalidade, z-fighting
- [ ] P4 Juntar a `main` (50 commits à frente em 2026-12-27)

## Fora deste PR

- `game-floorplan-three`: colisão e desenho da boca do furo divergem 1–3 cm (já era assim antes)

## Variações da 870 pedidas pelo dono (2026-12-27, fotos dono/15.png e 16.png)

- [x] V1 (sonnet no modelo, opus na mão e postura) DOIS cabos na 870, à escolha no menu: horizontal (coronha inteira, de polímero ou madeira, a mão segura o pescoço da coronha; dono/18.png), que nasce na arma por ser o de fábrica, e vertical (cabo de pistola com sulcos dos dedos; dono/17.png). Cada um com a sua pegada, dedo no gatilho e polegar certos, 1ª e 3ª pessoa. Vem ANTES de D2–D4. O material (coronha e telha juntas) é outra escolha, só com as versões que existem de fábrica para cada arma, com a fonte no dado; vale para as outras 12 depois. **Feito:** 4 versões no menu, com fonte. **Falta:** gatilho no meio da caixa (longe do pescoço), coronha afunda demais, cabo vertical feio e no lugar errado, massa inclinada; pegada e postura; trocar o padrão — feito: horizontal de nogueira é o padrão, vertical no menu, indicador a 1,5–4,1 mm do gatilho; print `onda13-pegada/final.png` conferido (falta print do vertical no build final e do canhoto)
- [ ] V2 (sonnet) Porta-cartuchos lateral na caixa: 6 cartuchos deitados (dono/15.png) ou de pé em elástico, latão para baixo (dono/17.png); a recarga tira dali primeiro e os cartuchos somem um a um
- [ ] V3 (o dono confirmou a foto 16 e pediu em 2026-12-28: "add animações, pegada e add nos acessórios"; passa para ANTES do PR) Telha com cabo vertical e 5 cartuchos ao lado, nas quatro armas de bomba
  - [x] V3a (sonnet) peça feita na 870, 500 e 590 (não há produto para a CBC); relatório onda25. Sobra para V3b: correia atravessa a ponta da telha
  - [ ] V3b (opus) pegada feita (onda26, `forend-grip-hold` 24/24); porta-cartuchos no lugar da foto (onda30, print conferido). Falta: **decisão do dono** sobre o cabo (0,72 no homem e ~0,32 na mulher, ou 0,32 nos dois); bandoleira torcida perto do punho (onda31); print da mulher; checagem em 1ª pessoa, mão 21–27 mm fora por instantes, medir de novo; coronhada pelo cabo (com onda27)
  - [ ] V3c (opus) animações: bombear pelo cabo, recarregar tirando dos 5 cartuchos da telha (somem um a um), olhar, conferir, coronhada, guardar nas costas, pôr e tirar a peça
- [ ] V4 (sonnet) Menu: categorias "Coronha" e "Cartuchos na arma"
- [x] C13 (sonnet) Furo do cano de verdade: hoje o cano de fábrica é maciço com um disco escuro na ponta (só o cano trocado é oco). Vale para toda arma longa, boca com peça (freio, supressor) e demais aberturas por onde passa bala ou cartucho
- [ ] V5 (sonnet, depois do PR) Versões de fábrica da 870 (dono/19.png): Express, Tactical 7 tiros, Police, Marine niquelada; e Wingmaster, Magnum, Mark 1 (dono/20.png, só pela forma: a imagem mostra munição de fuzil e alcance de 800–900 m, que são falsos para calibre 12; nomes e anos a confirmar em fonte). Táticas (dono/21.png): vertical com coronha fixa, vertical com coronha regulável, Magpul, sintéticas
- [ ] V6 (sonnet nos dados, depois do PR) Calibres 16, 20, 28 e .410 além do 12: cartucho, chumbo, coice, furo e capacidade próprios, só nas armas que existem neles

## T. Todas as calibre 12 antes do teste (dono, 2026-12-27: "se for da categoria calibre 12 tem que ajustar para testarmos todas")

O teste do dono passa a ser com as 12 armas. Cada uma precisa do que a 870 tem: contrato em `LONG_GUNS` com fonte, mãos e rosto na arma, dedo no gatilho, ciclo, recarga, conferir, visualizar, guardar, trava, coronhada, furo do cano, gatilho preso, acessórios que encaixam, forma contra foto, prints em 1ª e 3ª pessoa. Um agente por mecanismo, em fila (mesmos arquivos), depois de D2/D3/D13.

**Atualização (dono, 2026-12-27):** o primeiro teste é com 4 armas (870, Mossberg 500, 590 e CBC) assim que ficarem prontas; as outras 8 seguem em paralelo.

- [x] T0 (sonnet) Fatos de cada arma: `agentes/fatos-12.md` (AA-12 sem manual aberto; o que falta fica `null` no contrato, nunca inventado). Saiga: versão com alavanca de trava à direita, a do manual da EAA. Dados a rever: 1887 (alcance, dispersão e câmara parecem de rifle), pesos e medidas de Cruiser, Saiga, AA-12, Boito
- [ ] T1 (opus) Bomba comum: mossberg_500, mossberg_590, cbc_pump_military_3_0 — ações, desenho e prints feitos (`onda16/folha-*.png` conferidas); restam 6 casos vermelhos: CBC recarga deitado (4), 590 inspeção canhota 9,0 mm, CBC câmara canhoto 8,8 mm (limite 8). Sobra: protetor térmico da 590 é cilindro inteiro e cruza a telha
- [ ] T1b (opus) Movimento: os 6 casos acima, `inspect` com colete e bombear logo depois (de D15) — os 6 casos corrigidos (`agentes/onda21-saltos.md`); 16 vermelhos novos da mistura com a postura passados ao T1c
- [ ] T1c (opus) Postura nas 4 armas: D4, coronhada ajoelhado, mulher canhota, dedo médio, botão de soltar a telha da 870 (dedo a 38–42 mm, conserto pronto)
- [ ] T2 (opus) Bomba sem coronha: mossberg_500_cruiser
- [ ] T3 (opus) Dois tubos, atrás do punho: kel_tec_ksg
- [ ] T4 (opus) Tubo semiautomática: benelli_m4; bomba e semi: franchi_spas_12
- [ ] T5 (opus) Carregador: saiga_12, aa_12
- [ ] T6 (opus) Basculante: boito_double_barrel (gatilho solto no ar, também no arquétipo shotgun_double_12)
- [ ] T7 (opus) Alavanca: winchester_1887
- [x] T6a/T7a (sonnet) Só desenho e dados da Boito, do arquétipo de dois canos e da 1887 (gatilho preso, forma, alcance e câmara da 1887) — feito, `onda18/folha.jpg` conferida. Para T7: `LEVER_TURN = -0,85` (`animation/context.ts`) gira a alavanca para dentro da coronha, o certo é +0,85; conferir também a Winchester 1894. T6/T7: animar `parts.lever`/`ejector` da Boito e `parts.bolt` da 1887; acertar `frames` da 1887; argolas de bandoleira
- [x] T5a (sonnet) Só desenho e dados da Saiga-12 e da AA-12 — feito, `onda19/shots/folha.jpg` conferida. Para T5: animar `magRelease`, carregador, `boltHandle` da AA-12 (hoje o rack puxa `parts.bolt`) e a trava da Saiga
- [x] T3a/T4a (sonnet) Só desenho e dados da KSG, Benelli M4 e SPAS-12 — feito, `onda20/shots/folha.jpg` conferida. Na T3: comprimento da KSG 660 -> 664 mm (fonte) com o teste que prende o valor; mira da KSG (sai de fábrica sem). SPAS: soleira ao gatilho 350 mm é estimativa
- [ ] T8 (sonnet) Os 3 arquétipos genéricos: seguem o mecanismo de T1, T4 e T6
- [ ] T9 Folha de prints das 12, olhada uma a uma

## F. Combinado com outra sessão (2026-12-27, item 83 C, PR #1042 aberto)

- [ ] F1 **Decisão do dono (2026-12-27): "Calibre 12 apenas com duas mãos".** Não existe tiro, recarga nem troca de mão com uma mão só na 12. Mão, antebraço, ombro ou braço que não serve mais (`createWoundCapabilities`, `game-characters/src/damage/wound-capabilities.ts`): a 12 não pode ser usada. Proposta minha, a confirmar no teste: com bandoleira ela fica pendurada no corpo; sem bandoleira cai no chão. A outra sessão liga pistola e golpes. Depois do teste das 12 e do #1042 na `main`. Como ler: a 12 só pode ser usada com `capabilities.reload === 'both'` (informado pela outra sessão; branch dela `feat/ferimento-maos`)
- [ ] F2 #1042 já está na `main` (2026-12-27); `feat/ferimento-maos` (local) também edita gunner, range, disarmer, retaker e avatar. Juntar a `main` logo que os agentes T1b e T1c terminarem, antes das mãos das outras 8, para o conflito não crescer

## Teste do dono, 2026-12-28 (página das quatro armas)
- [ ] G0 coronha atravessa o antebraço do gatilho: inspeção, checagem e engatilhar resolvidos (32–42 → 0–5 mm). Piorou: checagem da CBC na mulher, 20 mm no braço acima do cotovelo (era 0). Faltam: G0b coronhada (gatilho 31–40 mm, apoio 22–29 mm); G0c recarga (coronha 42–45 mm no peito no quadro 6, apoio 20–26 mm; nenhum teste media; causa: o corpo sai da postura do ombro antes da arma, onda28)
- [ ] G0e (visto nos prints de 28/12, `shots/antebraco/`) na inspeção, na checagem e ao engatilhar a mão do gatilho gira fora do punho da arma: dedos abertos, soltos da coronha. Os 0–5 mm passam porque a mão saiu da arma, não porque a segura. Critério novo: giro da mão em relação à pegada perto de 0 e dedos encostados em todo quadro. Na inspeção em 1ª pessoa a arma quase sai da tela, por cima
- [ ] G9 **Deitado (pedido do dono, 2026-12-28): cobrir todas as ações.** 4 armas, 2 sexos, 2 mãos, 1ª e 3ª pessoa, bomba de fábrica e telha com cabo
  - Já há teste em `long-gun-moves`: deitar, mirar reto/cima/baixo, atirar, bombear, rastejar, levantar, recarregar 8 cartuchos. Não rodou inteiro depois das últimas mudanças; CBC recarga deitado tinha 4 casos vermelhos
  - Sem teste: recarga vazia pela janela, inspeção, checagem, coronhada, guardar/sacar das costas, giro da câmera, telha com cabo (o cabo de ~10 cm cabe entre a arma e o chão?)
  - **Olhar (dono, 2026-12-28; A21):** olho na direção do tiro, cabeça erguida, nunca para o chão; deitado mirando reto, para cima e para baixo, atirando, bombeando, rastejando e girando. Na recarga, na inspeção e na checagem pode olhar a arma, mas volta ao alvo no fim. Medir o ângulo olho–tiro e a inclinação da cabeça; print do rosto
  - Visto em `onda21/shots/4-deitado.png`: olho parece voltado para baixo; dedos de apoio esticados, sem fechar na telha; braço de apoio quase reto e cotovelo parecendo fora do chão. Conferir em print novo
- [ ] G0f causa da mão solta (onda29): a pegada parada na coronha já está aberta; 870 homem, mínimo a 16–27 mm da madeira, anelar 8–13; Mossberg, mínimo 19–20
- [ ] G0d `long-gun-hands`: 19 falhas (16 olho fora da mira/coronha fora do ombro; 3 mão no cartucho 16,5 mm, limite 16)
- [x] G1 tremor ao andar (corpo um quadro atrás da câmera) e deslize que a 12 causava (relatório onda23)
- [ ] G1b a marcha base desliza ~30 cm por passo em todo corpo, sem arma também (`stance.ts`): tarefa própria, depois das quatro armas
- [x] G2 terceira pessoa: a cabeça treme na recarga (`long-gun-actions.ts`: `loading` ia e voltava um passo por quadro; teste long-gun-reload-steady)
- [x] G3 "lag" agachado: era o tremor somado ao deslize, não queda de quadros
- [x] G4 virar a câmera agachado: de pé, de cócoras e de joelho (onda24: joelho plantado, corpo a menos de 0,3 m da cápsula, 0 cm na parede). Sobra: passagem com menos de 1,1 m; ver em movimento se o giro lento parece nervoso; fotografar canhota e calcanhar
- [ ] G4b coronhada de joelho quebrou com o joelho plantado: `long-gun-knelt-blow` 23 de 32 reprovam (coronha 3,7–4,1 cm do ponto; 15–23 mm no braço). Vai junto com G0b
- [x] G5 primeira pessoa, cano serrado: a arma treme na recarga (mesma causa do G2)
- [x] G6 arma nas costas: braço do lado da arma 15,6° → 5,3° (`strapAside`; teste arms-at-rest-stowed)
- [x] G7 fogo do tiro: a sala de tiro não informava a boca da arma e a sala usava um ponto fixo diante do olho (`mouth()` + `setMuzzleSource`; teste gun-mouth)
- [x] G8 diagonais conferidas (12 e sem arma; em pé, correndo, agachado): pernas não cruzam nem se tocam, sem salto ao inverter. O deslize que resta é o da marcha base (G1b); sem arma, agachado na diagonal é o pior (0,8 m/s)
- [x] troca de passos ao virar: aprovada ("ficou bem legal")
- [x] guardar nas costas: aprovado ("ficou muito bom")
- F1 (nota 28/12): PR #1045 traz `handsUseOf` (`mannequin-hands.ts`); `HandsUse.both` é a condição para a 12 poder ser usada. Ligar depois do merge dele.

## Goldens dos modelos (conferido em 2026-12-28, Node 22)
- 179 de 453 falham em `exact-golden`; não é a versão do Node. Comparados com a main peça a peça: 192 casos mudaram e 11 são novos.
- As mudanças do código que os cobrem são as pedidas: cano aberto por dentro (`muzzle-bore.ts`, todas as armas longas, lançadores e silenciadores), gatilho preso ao corpo (`rifle-controls.ts`), pés das miras encostados (`details.ts`) e as 12 redesenhadas.
- Regravar uma vez só, com Node 22, depois da pegada da telha (V3b/V3c), e listar no PR. Antes disso, rever os prints das que mais mudaram fora da 12 (Barrett MRAD, CheyTac, AK-12, AWM).
- F1 liberado: o PR #1045 entrou na main. Trazer a main depois que os agentes terminarem (13 arquivos em comum).

## PR #1048 (aberto em 2026-12-28 a pedido do dono; ele mescla)
- [x] Conflitos com a main: `ad6b72adf` (feito em `../calibre-12-merge`, branch `merge/calibre-12-main`; remover o worktree no fim)
- [x] CI `architecture`: 3 ciclos de tipos quebrados com `fx/hold-types.ts` e `fx/hand-digit.ts` (na árvore, falta enviar)
- [ ] CI `shapes-bench`: custo de desenho das peças novas
- [ ] CI `game-characters-three 1/12`: ver o registro quando a rodada acabar
- [x] Telha com cabo aprovada pelo dono na sala; cabo igual para os dois corpos

- [ ] V7 Luneta com o manequim, primeira pessoa: o `near` da câmera ainda sobe para 1,14–1,8 m e some com parede ou zumbi colado. Esconder só a arma e o corpo no vidro (`optic-view.ts`), como já feito na camada de primeira pessoa.

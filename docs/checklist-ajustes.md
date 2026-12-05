# Checklist de ajustes da sala de teste

Defeitos que o dono achou testando à mão. Cada item fecha só com PR mergeado, teste que guarda a classe (não só o caso)
e print em 1ª e 3ª pessoa quando for de animação ou arma na mão. Marque `[x]` e cite o PR.

Legenda: 🔧 em andamento · 🟡 mergeado, falta o dono conferir na sala · ⏳ na fila.

Esta é a lista única de defeitos: junta o que estava aqui, o arquivo `Validação dos itens` do dono (§8), a validação de itens na mão e líquidos (§9) e as causas já levantadas. Item repetido entre seções foi juntado num só.

## 0. Grupos de mesma causa provável

Defeitos que parecem ser o mesmo, com a causa suspeita de cada grupo. **Confirmada** = vista no código; **suspeita** = hipótese ainda não reproduzida. Corrigir pela causa do grupo, com uma guarda de catálogo que pegue todos os itens do grupo, e não item por item.

| Grupo | Itens | Causa |
|---|---|---|
| A. Mão esquerda e destro/canhoto | §9.1 inteira; §9.2 queijo e "usar o item da outra mão"; §2 calibre 12 (mãos somem, mão esquerda não reengatilha); §1 revólver com a mão errada | **Confirmada:** a peça da mão esquerda é posta sem a pegada da direita (`held-items.ts` `follow()` sem `gripOfItem`/`itemPoseInHand`); HUD e teclas de uso leem só a mão de trabalho; braço do uso só é guiado na mão direita e `hand-uses.json` não é espelhado. Um espelho genérico de pose (destro/canhoto) resolve a classe. |
| B. Mão e item torcidos na pose | §9.1 mão de cabeça para baixo, remédios por cima da mão, lanterna, espada e itens das mesas; §7 sabonete no dorso, escova atravessa o dorso, mãos para o mesmo lado ao lavar, mão do chuveiro gira ao contrário; §2 martelo e machado fora da mão | **Suspeita:** o braço não alcança o alvo e `limitHandToForearm` (`arm-reach.ts`) gira a mão, enquanto o item segue o alvo e não a mão desenhada; pose de uso sem eixo da palma por item. |
| C. Ação que o menu não oferece | §8.1 inteira; §9.2 carta, roupas e tênis, controle remoto, arremessar, saco de lixo na lixeira, panela no fogão; §5 pegar item na geladeira; §7 shampoo debaixo do chuveiro; §6 F1 | **Confirmada em parte:** o menu de ações não tem "usar o que está na mão sobre isto" e muitos móveis não declaram usos; o saco de lixo não cabe na lixeira pelo `fitsInVolume`. A matriz de ações da spec 025 é a guarda do grupo. |
| D. O que fica no ar depois de quebrar | §8.3 inteira; §5 casinha, conteúdo da despensa e do guarda-roupa, base da pia, luminária do poste; §3 marcas de explosão no ar (mesa) e círculos pretos da estante; §9.4 fluidos flutuando | **Suspeita:** quando o apoio quebra, o que estava apoiado ou dentro dele não é reavaliado (conteúdo de contêiner e peças pousadas continuam presos ao lugar), e a marca é projetada na caixa do objeto, não na peça que fica (§12). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): quadro pendurado ([antes](/home/miyazaki/Documents/personal/bugs-prints/D-quadro-pendurado-antes-3p.png)), solto do apoio, cai e nada fica no ar ([depois](/home/miyazaki/Documents/personal/bugs-prints/D-quadro-depois-de-soltar-do-apoio-3p.png)). |
| E. Estrago chapado ou que não marca | §5 poste (círculos chapados), máquina de lavar, porta do forno branca, sofá e colchões sem estrago; §8.4 churrasqueira e cesto em polígonos, faixa cinza na mesa de camping, tapete que se despedaça | **Suspeita:** o estrago não segue o material (furo, lasca e rasgo por material); tecido e estofado tratados como rígidos. |
| F. Peça que quebra e volta | §8.2 espelho de chão e quadros; §5 imagem da TV que não quebra | **Suspeita:** vidro, tela e imagem são uma camada desenhada à parte, que a destruição não remove nem refaz junto com a peça. |
| G. Destruição que não acontece | §8.4 banheiro externo, poço, fogão a lenha, fogareiro, caixa d'água, mesa e bancada gourmet; §8.2 espelho da penteadeira | **Suspeita:** objeto montado sem o destrutível do SDK (mesma raiz do grupo H). |
| H. Fora do SDK, montagem própria ou forma genérica | §8.6 inteira; §8.5 e §3 fogo e fumaça fora do `game-vfx`; §8.7 piscina, deque, caixote; §9.3 taça como copo, lata de tinta, saco de lixo, papel amassado, sabão em pó, caixa de prendedores | **Confirmada em parte:** `paint_can` sem modelo próprio usa a lata genérica; a sala tem veículos, plantas e móveis montados fora do SDK dono (§1, §17). A auditoria `assembly.mjs` e uma guarda de "item sem modelo próprio" pegam a classe. |
| I. Sem profundidade (caixa maciça em vez de casca) | §8.7 banheira; §9.3 balde; §5 porta da máquina de lavar e máquina "não oca" | **Suspeita:** o modelo é um sólido onde devia ser casca com interior. |
| J. Líquido no lugar errado | §9.4 | **Suspeitas:** `hostOf` (`room.ts`) escolhe a peça mais próxima quando a garrafa se parte; `minFilm` de 1 mm em `stains.ts` espalha a poça demais. |
| K. Quadro lento | §6b; §8.8; §3 explosão do carro e do Carl Gustaf | Corpo dormindo custando simulação e fratura de muitos objetos num só quadro; a abertura da sala está no PR #783. |
| L. Veículos | §4 | Frestas e vidros na frente do sedã (branch `fix/seda-d3-d4`); o resto, item por item. |

## 1. Pistolas e revólveres (prioridade pedida pelo dono)

- [ ] 🟡 Pistolas (Five-seveN, Desert Eagle e todas): a recarga não puxa o ferrolho. Entrou no #757; falta o dono conferir na sala.
- [ ] 🟡 Pistolas: a recarga é "muito reta"; falta arco natural (inclinar, soltar o carregador, trazer o novo do cinto, encaixar, puxar o ferrolho). Entrou no #757; falta o dono conferir na sala.
- [ ] 🟡 Revólveres (Colt Python e todos): a mesma mão que segura é a que põe as balas; deve ser a mão de apoio. Entrou no #757; falta o dono conferir na sala.
- [ ] 🟡 Revólveres: o tambor não mostra as câmaras vazias nem as balas carregadas na recarga. Entrou no #757; falta o dono conferir na sala.
- [ ] 🟡 Revólveres: o tambor não gira no tiro e o cão não se mexe. Entrou no #757; falta o dono conferir na sala.
- [ ] 🟡 Revólveres: falta tecla para engatilhar o cão (ação simples). Entrou no #757; falta o dono conferir na sala.
- [ ] 🔧 Mira no botão direito: não se vê a mira da arma; o polegar some ao mirar (pistolas e revólveres nesta frente). A mira da arma entrou no #757; o polegar ao mirar não foi confirmado.
- [ ] 🔧 Falta botão para guardar a pistola no coldre, com animação. O botão e a animação entraram no #757; em 1ª pessoa o coldre ainda tem defeito.

## 2. Outras armas (1ª pessoa)

- [ ] ⏳ Armas longas: o mesmo botão leva a arma às costas pela bandoleira, com animação; sem bandoleira, solta a arma.
- [ ] ⏳ Mira no botão direito em todas as outras armas: a mira da arma não aparece.
- [ ] ⏳ Calibre 12 (CBC Pump): na recarga as duas mãos somem por um momento.
- [ ] ⏳ Calibre 12: ponto da mira solto no ar.
- [ ] ⏳ Calibre 12: na animação, a mão esquerda não reengatilha (a mão da telha não puxa a bomba). Conferir em 1ª e 3ª pessoa.
- [ ] ⏳ Lança-foguete (e todos os lançadores): o míssil não deixa rastro de fumaça, nem mirando para o céu nem atirando reto.
- [ ] ⏳ Martelo com o cabo curvado.
- [ ] ⏳ Machado com a lâmina no ar, fora da mão; conferir o cutelo também.
- [ ] ⏳ Faltam ícones de armas na barra (martelo, machado e cutelo aparecem como barra genérica).

## 3. Explosões, fogo e fumaça

- [ ] 🔧 Explodir o carro trava o jogo: tanque explode e o quadro cai a 5–9 fps por ~2,5 s e fica em 14–25 fps por ~25 s (log `test-room-log (1).ndjson`, t = 426 s). #758 levou o pico a ~16 fps e a fumaça a ~59 fps; a meta é 60 fps também no pico. O PR da peça que só mexeu tirou a refeitura do trimesh no Jolt: o pico foi de 9 a 20 fps na mesma máquina. Ainda falta o resto do pico: raios de confinamento das partículas (~33 %), o passo do Jolt (~15 %), o `prepare` (~16 %) e o desenho (~13 %). O PR do proxy das partículas tirou os raios do ar do pico (fumaça e poeira batem em até 12 caixas do carro; faísca e lasca fina não testam veículo): `raycastInto` de 4,1 % para 0,4 % e `confineMove` de 4,2 % para 0,5 % do pico; na sala Intel, com o carro do teste fora do sedã da cena, o pico foi de 48 fps (média 22,6 ms) a 57 fps (18,9 ms). O teste do carro em chamas nascia dentro do sedã estacionado da cena de clima e media ~280 ms por passo do Jolt (artefato); agora nasce em [8, 0, -4] e falha se a cena puser corpo dentro do carro. O PR das camadas do veículo (#779) separou no Jolt a forma de consulta da forma de simulação: destroço e peça que solta batem nas caixas do proxy (corpo cinemático `vehicleProxy` que segue o casco), o carro parado vira peças fixas `vehiclePiece` que o casco não enxerga mais (só as 3–12 caixas `vehicleStandIn`), lasca menor que 10 cm vira `speck` (só chão e entulho, dorme em 0,2 s). Caso ruim (carro em [2, 0, -4] dentro do sedã, Intel, 3 rodadas): física por quadro de p50 93–218 ms na main para 2 ms; cena normal sem mudança no pico (~59 fps, máx. 203–243 ms contra 240–251 ms) e máx. do resto de 56–133 ms para 24–35 ms. Guarda no CI em unidades de trabalho (peças do carro parado que o casco toca: 0; sem a correção, 16). Falta: o quadro da própria explosão (~250 ms, ~180 ms de física) e a medição na NVIDIA (o Chrome headless não sobe a sala no ANGLE Vulkan da NVIDIA: shaders inválidos).
- [ ] 🟡 Explosão no chão: a cratera abre, mas os destroços (placas grandes, chatas, de cinza uniforme escuro e bege-claro) caem e ficam deitados por cima do buraco, escondendo-o. Também não têm a cor nem a textura do material de onde saíram (grama, terra, asfalto). O buraco tem de continuar visível: destroço pequeno, do material certo, espalhado em volta e na borda, sem tampar a cratera. Print do dono: `Screenshot_20261202_214104.png`. Corrigido na raiz no #766 (destroço de até 14 cm, cor da camada do chão, fora do buraco; guarda de todos os chãos × cargas no CI; print da sala no PR). Falta o dono conferir.
- [ ] ⏳ Míssil na água explode na superfície em vez de entrar.
- [ ] ⏳ Fogo da explosão do míssil dura demais e pisca, alternando por um segundo.
- [ ] ⏳ Som do fogo: começa razoável e, depois de um tempo, troca do nada para um som pior.
- [ ] ⏳ Fogo e fumaça do carro diferentes do fogo e da fumaça do MDF (devem seguir o mesmo SDK, variando por material).
- [ ] ⏳ Estante queimada deixa círculos pretos redondos e chapados no chão.
- [ ] ⏳ Mesa explodida (lança-granada, 1ª pessoa): a marca de explosão fica flutuando no ar em forma de retângulo (painéis pretos verticais no contorno de onde a mesa estava), porque a marca foi projetada na caixa da mesa e não sumiu nem caiu com ela. Mesma classe da estante e do poste: marca de explosão ou queimado só vai em superfície que fica e some com a peça que a recebeu. Prints do dono: `Screenshot_20261203_233835.png` e `Screenshot_20261203_233850.png`.

## 4. Veículos (Sedã médio e conferir a frota)

- [ ] 🟡 Entrar no carro não funcionou. Entrou no #760 (banco do motorista no item do veículo da sala). Falta o dono conferir.
- [ ] 🔧 Porta com camadas sobrepostas; lateral interna da porta feia. Corrigido no #764 (em revisão).
- [ ] 🔧 Curva do para-lama do pneu com cor cinza na frente. Corrigido no #764 (em revisão).
- [ ] 🟡 Vidro traseiro curvado errado; para-brisa da frente com partes transparentes e borrachas cruzando o vidro. Limpador cruzando o vidro corrigido no #764. Vidro traseiro e para-brisa no PR do sedã D3+D4: a linha da coluna da carroceria passava abaixo do pé do vidro, que ficava de pé fora da chapa (até 17 cm no pé); agora a linha passa pelo pé do vidro, o vidro segue a curva da carroceria e a borracha é um tubo que acompanha a borda. A linha da tampa do porta-malas é deitada na pintura ponto a ponto (sem onda). Falta o dono conferir.
- [ ] ⏳ Porta-malas com uma peça no meio do vão.
- [ ] 🟡 Rodas aparecendo dentro, no banco de trás. Corrigido no #773 (banco estreita até 2 cm antes da caixa de roda; sobre ela, pódio com piso para os pés). Falta o dono conferir.
- [ ] ⏳ Lugares das pontas do banco de trás estreitos depois do #773: 0,20 a 0,28 m em `boxy_hatch`, `entry_hatch`, `large_suv` e `midsize_sedan`; o ocupante pode encostar na caixa de roda ou no passageiro do meio. Raiz: o banco à frente do arco no gerador dos carros, com guarda de largura mínima (ou caixa de quadril) por lugar.
- [ ] ⏳ Lugar do meio de trás dos SUVs (`hybrid_suv`, `midsize_suv`, `large_suv`) passou a "ombros" na matriz de encaixe (`fit-matrix.json`) com o banco estreitado do #773.
- [ ] 🟡 Capô e para-choque traseiro: não são ocos, mas deixam fresta entre as peças e dá para ver através do carro (o dono corrigiu a descrição em 2026-12-03). PR do sedã D3+D4: aba sob a folga do capô, carcaça fechando a borda da lente de faróis e lanternas, suporte atrás da placa e pé dos vidros na carroceria; guarda `see-through-fleet-*` nos 30 modelos de carroceria fechada, com ledger que só desce. Falta o dono conferir.
- [ ] ⏳ Antena do rádio solta no ar.
- [ ] 🔧 Engate e peças do para-choque traseiro mal encaixados. Engate em andamento (PR do engate); a fresta do para-choque segue no item do capô.
- [ ] ⏳ Carro na sala (main de 2026-12-03, depois do #767): a porta lateral não abre e os tiros atravessam o carro. Ponto novo, achado pelo dono ao testar a main atualizada.

## 5. Cidade e objetos

- [ ] ⏳ Poste (já "corrigido" em #570, #645, #654, #656, #659, #681, #709 e #724 e ainda errado: só fecha com print da sala de teste no PR): os estragos viram círculos chapados em vez de furo, lasca e concreto exposto; ao ser destruído, a parte de cima com a luminária fica flutuando no ar; marcas de tiro e lascas parecem manchas chapadas; peças (isoladores azuis, vergalhão) soltas no chão; fio pendurado sem ligação.
- [ ] ⏳ Máquina de lavar: não faz barulho nem animação de lavar.
- [ ] ⏳ Máquina de lavar: a porta não tem profundidade (aro e vidro chapados, abertura com bordas erradas). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [porta aberta e tambor oco](/home/miyazaki/Documents/personal/bugs-prints/I-maquina-de-lavar-porta-aberta-tambor-vista-de-cima.png). Tambor refeito em 2026-12-05 (`laundryDrum`, game-interactables-household): parede de ripas, aro, fundo com cubo e três aletas, oco por dentro; teste `washing-drum.test.ts` (reprova no tambor sólido) e varredura `sweep/l-hollow-containers.test.ts` (todos os recipientes da casa; 42 vãos, nenhum maciço). Não há secadora no catálogo.

- [ ] ⏳ Casinha do cachorro destruída: telhado e paredes ficam em pé sobre partes já destruídas em vez de cair.
- [ ] ⏳ Despensa destruída: os itens que estavam dentro ficam flutuando.
- [ ] ⏳ Guarda-roupa destruído: roupas, cabides e caixas ficam flutuando sem o móvel.
- [ ] ⏳ Pia destruída: sobra uma base fina sem apoio de pé segurando a torneira (a torneira só cai depois de destruir essa base).
- [ ] ⏳ Fogão: tiro na porta do forno deixa a porta toda branca.
- [ ] ⏳ TV ligada: a imagem é uma camada à frente da tela, que não quebra com tiro. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): depois dos tiros a tela da TV está `broken` e os cacos de vidro ficam no chão: [TV, micro-ondas, cesto e caixote baleados](/home/miyazaki/Documents/personal/bugs-prints/E-G-materiais-reais-depois-dos-tiros-3p.png); micro-ondas depois de 14 golpes, com a chapa fina rasgada e o miolo à mostra: [micro-ondas rasgado](/home/miyazaki/Documents/personal/bugs-prints/X-micro-ondas-rasgado.png).
- [ ] ⏳ Máquina de lavar com tiro: não é oca e as marcas não parecem tiros.
- [ ] ⏳ Geladeira grande: mirando um item lá dentro e apertando U, não aparece a opção de pegar os itens. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): com a porta aberta, a mira no item lá dentro e E tira a insulina (log `take_contents`; o U não foi exercitado): [mira no item dentro](/home/miyazaki/Documents/personal/bugs-prints/C-geladeira-1-mira-no-item-dentro-1p.png).

- [ ] ⏳ Sofá (poltrona) com muitos tiros: sai a espuma amarela (ficou bom), mas o tecido não mostra nenhum estrago na superfície (furo, rasgo, espuma exposta).
- [ ] ⏳ Colchões da cama com tiros: nenhum estrago na superfície (mesma falha do sofá: estofado/tecido não marca).

- [ ] ⏳ Lixeira: a animação de esvaziar está ruim e o interior não muda (o lixo continua lá dentro depois de esvaziar).

## 6. Comandos

- [ ] ⏳ F1 deve listar todos os botões de ação. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [legenda do F1, com Alt+F e os demais usos](/home/miyazaki/Documents/personal/bugs-prints/C-F1-legenda-das-teclas-com-os-usos.png).

## 6b. Desempenho

- [ ] ⏳ Sala `?area=house_complete` (log `test-room-log (2).ndjson`, Intel ARL): 15–33 fps (mediana 21) por 3,5 min seguidos com a cena parada — 4.299 corpos e só 4 ativos, 151 partículas, 606 marcas, 163 draw calls, 37,5 mil triângulos. O custo é `room.simulate` (≈27 s somados nos quadros lentos) e o desenho (`room.render` + `render.main`, ≈28 s). Corpo dormindo não deveria custar simulação.
- [ ] ⏳ Memória da página em 1,29 GB no fim da sessão (`heapMB`): conferir vazamento.
- [ ] ⏳ O log guarda só as últimas 5.000 linhas: a sessão de 29 min chegou só com os últimos 3,5 min. O log baixado deve ter a sessão inteira (ou resumir as linhas de desempenho repetidas) e avisar quando cortou.

## 7. Higiene e ações com as mãos (1ª pessoa)

- [ ] ⏳ Deitar na cama (casal): em 1ª pessoa aparece uma massa azul imensa na frente da câmera (o próprio corpo/calça visto de dentro); a câmera deitada tem que ver o corpo como os olhos veriam, sem atravessar a malha.

- [ ] ⏳ Lavar a louça: braços tortos.
- [ ] ⏳ Ensaboar: o sabonete fica no dorso da mão em vez da palma.
- [ ] ⏳ Lavar as mãos: braços e mãos apontam sempre para o mesmo lado.
- [ ] ⏳ Escovar os dentes: a escova atravessa o dorso da mão.
- [ ] ⏳ Braço aparece cortado na base da tela (manga termina num corte reto).
- [ ] ⏳ Pegar algo na geladeira ou no armário: o braço sai do ombro e aparece solto, cortado, dentro do móvel.
- [ ] ⏳ Beber água com a mão: não aparece água na mão.
- [ ] ⏳ Chuveiro: ao desligar, o registro gira para o lado certo e a mão gira para o lado errado.
- [ ] ⏳ Shampoo na mão debaixo do chuveiro: o E não oferece usar o shampoo. Vale para todo item que tem uso no lugar onde o jogador está (oferecer a ação de contexto).

## 8. Sala da casa completa (`?area=house_complete`, validação do dono em 2026-12-04)

Provas na sala depois da prova da casa completa (branch `fix/lista-bugs-varredura`, sem PR): [caixa de correio rasgada](/home/miyazaki/Documents/personal/bugs-prints/X-caixa-de-correio-depois-da-prova.png), [persiana rasgada](/home/miyazaki/Documents/personal/bugs-prints/X-persiana-depois-da-prova.png), [poço de pedra com o poço aberto](/home/miyazaki/Documents/personal/bugs-prints/X-poco-depois-da-prova.png), [fonte](/home/miyazaki/Documents/personal/bugs-prints/X-fonte-depois-da-prova.png), [cama quebrada e em repouso](/home/miyazaki/Documents/personal/bugs-prints/X-cama-de-casal-depois-da-prova.png). A prova `house_complete_trials` **falhou** na sala: tiro chegou em 115 de 122 (fora: `fridge_compact`, `oak_like`, `ivy`, três `rose_bush`, `daisy`) e o invariante `kit_energy` (`topple` deu 2,74 J contra 1,91 J da queda).

- [x] Caixa de correio rasgada: as cartas ficavam no ar a 1 m do chão. Causa: as pilhas desenhadas num contentor (`userData.contents`) são filhas da raiz do objeto, não peças, e nada as conferia quando a quebra levava o fundo da caixa. Correção em `packages/game-test-room/src/contents-release.ts` (depois de toda quebra, a pilha que nenhuma caixa desenhada carrega vira item livre e cai; vale para todo contentor de toda sala), teste `contents-release.test.ts`. Prova na sala: [cartas no chão](/home/miyazaki/Documents/personal/bugs-prints/X-caixa-de-correio-depois-da-prova.png).

Pedido do dono: **testes que achem cada classe de defeito no catálogo inteiro**, para não precisar conferir item por item. Cada grupo abaixo fecha com uma guarda de catálogo no CI (não só o item citado) e print da sala.

### 8.1 Interação que falta (o U/E não oferece a ação)
- [ ] ⏳ Penteadeira: as gavetas não abrem, nem com U.
- [ ] ⏳ Escrivaninha: sem interação.
- [ ] ⏳ Caixa térmica: ao tentar abrir, o personagem vai para a frente e nada acontece.
- [ ] ⏳ Caixa de correio: abre, mas não deixa pegar as cartas que estão dentro. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): abre a aba, pega a carta (log `take_contents`) e lê com F: [carta na mão](/home/miyazaki/Documents/personal/bugs-prints/C-carta-caixa-de-correio-2-carta-na-mao-1p.png), [lendo](/home/miyazaki/Documents/personal/bugs-prints/C-carta-caixa-de-correio-3-lendo-1p.png).
- [ ] ⏳ Roupas e tênis: U não oferece vestir nem trocar de roupa (também na validação de itens na mão). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR), camiseta: [vestindo 1ª](/home/miyazaki/Documents/personal/bugs-prints/C-vestir-camiseta-2-vestindo-1p.png), [vestindo 3ª](/home/miyazaki/Documents/personal/bugs-prints/C-vestir-camiseta-3-vestindo-3p.png); tênis (F oferece "vestir" e o registro marca `wore`): [calçando 1ª](/home/miyazaki/Documents/personal/bugs-prints/C-calcar-sapato-1p.png), [calçando 3ª](/home/miyazaki/Documents/personal/bugs-prints/C-calcar-sapato-3p.png). Corrigido em 2026-12-05: cada peça tem o uso da parte do corpo que cobre (`wear_feet`, `wear_head`, `wear_eyes`, `wear_hands`, `wear_legs`, `wear_back`, `wear`), o corpo se abaixa quando o uso desce ao pé, e em 3ª pessoa o alvo da mão parte dos olhos do corpo (antes, da câmera da boom, 5 m acima). Varredura `game-items-goods/tests/sweep/l-wearables.test.ts`. Roupa vestida em 2026-12-05: o avatar tem uma camada de roupa (`createOutfit`, `game-characters-three`, `avatar.outfit`, igual para todo personagem): a peça sai da mão e é desenhada na parte do corpo que cobre, com a forma exata dela (camiseta no tronco e nos braços, calça nas pernas, tênis no pé trocando o sapato, capacete na cabeça, óculos nos olhos, luvas nas mãos, bolsa nas costas), segue o osso nas duas câmeras, e em 1ª pessoa o que cobre braço, mão, cabeça ou olhos some do olho junto com a parte; `room.takeOff(id)` tira a peça e devolve o item ao chão, e `room.worn` lista o que está vestido. O uso de vestir diz as partes que a peça cobre (`effect.params.slots`): macacão, uniforme, traje de bombeiro, de apicultor e capa de chuva vestiam só tronco e braços e agora vestem as pernas também (5 itens achados pela varredura). Testes: `game-characters-three/tests/outfit.test.ts`, varredura `tests/sweep/outfit-wearables-sweep.test.ts` (todo vestível do catálogo, 3ª e 1ª pessoa) e `game-test-room/tests/worn-outfit.test.ts`. Provas na sala: [camiseta](/home/miyazaki/Documents/personal/bugs-prints/J-roupa-camiseta-vestida-no-corpo-3p.png), [tênis em 3ª](/home/miyazaki/Documents/personal/bugs-prints/J-roupa-tenis-calcado-no-pe-3p.png), [tênis olhando para baixo](/home/miyazaki/Documents/personal/bugs-prints/J-roupa-tenis-no-pe-olhando-para-baixo-1p.png), [capacete](/home/miyazaki/Documents/personal/bugs-prints/J-roupa-capacete-na-cabeca-3p.png), [luvas em 1ª](/home/miyazaki/Documents/personal/bugs-prints/J-roupa-luvas-nas-maos-1p.png). Limite: a peça é uma casca simples da cor do item (sem estampa, gola ou textura); o boné de obra é uma cúpula com aba; em 1ª pessoa a luva só muda a cor da mão (não há modelo de luva); roupa tirada volta ao chão, sem animação de despir.
- [ ] ⏳ Fogareiro: não acende.
- [ ] ⏳ Fonte: sem interação.
- [ ] ⏳ Mesa e bancada gourmet: não interagem.
- [ ] ⏳ Sauna: a ação de sentar atravessa a porta em vez de abri-la.

### 8.2 Espelho, vidro e quadro
- [ ] ⏳ Espelhos (penteadeira, espelho de chão e os demais) não refletem.
- [ ] ⏳ Espelho da penteadeira não quebra com tiro. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR), espelho de parede de `?area=house_complete`: o vidro estilhaça em 21 cacos e cai, mas a chapa de alumínio (0,6 × 0,9 × 0,03 m, única peça ancorada) segue na parede depois de 240 golpes e tiros (`damaged`, hp 1/1563, 120 furos de 13 mm), então o espelho nunca cai inteiro: [chapa na parede](/home/miyazaki/Documents/personal/bugs-prints/D-espelho-segue-na-parede-depois-de-240-golpes-3p.png). Causa raiz: o desenho (`FURNITURE.mirror`) era uma chapa de 3 cm que fazia de moldura e fundo, e o espelho da penteadeira (`vanity_table`) era uma chapa de aço de 1,5 cm sem vidro; os dois passam agora por `drawMirrorPanel` (fundo de 1 cm, vidro de 4 mm colado, quatro barras de moldura), com teste que reprova no desenho antigo. A moldura ficava presa no ar depois do fundo quebrar porque `holdLooseGroups` (`hold-loose.ts`) prendia à parede toda peça a até 2 cm do fundo do grupo; agora prende só o que está rente ao fundo (`BACK_FLUSH`, 2 mm) e o resto pende dele pelas juntas, com teste que reprova no código antigo. Na sala, depois do conserto, o fundo e o vidro quebram e a moldura, os cacos e o fundo ficam todos no chão: [espelho quebrado, tudo no chão](/home/miyazaki/Documents/personal/bugs-prints/D-espelho-cai-3p.png). Resta, no motor (`engine-pieces.ts`, decisão do dono): o grupo sem apoio só cai porque a sala o solta (`brokenChecked`) e registra "ERRO: ficou sem apoio depois de quebrar"; o motor não derruba sozinho um grupo sem âncora.
- [ ] ⏳ Espelho de chão: o vidro quebra e depois volta; a moldura de madeira não sofre nada (`Screenshot_20261203_234842.png`).
- [ ] ⏳ Quadros (todos): quebram em pedaços brancos, depois voltam inteiros e se separam da madeira.

### 8.3 Destruição: o que fica no ar ou não cai
- [ ] ⏳ Mesa de jantar redonda: quebrei a base e o tampo não caiu (`Screenshot_20261203_234656.png`).
- [ ] ⏳ Banheiro externo explodido: um pedaço de madeira fica no ar (`Screenshot_20261203_235754.png`).
- [ ] ⏳ Árvore pequena flutuando (`Screenshot_20261204_000514.png`).
- [ ] ⏳ Ar-condicionado de parede flutuando no céu.

### 8.4 Destruição que não acontece ou sai errada
- [ ] ⏳ Banheiro externo: explodir não quebra nem pega fogo (`Screenshot_20261203_235530.png`).
- [ ] ⏳ Poço: explodir não faz nada (`Screenshot_20261203_235614.png`). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): depois dos golpes o poço perde blocos de pedra e vigas do telhado e o vão segue aberto: [poço sendo destruído](/home/miyazaki/Documents/personal/bugs-prints/X-poco-sendo-destruido.png).
- [ ] ⏳ Fogão a lenha: nem tiro nem explosão fazem nada.
- [ ] ⏳ Fogareiro: não se destrói.
- [ ] ⏳ Lareira: se destrói de forma errada; explodida fica horrível (`Screenshot_20261203_235459.png`).
- [ ] ⏳ Churrasqueira e bancada gourmet (grande e pequena): degraus tortos no topo, "rampa" de tijolo solta ao lado da gaveta preta e pedra cinza solta perto do pé. Causa raiz: (1) a bancada gourmet era alvenaria `stone` sem unidade de tijolo, então a montagem juntava as fiadas em lajes (uma peça de 582 kg) e deixava soltos os blocos que por acaso cabiam num tijolo; (2) o carvão (blocos girados, 30 % cinza) e os canos do sifão cabiam no tamanho do tijolo e viravam peças-tijolo avulsas (a "pedra cinza solta"); (3) o capelo da churrasqueira recuava 5 cm e 12 cm em x e 10 cm e 20 cm em z, fora de qualquer múltiplo do tijolo, com fiadas de 6 cm. Correção na origem: `gourmetMasonry` agora é `brick` com `BRICK_SIZE` como a churrasqueira; `isUnitBlock` (`assembly/cluster.ts`) só aceita bloco reto e com altura e largura de tijolo (carvão girado entra na bandeja, cano não é tijolo); o capelo recua meio tijolo (x) e um tijolo de largura (z) a cada 2 fiadas de 7,5 cm, com a junta alternando entre os degraus (`bricks(..., startsWithHalf)`), e a chaminé para rente ao último degrau; bases e câmaras em fiadas inteiras do tijolo padrão. Teste: `tests/barbecue-masonry.test.ts` (3 tipos: tijolos padrão, fiadas niveladas e ligadas, nenhum bloco fora de fiada, todas as peças ligadas e apoiadas, degraus do capelo ≥ um tijolo), falha no código antigo. Provas na sala: [churrasqueira](/home/miyazaki/Documents/personal/bugs-prints/H-churrasqueira-tijolos-frente-3p.png), [capelo](/home/miyazaki/Documents/personal/bugs-prints/H-churrasqueira-capelo-3p.png), [base](/home/miyazaki/Documents/personal/bugs-prints/H-churrasqueira-base-3p.png), [bancada gourmet](/home/miyazaki/Documents/personal/bugs-prints/H-bancada-gourmet-frente-3p.png), [base da bancada](/home/miyazaki/Documents/personal/bugs-prints/H-bancada-gourmet-base-3p.png), [bancada pequena](/home/miyazaki/Documents/personal/bugs-prints/H-bancada-gourmet-pequena-lado-3p.png). Decisão de projeto, não defeito: a gaveta de cinzas e a grelha seguem como peças de aço soltas do tijolo, e a junta de 6 mm deixa ver o fundo nas quinas.
- [ ] ⏳ Lareira: os tijolos fora do padrão (o inspetor mostra `Lareira › brick_10` com 77,2 kg; um tijolo da churrasqueira, `brick_26`, 4,2 kg). Causa raiz: `bricks()` (`game-interactables-household`, `builders/outdoor.ts`), o assentador da lareira, da chaminé e da churrasqueira, desenhava uma lâmina por fiada inteira (1,24 × 0,07 × 0,45 m) e a montagem do objeto (`assembly/cluster.ts`) juntava as lâminas em no máximo 18 peças (30 na churrasqueira), então cada peça `brick_N` era um bloco de várias fiadas e de 4 a 77 kg, nunca um tijolo. Agora `bricks()` assenta o tijolo padrão do SDK de alvenaria (`BRICK_SIZE` = 23 × 7,5 × 11 cm, a unidade de `brick_wall_plastered`) em aparelho corrido (a meia vara desloca uma fiada sim, outra não; o fechamento é cortado) e a montagem faz de cada unidade uma peça sua: a lareira tem 684 peças (a maioria tijolo de ~3 kg), a churrasqueira 525. Vale para os quatro objetos assentados assim (lareira, chaminé, churrasqueira, bancadas gourmet). Teste: `game-interactables-household/tests/masonry-bricks.test.ts` (reprova no código antigo: 17 peças de alvenaria, nenhuma do tamanho do tijolo). Custo de desenho aceito por nome: `household/bbq`, `fireplace`, `gourmet_counter`, `gourmet_counter_small` (mais triângulos, as mesmas chamadas de desenho); goldens movidos: as 8 chaves `household/{bbq,fireplace,gourmet_counter,gourmet_counter_small}:{high,game}`. Decisões de projeto: a massa da churrasqueira passou de 400 para 1400 kg (o que os tijolos pesam); o enchimento da lareira (laje do piso, lajotas, painel da caixa de fogo, tampa da chaminé) segue em poucas peças de laje.
- [ ] ⏳ Churrasqueira: o tiro gera polígonos grandes com furos pequenos; explodida quebra por completo de uma vez (`Screenshot_20261203_235948.png`).
- [ ] ⏳ Cesto de roupa: o tiro vira polígonos retangulares e ele não se destrói (`Screenshot_20261204_000238.png`). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): tiros no cesto saem em ripas de madeira, com furos pequenos: [cesto e caixote baleados](/home/miyazaki/Documents/personal/bugs-prints/E-G-materiais-reais-depois-dos-tiros-3p.png) (o cesto não se destrói com 7 tiros de 9 mm: segue só avariado). A tampa não abria na sala: a entrada do catálogo da sala (`roomItemOf`, `game-test-room`) copiava `item.animations` ao montar o catálogo, antes de a peça ser desenhada, e a tampa só é conhecida depois do desenho (`furnitureSpec.openings`), então `room.leaves` ficava vazio; agora a entrada lê o getter do item ao vivo (vale também para a caixa d'água e para toda peça com tampa ou gaveta lida do desenho), com teste que reprova no código antigo. Prova na sala (`?area=house_complete`, `leaves` = plain_15 e plain_16, abertura 1): [cesto com a tampa aberta, de cima](/home/miyazaki/Documents/personal/bugs-prints/I-cesto-de-roupa-aberto-de-cima.png). Dobradiça em 2026-12-05: a tampa redonda tocava a borda num ponto e parecia solta; `drawLidHinge` desenha o bloco da dobradiça no eixo (cesto e caixa d'água), com teste `lid-hinge.test.ts` e varredura `l-hinged-openings.test.ts` (as duas únicas tampas rotativas do catálogo de móveis).
- [ ] ⏳ Caixa d'água: não se destrói direito (`Screenshot_20261204_000757.png`).
- [ ] ⏳ Fonte: quebra errado.
- [ ] ⏳ Tapete: o tiro desfaz o tapete em pedaços (tecido não deveria se despedaçar).
- [ ] ⏳ Mesa de camping: o tiro deixa uma faixa cinza na superfície.
- [ ] ⏳ Mesa e bancada gourmet: não quebram.

### 8.5 Fogo e fumaça fora do SDK
- [ ] ⏳ Fogueira, lareira e churrasqueira: fogo e fumaça fora do padrão 3D do SDK de efeitos (devem usar o mesmo fogo do `game-vfx`, variando por material). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR), [fogueira acesa, fogo do `game-vfx`](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-da-fogueira-vfx-3p.png), [lareira acesa](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-lareira-3p.png), [churrasqueira acesa](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-churrasqueira-3p.png). Causa raiz: o emissor `fire`/`smoke` dos móveis (`game-interactables-three`, `effects.ts`) mandava ao mundo de efeitos do host uma partícula `particle_glow`/`particle_puff` por vez (sprites aditivos: a nuvem de pontos), em vez de acender o fogo do SDK; o fogo 3D do `game-vfx` (`volumetric_fire`, chamas e fumaça em malha) só era usado pelos veículos e pelas partes que queimam. Agora cada emissor acende um `volumetric_fire` (e a fumaça, um `volumetric_smoke`, novo no `game-vfx`: a fumaça do fogo sem as chamas, com `smokeScale`, `smokeHeat` e `smokeColor`) do mundo do host por emissor, que o apaga quando o emissor para ou se muda (`SustainedFires`, `sustained-fire.ts`); sem mundo de efeitos do host segue o desenho antigo, só como reserva. Vale para fogueira, lareira, churrasqueira, fogão a lenha e todo emissor `fire`/`smoke` do kit. Teste: `game-interactables-three/tests/sustained-fire.test.ts` (reprova no código antigo: mandava `particle_glow`/`particle_puff`) e `game-vfx/tests/volumetric-smoke.test.ts`. Prova na sala (`?area=house_complete`, sem PR): [lareira](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-lareira-3p.png), [fogueira](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-da-fogueira-vfx-3p.png), [churrasqueira](/home/miyazaki/Documents/personal/bugs-prints/H-fogo-churrasqueira-3p.png). Decisão de projeto, não defeito: a cor da fumaça é um cinza único dos móveis (o emissor não diz o combustível: madeira ou carvão); variar por material pede o combustível no `ActiveEmitter`.

### 8.6 Peça fora do SDK, repetida ou que nem devia estar na sala
- [ ] ⏳ Carro, carro pequeno e moto da sala feitos fora do SDK de veículos: tirar da sala (o veículo vem do `game-vehicles-fleet`).
- [ ] ⏳ Bicicleta fora do SDK: remover e usar a do SDK.
- [ ] ⏳ Árvores, plantas e arbustos locais: eliminar os que não são do SDK de plantas e trazer do `game-vegetation-species`; depois melhorar o desenho.
- [ ] ⏳ Edícula: não devia existir aqui. Edícula é um cômodo da casa, e o que está na sala está totalmente errado.
- [ ] ⏳ Móveis repetidos na sala: mesa de escritório e mesa de escritório grande, estante de livros e mesa de jantar aparecem mais de uma vez.
- [ ] ⏳ Piscina repetida.
- [ ] ⏳ Mesa externa com o mesmo desenho de todas as outras mesas; mesa e bancada gourmet com estilo totalmente diferente do resto.

### 8.7 Modelo errado (forma, profundidade)
- [ ] ⏳ Piscina totalmente errada (`Screenshot_20261204_000826.png`).
- [ ] ⏳ Banheira sem profundidade (`Screenshot_20261204_000954.png`). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [banheira vista de cima](/home/miyazaki/Documents/personal/bugs-prints/I-banheira-vista-de-cima.png).
- [ ] ⏳ Escorregador virado para dentro (`Screenshot_20261204_001408.png`).
- [ ] ⏳ Caixote é uma caixa lisa. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [caixote ripado e aberto, de cima](/home/miyazaki/Documents/personal/bugs-prints/I-caixote-vista-de-cima.png).
- [ ] ⏳ Deque horrível. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [deque de tábuas depois da prova da casa completa](/home/miyazaki/Documents/personal/bugs-prints/X-deque-depois-da-prova.png).

### 8.8 Log e desempenho (`test-room-log (4).ndjson`)
- [ ] ⏳ Física criando energia (invariante `kit_energy`): a regra `goOverIfBalanced` deu 0,26 J à churrasqueira (`bbq_136`), cuja queda valia 0,0002 J; a regra `topple` deu 0,068 J a um destroço (`debris#256`), cuja queda valia 0,059 J.
- [ ] ⏳ Sala a 35 fps de mediana, com mínimo de 3 fps (354 segundos medidos); o tempo vai para `room.simulate`.
- [ ] 🔧 Lag na abertura da sala (`test-room-log (3).ndjson`, t = 12–14 s): 5 quadros de 0,7 a 1,9 s, todos em `room.render`/`render.main`, enquanto as áreas carregam (clima, veículos, multidão). Corrigido na spec 024 P1 (PR #783): todo módulo e área carregado é aquecido antes do primeiro desenho (`invalidateWarmUp`); guarda `warmup-on-module.test.ts`. Medido na sala: o maior quadro da fase "Preparando a imagem" cai de 1,7–2,1 s para 0,8–0,95 s; ainda não zerou. Falta o dono conferir.
- [ ] ⏳ Lag em toda a sessão (3): mediana de 52 fps, mas 45 de 170 segundos abaixo de 30 fps; o tempo vai para `room.simulate`.
- [ ] ⏳ Travada no Carl Gustaf (`test-room-log (4).ndjson`, t = 976,7 s): um disparo quebra muitos objetos no mesmo quadro (despensa em 19 pedaços por peça, casinha em 22 a 24, churrasqueira em 45, sacos de lixo, guarda-roupa). Daí vêm quadros de 300 a 510 ms em `room.simulate`. A fratura de muitos objetos tem de ser espalhada por vários quadros, sem perder pedaço.

## 9. Itens na mão e líquidos (validação do dono em 2026-12-04, prints `Screenshot_20261204_1614*` a `_1617*` no projeto)

Pedido do dono: como são várias correções parecidas, **criar testes que varram todos os itens do catálogo** e achem cada classe abaixo (pegada errada, mão esquerda errada, ação ou animação de uso faltando, líquido fora do lugar), para corrigir no futuro e pegar o mesmo defeito em outros itens. Cada grupo fecha com uma guarda de catálogo no CI, não só com o item citado.

**Requisito geral do dono:** toda animação tem versão destro e canhoto, conforme a escolha do jogador (vale para todas as animações, inclusive as de arma, e para os defeitos de mão abaixo). A guarda de catálogo confere as duas versões.

### 9.1 Pegada e mão esquerda
- [ ] ⏳ Ao pegar as coisas, a mão vira de cabeça para baixo. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): copo e garrafa de pé [3ª](/home/miyazaki/Documents/personal/bugs-prints/B-copo-e-garrafa-de-pe-3p.png); panela pelo cabo e taça [1ª](/home/miyazaki/Documents/personal/bugs-prints/B-panela-e-taca-cabo-na-mao-1p.png), [3ª](/home/miyazaki/Documents/personal/bugs-prints/B-panela-e-taca-cabo-na-mao-3p.png); balde pela alça e lata de pé [3ª](/home/miyazaki/Documents/personal/bugs-prints/B-balde-e-lata-de-pe-3p.png). Causa e correção (2026-12-05, sala, aguardando conferência do dono): a peça era posta com a barra (alça do balde, cabo da panela, haste da taça) ao longo dos dedos e o dedo atravessava o sólido; agora `gripOnBar` leva a barra para o oco do punho (`HAND_FIST`), atravessada na mão, fora de todo dedo, e a peça segue a mão que o braço de fato alcançou (`seatInReachedHand`). A garrafa fica à frente da palma, longe do antebraço. Testes: `game-player/tests/item-grip.test.ts` e `game-characters-three/tests/hand-grip-real-room.test.ts`. A lata ainda sem medida própria.
- [ ] ⏳ Mão esquerda sempre errada; com as duas mãos ocupadas, a da esquerda segura errado. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): uma coisa em cada mão, destro [1ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-na-mao-1p.png), [3ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-na-mao-3p.png) e canhoto [3ª](/home/miyazaki/Documents/personal/bugs-prints/A-canhoto-na-mao-3p.png).
- [ ] ⏳ Todos os itens das mesas com pegada e animação incorretas (a espada é o pior caso).
- [ ] ⏳ Lanterna com pegada incorreta.
- [ ] ⏳ Remédios ficam por cima da mão.
- [ ] ⏳ Soltar as facas: elas continuam na mão e duplicam.
- [ ] ⏳ Atirando com a arma e um prato na mão esquerda, recarreguei e apareceu um terceiro braço.

### 9.2 Ação ou animação de uso faltando ou errada
- [ ] ⏳ Queijo não tem animação de comer. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): destro, Alt+F com o queijo na mão esquerda: [1ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-come-queijo-1p.png), [3ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-come-queijo-3p.png). Canhoto (`?hand=left`): pega com a esquerda ([3ª](/home/miyazaki/Documents/personal/bugs-prints/A-canhoto-na-mao-3p.png)), e come com o queijo na boca: [1ª](/home/miyazaki/Documents/personal/bugs-prints/A-canhoto-come-queijo-1p.png), [3ª](/home/miyazaki/Documents/personal/bugs-prints/A-canhoto-come-queijo-3p.png). Pegada corrigida em 2026-12-05 (sala, aguardando conferência do dono): o queijo vai à boca do rosto (`avatar.mouth()`, agora com lábios), a mão fecha ao redor dele (`HAND_FIST`) e o teste `hand-grip-real-room.test.ts` mede a distância queijo-boca, o queijo no volume da palma e o espelho esquerda/direita. Mão esquerda corrigida na causa (2026-12-05, 2ª rodada): a chave de uso espelhada deixava o queijo igual nas duas mãos e a pegada esquerda o deita ao contrário, então os dedos apontavam para longe da boca e o punho cobria os lábios; `itemPoseForLeftUse` (game-player) parte da mão direita espelhada e põe o item pela pegada da esquerda. `hand-bite-real-room.test.ts` mede a ponta da mordida (menos de 2 cm da boca), a mão fora da boca e o queijo apontando para ela, nas duas mãos e nas duas vistas. Antes/depois: [caso 1](/home/miyazaki/Documents/personal/bugs-prints/A-queijo-caso-1-antes-depois.png), [caso 2](/home/miyazaki/Documents/personal/bugs-prints/A-queijo-caso-2-antes-depois.png). Prova de que o teste final falha no código velho (sem `holdOnLeftHand`): mão esquerda, ponta do queijo a 7,8 cm da boca em 3ª e 7,2 cm em 1ª (limite 2 cm; antes da correção, com o critério anterior, 12,4 e 11,7 cm); a direita, 1,8 e 1,9 cm. Primeira pessoa: a boca fica 1,4 cm atrás do plano do olho, então a ponta do queijo na mordida está fora da tela (ndc y de -2) e o punho ocupa 33% dela; não há como ver a ponta nos lábios sem baixar a câmera, e o teste mede a ponta enquanto está na tela (a mão não a esconde nem passa de 25% da tela). Tentei inclinar o queijo (rotação z de -0,9 nas chaves de `eat_food`) para a ponta subir e o punho ficar abaixo: em 1ª o queijo aparece inteiro, mas em 3ª o punho cobre a boca; revertido. Varredura de boca (`tests/sweep/mouth-sweep.test.ts`): ponta, dedos fora dos lábios e pontaria dos itens compridos; 11 ids ainda falham e estão em `mouth-sweep-known.json` com o motivo (a chave de uso ancora o meio do item, não a ponta). Pendentes: boca com olhar muito para baixo (pose de uso só gira em yaw), 92 itens do `hand-grip-known.json`, tampa do torso em 1ª, carta a 30-40 cm, panela no fogão, copo e lata em 1ª.
- [ ] ⏳ Não há botões para usar o item da outra mão. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): copo na direita, queijo na esquerda, Alt+F come o queijo: [1ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-come-queijo-1p.png), [3ª](/home/miyazaki/Documents/personal/bugs-prints/A-destro-come-queijo-3p.png); legenda: [F1](/home/miyazaki/Documents/personal/bugs-prints/C-F1-legenda-das-teclas-com-os-usos.png).
- [ ] ⏳ Sabonete com animação incorreta (o sabonete fica no dorso da mão: ver §7).
- [ ] ⏳ Papel higiênico com animação incorreta: deveria assoar o nariz ou ir ao banheiro.
- [ ] ⏳ Desenroscar a garrafa de água: animação incorreta.
- [ ] ⏳ Despejar: animação incorreta; na taça de vinho o botão despejar não aparece.
- [ ] ⏳ Lata de tinta tem a função de beber, e ao despejar dela caem gotas.
- [ ] ⏳ Controle remoto sem funções e sem dizer de qual aparelho é.
- [ ] ⏳ Carta não tem opção de ler (a caixa de correio, que abre mas não deixa pegar a carta, está na §8.1). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [carta lida com F (`use_item: ler`)](/home/miyazaki/Documents/personal/bugs-prints/C-carta-caixa-de-correio-3-lendo-1p.png).
- [ ] ⏳ Alguns itens deveriam ter a opção de arremessar com o mouse.
- [ ] ⏳ Saco de lixo: colocar no lixo não deu certo.
- [ ] ⏳ Com a panela na mão, não há opção de colocar no fogão. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): U lista "Pôr Frigideira na boca do fogão" e a panela fica na boca: [menu](/home/miyazaki/Documents/personal/bugs-prints/C-panela-fogao-1-menu-poe-na-boca-1p.png), [na boca 1ª](/home/miyazaki/Documents/personal/bugs-prints/C-panela-fogao-2-panela-na-boca-1p.png), [na boca 3ª](/home/miyazaki/Documents/personal/bugs-prints/C-panela-fogao-3-panela-na-boca-3p.png) (a panela assenta inclinada sobre a grelha). Menu das bocas em 2026-12-05: cada entrada diz a boca ("fundo esquerda", "frente direita", "embaixo" para o forno), e a mesma regra vale para portas, gavetas, assentos e cartas (`instancePlaces`); varredura `game-interactables-household/tests/sweep/l-instance-names.test.ts`.
- [ ] ⏳ Não existe receita de café: o café em pó não é ingrediente de nenhuma receita ("qual a combinação do café").

### 9.3 Forma do item
- [ ] ⏳ Taça de vinho com formato de copo. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [taça com haste e pé](/home/miyazaki/Documents/personal/bugs-prints/H-itens-novos-modelos-taca-lata-papel-saco-sabao-prendedores.png).
- [ ] ⏳ Papel amassado quadrado. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [papel amassado irregular](/home/miyazaki/Documents/personal/bugs-prints/H-itens-novos-modelos-taca-lata-papel-saco-sabao-prendedores.png).
- [ ] ⏳ Balde sem profundidade. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [balde aberto, de cima](/home/miyazaki/Documents/personal/bugs-prints/I-balde-vista-de-cima.png).
- [ ] ⏳ Saco de lixo sem formato de saco de lixo. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [saco com boca amarrada](/home/miyazaki/Documents/personal/bugs-prints/H-itens-novos-modelos-taca-lata-papel-saco-sabao-prendedores.png).
- [ ] ⏳ Caixa de prendedores de roupa não aparece. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [caixa de prendedores](/home/miyazaki/Documents/personal/bugs-prints/H-itens-novos-modelos-taca-lata-papel-saco-sabao-prendedores.png).
- [ ] ⏳ Sabão em pó não aparece como sabão em pó (a embalagem não diz o que é). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [caixa de sabão em pó](/home/miyazaki/Documents/personal/bugs-prints/H-itens-novos-modelos-taca-lata-papel-saco-sabao-prendedores.png).
- [ ] ⏳ Lata de tinta, ao quebrar, estica partes. Pista: `paint_can` não tem modelo próprio e usa a forma genérica de lata.

### 9.4 Líquidos
- [ ] ⏳ Tiro na garrafa de água que estava embaixo da mesa: a água saiu de onde a garrafa estava em cima (posição antiga). Mesmo com a garrafa de óleo. Pista (hipótese, não reproduzida): `hostOf` em `packages/game-test-room/src/room.ts` escolhe a peça mais próxima quando a garrafa se parte. Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): garrafa jogada, caída e baleada, a água sai ao lado dela (a ~6 cm): [garrafa e poça](/home/miyazaki/Documents/personal/bugs-prints/J-garrafa-baleada-depois-de-cair-o-liquido-onde-ela-esta.png).
- [ ] ⏳ A água espalhada fica ridícula (poça enorme, sem forma de líquido). Pista: o `minFilm` de 1 mm em `packages/game-fluids/src/stains.ts` (água real fica com 3 a 5 mm). Prova na sala (branch `fix/lista-bugs-varredura`, sem PR): [poça pequena junto da garrafa](/home/miyazaki/Documents/personal/bugs-prints/J-garrafa-baleada-depois-de-cair-o-liquido-onde-ela-esta.png).
- [ ] ⏳ Alguns fluidos têm formato redondo e reto e flutuam no ar.

### 9.5 Causas já achadas (levantamento de 2026-12-04, main `4d8adef`, nada corrigido)
- Item da mão esquerda segura errado: `follow()` em `packages/game-test-room/src/held-items.ts` põe a peça da outra mão com a origem e a rotação da mão, sem `gripOfItem`/`itemPoseInHand` do `game-player` (que a mão de trabalho usa); também não há alcançar/fechar/levantar (`planTakeSequence`), só o gesto `stow`.
- Sem botões de uso para o item da outra mão: o HUD e as teclas F/C/V em `room.ts` leem só `entries.held?.uses` (mão de trabalho); a peça de `offHand` nunca é consultada.
- Comer com a mão esquerda sem animação: `reachAvatar` e `useInView` em `room.ts` só guiam o braço com `heldHands.hand === 'R'`; as chaves de `hand-uses.json` estão em coordenadas da mão direita e não são espelhadas (é a mesma causa do requisito destro/canhoto).
- Saco de lixo na lixeira: o uso `put_in` da lixeira (`trashBin` em `game-interactables-household/src/builders/yard.ts`) exige tampa aberta e `fitsInVolume`; o `full_trash_bag` (0,35 × 0,5 × 0,25 m) não cabe na lixeira com as paredes, e `host.hand()` só enxerga a mão de trabalho. Falta confirmar na sala qual dos dois barrou.
- Panela no fogão: o menu de ações (`action-menu.ts`) não tem "pôr o que está na mão sobre isto", e o fogão não declara uso para as bocas. Ação faltando no SDK de móveis.
- Café: `game-items-goods/src/data/known-gaps.json` já registra `coffee` como "não é ingrediente de nenhuma receita".
- A investigar: mão de cabeça para baixo (suspeita: o braço não alcança e `limitHandToForearm` em `game-characters-three/src/arm-reach.ts` gira a mão, enquanto o item segue o alvo e não a mão desenhada); terceiro braço na recarga da calibre 12 com prato na esquerda (suspeita: `dual-reload` pega a mão esquerda enquanto `offHand.targets` também a usa).

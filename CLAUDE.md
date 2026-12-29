# AdA Technology Game Kit — regras do projeto

O kit é a base de **todo jogo** (ZombiAdA e qualquer outro). Este arquivo é o resumo que todo modelo lê; o texto completo de cada regra,
com o histórico e os detalhes, está em [`specs/regras/`](specs/regras/). **Antes de mexer numa área, leia a regra dela** (a tabela abaixo diz
qual). As regras valem inteiras: o resumo não tira nada do texto completo. As regras gerais de todo jogo do dono (§17 e §18 nasceram lá) ficam no
repositório `ia`, em `rules/games.md` (`~/.claude/rules/games.md` na máquina dele); as daqui as detalham para o kit.

## Regras (resumo; completas em `specs/regras/`)

| § | Regra | Em uma frase | Texto completo |
|---|---|---|---|
| 1 | **SDK primeiro** | Procure no SDK (`packages/*`, README e skill da área), depois nas entregas dos times; porte a entrega igual, nunca "parecido"; só crie o que não existe, e crie no pacote dono antes de usar no jogo. Cada peça vem do SDK dono, importada; parede sempre `wallPiece` (como as casas). | [01](specs/regras/01-sdk-primeiro.md) |
| 2 | **Motor genérico** | Núcleo não conhece o ZombiAdA; conteúdo reaproveitável em pacote de conteúdo (`-fleet`, `-residential`...), conteúdo de um jogo no repositório do jogo; teste do GTA; mundo normal primeiro; tudo configurável; three.js só em `*-three`. | [02](specs/regras/02-motor-generico.md) |
| 3 | **SDKs se compõem** | Um SDK usa os outros (a casa usa destruição, móveis, itens, vegetação); o jogo só junta; regra estrutural num SDK de regras, nunca em mundos isolados. | [03](specs/regras/03-sdks-se-compoem.md) |
| 4 | **Testes: contrato genérico** | `game-test-room` e `game-contracts` só têm contratos; o específico vai no pacote da lib e num `examples/<lib>-test-area` (`?area=`). | [04](specs/regras/04-testes-contratos.md) |
| 5 | **Animação: todas as câmeras** | Animação, pose, IK, arma na mão ou bug visual: validar em primeira e terceira pessoa, parado/andando, mira alta/reta/baixa, uma arma por família, com print por câmera. | [05](specs/regras/05-animacao-todas-as-cameras.md) |
| 6 | **Física: 21 critérios** | Nenhum objeto pronto sem os 21 critérios testados na sala com print. | [docs/criterios-fisica-objetos.md](docs/criterios-fisica-objetos.md) |
| 7 | **Veículos** | O tiro acerta o desenhado; marca é filha da peça; todo vidro é peça de vidro; teste de aceitação na frota inteira. | [07](specs/regras/07-veiculos.md) |
| 8 | **Memória** | O que sai da cena para sempre passa por `discardObject3D`/`releaseObject3D` (`game-shapes-three`); listas esquecem o que saiu; `leak.mjs` barra a volta. | [08](specs/regras/08-memoria.md) |
| 9 | **Testes de GPU e navegador** | Nunca no CI nem no pre-push; rodam na rodada diária da main (`tools/gpu/nightly-gpu.mjs`) ou à mão (`browser-checks.mjs`, `pnpm check:<área>`). Push só de rebase ou merge da main pula o pre-push (o CI valida). | [09](specs/regras/09-gpu-e-ci.md) |
| 10 | **Tudo tipado** | TypeScript `strict`, sem `any`, sem `@ts-nocheck`/`@ts-ignore`; o legado contado só diminui. | [10](specs/regras/10-tudo-tipado.md) |
| 11 | **Construção** | Estrutura real (alvenaria confinada, NBR 6118, caminho de carga até o chão); agente `engenheiro-estrutural` e testes de construção do SDK antes do PR. | [11](specs/regras/11-construcao.md) e [T10](specs/001-migracao-entregas-dos-times/design/T10-estrutura-real.md) |
| 12 | **Objetos quebrados** | Nada quebrado fica no ar; nada invisível colide; nenhuma caixa guarda ar (a peça colide pelos sólidos que o construtor desenhou, `userData.solids`); nenhuma regra do kit gira uma peça (o empurrão só começa a queda); testes de catálogo no CI. | [12](specs/regras/12-objetos-quebrados.md) |
| 13 | **Sem z-fighting** | Nenhuma face no mesmo plano, virada para o mesmo lado e sobreposta: oco é casca, detalhe sai ou entra 2 mm; todo pacote que desenha peças passa o catálogo inteiro por `coincidentFacesOf` (`tests/z-fighting.test.ts`); peça nova tem zero, a dívida antiga só diminui. | [13](specs/regras/13-sem-z-fighting.md) |
| 14 | **Workers** | Trabalho pesado fora do quadro passa pelo coordenador do `game-workers` como categoria com kernel puro, faixa, prioridade e prazo; nenhum pacote cria `Worker` direto; na faixa `sim` o resultado entra num quadro fixo e o fallback no quadro principal dá os mesmos bytes; teste de equivalência no CI e medição na sala. | [14](specs/regras/14-workers.md) |
| 15 | **Quadro e desempenho** | PR de `perf` só com tabela por módulo gravada (trava, carga < 4, configuração padrão da página) e mirando o maior módulo; trabalho adiado é `DeferredQueue` no orçamento do host, nenhum pacote cria relógio próprio (`*_BUDGET_MS`); o que entra na física roda no passo fixo, um acumulador só, desenho interpolado; laço por quadro percorre só o que está acordado, recalcula uma vez por lote (marcar sujo), sem alocação por quadro; `room.ts` só diminui; otimização nova mira o caminho Jolt; a régua mede no modo de prazo (o do jogo), fila `mustDrain` nova só com decisão do dono (a auditoria barra) e evento que muda a simulação tem classe em `EVENT_CLASS`. | [15](specs/regras/15-quadro-e-desempenho.md) |
| 16 | **Causa raiz, nunca remendo** | Toda correção atinge a causa raiz, no pacote dono dela, e vale para a classe inteira: nada de ajuste por objeto, flag, número mágico do print, esconder o sintoma ou afrouxar o teste; o PR diz, por item, a causa achada e onde estava, com teste que reprova no código antigo e print no jogo; sem causa achada, relata-se a medida em vez de remendar. | [16](specs/regras/16-causa-raiz.md) |
| 17 | **Uma montagem por objeto** | O mesmo objeto é montado pelo mesmo caminho do SDK em toda sala (a casa, o lote, a sala de móveis, a mesa de testes, o jogo): nenhuma sala monta um objeto do catálogo por conta própria e nenhum objeto real tem dois construtores; a correção vai na montagem do SDK e o teste dela cobre todas as salas onde o objeto aparece, com print de cada uma; `tools/kit-audit/assembly.mjs` (CI) barra caminho novo e a lista dos antigos só diminui. | [17](specs/regras/17-mesma-montagem-em-todas-as-salas.md) |
| 18 | **Toda ação tem animação** | Toda ação criada (interação de objeto, uso, ação do menu, uso de item) tem uma animação do corpo, feita no mesmo PR, no SDK do corpo e validada como no §5; `tools/kit-audit/actions.mjs` (CI) reprova ação sem animação declarada e a lista das que faltam só diminui. | [18](specs/regras/18-toda-acao-tem-animacao.md) |
| 19 | **Contrato de arma** | Toda arma branca, ferramenta de golpe, arma de arremesso e escudo nasce com contrato tipado no `game-weapons` (família e padrão de animação, pegada, partes, ataques com botão, caminho, dano e animação nas duas câmeras, golpe carregado, guarda, arremesso); o desenho e o corpo leem só dele; números da física; ataque novo é entrada nova sem mexer no resto; teste no CI reprova arma sem contrato completo e a lista de pendentes só diminui. | [19](specs/regras/19-contrato-de-arma.md) |
| 20 | **Contrato de pistola** | Toda pistola e revólver nasce com a entrada em `HANDGUNS` (`game-weapons`: cão, gatilho, trava, desarmador, seletor, tamanho, armação e a fonte lida no manual) e passa na bancada que percorre essa lista (contrato, dedos, palma, polegares, alavancas, cão, ferrolho, coldre, acessórios, furo do cano, silhueta); desenho, mãos, som e sala leem só dele, sem `if` por nome; medida sai do modelo; a lista das escritas de memória só diminui. | [20](specs/regras/20-contrato-de-pistola.md) |
| 21 | **Movimento em tiras** | Toda animação nova ou refeita nasce de referência, é desenhada em tira de bonecos de linha (`node tools/body-clips/strip.mjs`, segundos, sem build) e lida quadro a quadro, com os números da ferramenta (chão, tranco, estátua, joelhos, braços iguais), antes de ir à página; **cada membro (cabeça, tronco, braços, mãos, pernas, pés) é conferido em separado contra o quadro anterior e contra a versão anterior** (`--before`); vale para pessoa, zumbi e bicho; a tira e a tabela vão no PR. | [21](specs/regras/21-movimento-em-tiras.md) |

Seções citadas no código como `CLAUDE.md §N` ou pelo título ("Memória", "Testes de GPU e navegador") são as desta tabela.

## Mapa do SDK (quem faz o quê)

Cada pacote tem `README.md` e uma referência na skill da sua área (`.claude/skills/kit-<área>/references/<pacote>.md`); a composição está na skill `game-kit`. Dono de cada tipo
de peça: `tools/kit-audit/rules.json` (MCP `game-kit`: `kit_owner`, `kit_origin`, `kit_audit`; skill `game-kit`, seção "De onde vem cada peça").

| Domínio | Pacotes |
|---|---|
| Contratos e base | `game-contracts` (destruição, tiro, `TestableModule`), `game-runtime` (quadro), `game-physics` (corpos rígidos, laço de passo fixo), `game-physics-jolt` (adaptador Jolt), `game-render-three` (luzes, shaders), `game-shapes`/`-three` (formas, liberar memória), `game-workers` (coordenador de workers), `game-kit-defaults` (preset) |
| Casas e construção | `game-floorplan` (planta, lote), `-structure` (sistemas construtivos, caminho de carga, validador, instalações), `-three` (desenho, paredes, telhado), `-residential`, `-commercial`, `-rural`, `-post-apocalyptic`, `-interactables` (planta → objetos e redes) |
| Materiais e destruição | `game-destruction` (materiais, fratura, vergalhão, solo), `game-destruction-three` (furos, lascas, partículas), `game-vfx`/`-three` (explosão, fogo) |
| Terreno, clima, plantas | `game-terrain`/`-three`, `game-weather`/`-three`, `game-vegetation`/`-species`/`-three` |
| Objetos e itens | `game-interactables`/`-household`/`-three` (móveis com partes, rede elétrica, gás), `game-items`/`-goods`/`-three` (327 itens reais), `game-props3d`, `game-fluids`/`-three` |
| Armas | `game-weapons` (calibres, tiro, golpes), `game-weapons-three` (modelos, arma na mão) |
| Pessoas e bichos | `game-characters`/`-people`/`-uniformed`/`-undead`/`-three`, `game-crowd`/`-three`, `game-animals`/`-species`/`-three`, `game-player`, `game-infection`, `game-stories` |
| Veículos | `game-vehicles` (motor), `-fleet` (69 modelos), `-three`, `-driving`, `-proving` |
| Cidade | `game-urban`/`-three` |
| Jogo e ferramentas | `game-camera`, `game-audio`, `game-graphics`/`-three`, `game-devtools`, `game-test-room` (sala de teste) |

## Quem revisa o quê (agentes em `.claude/agents/`)

Revisores especialistas: leem, rodam os testes e relatam com arquivo e fonte; nenhum edita código. **Chame só os da área que o PR mexe**, nunca
todos: cada um diz no próprio `description` quando entra e quando não entra. As fontes de cada time estão em `docs/referencias-tecnicas.md`.

| O PR mexe em | Revisor |
|---|---|
| Parede, muro, pilar, viga, laje, fundação, casa, prédio | `engenheiro-estrutural` |
| Geometria de qualquer peça desenhada | `revisor-z-fighting` |
| Pose, clipe, IK, pegada, golpe, recarga, arremesso, uso da mão, esqueleto de pessoa | `revisor-anatomia` |
| Clipe, mistura, transição, reação (queda, levantar, esbarrão, empurrão, golpe), andar ou parado de pessoa ou bicho: se parece vivo ou robô | `revisor-naturalidade` |
| Zumbi, infectado, horda, multidão, animal | `revisor-monstros` |
| Material, fratura, destroço, explosão, fogo, fumaça, líquido, terreno deformável | `revisor-destruicao-vfx` |
| História, papel, elenco, crônica, ficha, simulação de vida, texto, decisão de NPC | `revisor-historias-npcs` |
| PR `perf(...)` ou qualquer afirmação de tempo | `perf-medicao` (primeiro; sem número válido os outros `perf-*` não opinam sobre tempo) |
| Laço por quadro, passo fixo, filas, alocação por quadro, `room.ts` | `perf-quadro` |
| Corpos rígidos, Jolt, dormir e acordar, cascata | `perf-fisica` |
| Peça desenhada, material, shader, luz, sombra, instancing, partícula | `perf-render` |
| Objetos de cena, listas de objetos vivos, caches, pools | `perf-memoria` |
| Trabalho fora do quadro, coordenador, `SharedArrayBuffer` | `perf-workers` |

Um PR que toca duas áreas chama os dois revisores, e só eles.

## Onde mora cada coisa

- **Paredes e muros**: `wallPiece` em `packages/game-floorplan-three/src/wall.ts`; paredes da casa em `.../src/house/walls.ts`; a estrutura (pilares,
  cinta, baldrame, vãos, tijolos) em `packages/game-floorplan-structure/src/structure/` (`walls.ts`, `wall-pillars.ts`, `ground-beams.ts`, `openings.ts`) e `src/wall-detail/`.
- **Validador estrutural**: `packages/game-floorplan-structure/src/validate/` (`STRUCTURAL_VIOLATION` em `codes.ts`); testes `tests/construction.test.ts` de cada pacote de tipologia.
- **Materiais**: `packages/game-destruction/src/materials.ts` com os dados em `src/data/materials.json` (e `assemblies.json`, `soils.json`); visual
  dos materiais da casa em `packages/game-floorplan-three/src/materials/`.
- **Terreno**: `packages/game-terrain/src/` (camadas, marcas, escavação); lote da casa em `packages/game-floorplan-three/src/lot/`.
- **Instalações** (elétrica, hidráulica, gás, solar, edículas): `packages/game-floorplan-structure/src/utilities/`; ligação com os objetos em
  `packages/game-floorplan-interactables/`; tomadas e quadros em `packages/game-interactables-household/src/builders/electrical.ts`.
- **Telhado e calhas**: `packages/game-floorplan-three/src/roof/` (`roofs.ts`, `gutters.ts`, `slabs.ts`).
- **Móveis da casa**: `packages/game-floorplan-three/src/furniture/`; catálogo interativo em `game-interactables-household`.
- **Sala de teste**: `packages/game-test-room/src/room.ts`; página em `examples/test-room` (servida na 4280); cada área em `examples/<lib>-test-area`.
- **Specs e decisões**: `specs/NNN-*/` (spec, plan, tasks, evidence); levantamentos em `docs/`.

## Comandos

- Antes do push: `pnpm build && pnpm test && pnpm typecheck && pnpm lint` (o pre-push roda a metade de CPU só do que mudou e pula o push que só traz a main; ver `CONTRIBUTING.md`).
- **Uma sala de teste de ponta a ponta**: `pnpm check:<área>` builda o que a página carrega, roda os testes unitários desses pacotes e abre a
  página no navegador, que grava os prints em `examples/<pasta>/shots/` (lista os novos no fim; só `vehicles-proving` não grava; as folhas do catálogo de `animals`, `characters`, `urban`, `vegetation`, `vehicles` e `weapons` ficam fora do git, só o `shots/index.json` entra). Áreas: `pnpm check:area --list`
  (`floorplan`, `interactables`, `room`, `vehicles`, `weapons`, ...). `--no-browser` pula o navegador, `--no-unit` os testes, `--room` refaz a página da sala.
- **Custo de desenho de uma peça nova ou alterada** (CI, sem navegador): `node tools/shapes-bench/dist/cli.js --cost-check` reprova a peça sem custo gravado, mais cara que o gravado ou acima do limite do grupo;
  peça nova se grava com `--cost-update`, que recusa piora e só a aceita por nome (`--cost-accept <id>`); a lista que ele imprime vai no PR (`tools/shapes-bench/README.md`).
- Suítes de navegador da branch: `node tools/gpu/browser-checks.mjs`; desempenho: `node tools/gpu/perf-gate.mjs` (§9).
- **4280 e app de desktop**: `pnpm serve:room [--isolate]` refaz a página da sala (`examples/test-room/build.mjs`, que o `pnpm build` não roda: a pasta fica fora do workspace) e a serve (com `--isolate`, COOP/COEP e `crossOriginIsolated`); `pnpm desktop [--area=<id>]`
  abre as salas no app Electron (`apps/desktop`, AppImage com `pnpm desktop:package`); `pnpm check:desktop` e `pnpm check:<área> --target=desktop` testam no app (fora do CI, §9).

## Buscas

`.ignore` tira das buscas (ripgrep, Grep e Glob) as entregas brutas dos times, o relatório visual, prints, goldens e imagens: continuam no git.
Para buscar nelas, passe a pasta: `rg <termo> specs/001-migracao-entregas-dos-times/sources` (ou `rg --no-ignore`).

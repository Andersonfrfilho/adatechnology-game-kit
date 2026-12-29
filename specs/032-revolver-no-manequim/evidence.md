# 032 — Evidências

## T1.1 — manuais

Lido em 27/12/2026. "p." é a página do PDF; no manual Taurus cada página do PDF é uma folha dupla, com os números impressos entre parênteses.
"Não achado" quer dizer que os documentos abaixo não dizem. Nada foi completado de memória.

### Documentos (todos do fabricante)

| Id | Documento | URL |
|---|---|---|
| C | Colt, Operator's Manual, Python (© 2020, 44 p.) | https://www.colt.com/wp-content/uploads/2023/02/2020pythonmanual.pdf |
| CP | Colt, página da placa óptica Python/Anaconda | https://www.colt.com/detail-page/python-anaconda-rmsc-plate/ |
| S | S&W, manual dos revólveres J/K/L/N (rev. 112119, 40 p.) | https://assets.contentstack.io/v3/assets/bltb61dcb3c40854cd9/bltde0363f919659521/636c0539f5f6d3155a6cfe22/S&W_JKLN_Revolver_Manual_112119_416560000.pdf |
| S686 | S&W, página do Model 686 (ref. 164222, 4,13") | https://www.smith-wesson.com/product/l-frame-164222 |
| S29 | S&W, página do Model 29 Classic (ref. 150254, 4") | https://www.smith-wesson.com/product/n-frame-150254 |
| T | Taurus, manual geral dos revólveres (29 p.) | https://www.taurususa.com/wp-content/uploads/2025/06/Taurus_Manual_Revolvers.pdf |
| T82 | Taurus, página do Taurus 82 (2-820041) | https://www.taurususa.com/product/revolvers/medium-frame-revolvers/taurus-82/taurus-r-82-38-spl-p-matte-black-oxide-4-00-in-soft-rubber/ |

As páginas S686 e S29 apontam o manual dos J/K/L/N como manual do proprietário (campo `hideownersmanual` nos dados da página).
Os valores de S686 e S29 vêm dos dados embutidos no HTML (`customfields`), não do texto visível.

### Arma x campo

| Campo | S&W 686 | S&W Model 29 | Colt Python | Taurus 82 |
|---|---|---|---|---|
| Câmaras | 6 (S686, "CAPACITY 6"). Há 686 de 7 câmaras (outras referências) | 6 (S29, "CAPACITY 6") | 6 (C p.7 "six shot"; p.11 "six chambers") | 6 (T p.11 (20-21), coluna 82, "Capacity 6"; T82 "6 Rounds") |
| Giro visto por trás | não achado (S não dá o sentido do tambor) | não achado (idem) | "clockwise" (C p.10, "rotate the cylinder clockwise"; p.24). O manual **não diz o ponto de vista** | não achado |
| Retém: gesto | empurrar para a frente (S p.15, "Press the thumbpiece fully forward"; p.19, p.24) | igual (S) | puxar para trás (C p.12 "When pulled rearward"; p.17, p.31) | empurrar para a frente (T p.5 (8-9) e p.17 (32-33), "push the thumb piece forward") |
| Retém: lado | não declarado em texto; há só a figura (S p.14, "THUMBPIECE"), não conferida. O tambor sai para a esquerda (p.15) | igual | não declarado em texto; o tambor sai para a esquerda (C p.12, p.17) | não declarado em texto ("thumb of the right hand"); o tambor sai para a esquerda (T p.17) |
| Extrator: estojo sai inteiro? | não declarado. "press the extractor rod through the cylinder and remove all cartridges or casings", cano para cima (S p.24) | igual | não declarado. "forcing out all [...] When they are clear of the chambers, remove from revolver" (C p.17; p.31) | não declarado. "Cartridges are then ejected by pressing sharply on the extractor rod" (T p.17 (32-33)) |
| Calibres | .357 Magnum (S686); .38 S&W Special e +P no .357 (S p.9) | .44 Magnum (S29); .44 Special (S p.9) | .357 Magnum, .38 Special, .38 Special +P (C p.7) | .38 Special (T p.11 (20-21)); +P (T p.16 (30-31), "Model 82 medium-frame revolver in 38 Special"; T82 "38 SPECIAL +P") |
| Encaixes de fábrica | "OPTIC READY: NO", miras "RED RAMP" (S686). Furos e trilho: não achado | "OPTIC READY: NO", "RED RAMP" (S29). Furos e trilho: não achado | placa óptica da Colt (RMSc / 507k) no furo da alça de mira (CP, "using the rear sight hole and screws"). Massa intercambiável (C p.19). Trilho e furação na armação: não achado | miras fixas (T82). Trilho e furos: não achado |

### Pontos para a T1.2

- **Giro:** só a Colt tem fonte, e sem ponto de vista. S&W e Taurus ficam na lista de pendentes. Fonte que não é do fabricante, apenas como pista:
  TM da Força Aérea dos EUA 11W3-4-2-51 (manual militar do S&W Model 15, não 686/29), p.7: "rotates counterclockwise one-sixth revolution during
  each cocking of the hammer", também sem ponto de vista.
  https://airforcebase.net/uploads/marksmanship/TO_11W3-4-2-51_Smith_and_Wesson_Caliber_.38_Revolver_Model_15_19790501.pdf
- **Lado do retém e curso do extrator:** nenhum manual lido declara em texto. Pendentes para as quatro armas.
- **Taurus 82:** o manual é geral; só a tabela e a lista de +P citam o modelo.
- **Colt, encaixe:** a placa é acessório da Colt que entra no lugar da alça de mira; não é trilho montado de fábrica. As instruções das placas
  (https://www.colt.com/wp-content/uploads/2025/08/302234Rev-.pdf) confirmam que se desmonta a alça para instalá-la (introdução).

## T2.1 — catálogo inteiro (27/12/2026)

- Dedos, guarda e dedos na guarda: catálogo inteiro. `taurus_82` passa nos quatro arquivos (293 de 294 com a coronhada no catálogo inteiro).
- Coronhada: menu **mais todo revólver**. Pistola fora do menu segue de fora por este defeito, **pendente de decisão do dono**:
  - `taurus_g2c`, mão direita: erro do pulso de 0,260 rad no quadro 22 (limite 0,25), nas costelas. Falha que já existia, escondida pelo `offMenu`.
  - Causa (leitura e experimento no `dist`): limite de velocidade na troca de postura do braço (`game-characters/src/skeleton/arm-ik.ts`, `CROSSING_STEP = 1.5`).
    A classe está no limite (`glock_19` 0,241; `taurus_th380` 0,239).
  - Caminho proposto: refazer a busca das vias de costelas em `WAYS` (`fx/sidearm-whip.ts`) com várias armas. Mexer no solver muda armas brancas e escudo.

## T2.2 — bancada dos seis revólveres (27/12/2026)

Revólveres = toda entrada de `HANDGUNS` com tambor (`tests/support/revolvers.ts`). Um processo de teste por vez, máquina em carga 15 a 18.

| Arquivo | Roda para | Resultado |
|---|---|---|
| `ballistic-shield` (parado pelo escudo) | os seis | 17/17 |
| `holstered` (desenho na cintura) | os seis | 19/19 |
| `one-handed` | os seis, mão esquerda | 7/7 |
| `handgun-steady-gait` | os seis, duas câmeras, andando e correndo | 28/28 |
| `handgun-kneel` (ajoelhado) | os seis, mão direita, homem | 15/15 |
| `handgun-prone` (deitar e rastejar) | os seis, mão esquerda | passa |
| `handgun-prone` (trabalhado deitado) | `colt_python`, `taurus_82`, `sw_model_29` | passa |
| `reload-running` (recarga vazia correndo) | `taurus_82`, `sw_model_29` | passa |
| `disarm` (tomar a arma) | os seis, mão direita | 4 passam, 2 reprovam (abaixo) |
| `disarm` (derrubar e pegar do chão) | os seis, uma posição | passam |

**Amostras.** `taurus_82` e `sw_model_29` são o menor e o maior desenho (0,94 e 1,09 do 686). Antes de amostrar, os seis foram rodados uma vez e **todos passaram**:
`handgun-prone` inteiro, 23/23 em 420 s; `reload-running`, 10/10 em 779 s (cerca de 75 s por arma). No `disarm`, cair para os dois lados, primeira pessoa, puxar de volta,
fora de alcance e golpe na mão seguem só com `glock_17`: são 11 casos de 15 s por arma, e **não foram rodados com revólver**.

**Exceções estendidas em `handgun-prone`.** O que valia só para o `colt_python` agora vale para todo revólver: recarga 4/3 mais longa e nenhuma medida da "mão no ferrolho" na recarga vazia (revólver não tem ferrolho).

### Reprovações (lista `PENDING`, com `it.fails`)

| Teste | Armas | Asserção | Medida | Causa provável |
|---|---|---|---|---|
| `disarm`: "seized by the barrel..." | `revolver_38`, `taurus_82` | "his hand off the gun he brings in" < 0,035 m | 0,043421 m nas duas | **Inferência, não medida:** as duas são o mesmo desenho reduzido (0,94). `createBringingIn` (`game-characters-three/src/test-area/wrest.ts`) posiciona a arma trazida pelo `muzzle.x`, com `NEAR.muzzle = 0.13`; o cano mais curto deixaria a mão dele sem alcançar o lugar |

O teste para na primeira asserção que reprova: as seguintes desses dois casos não foram medidas. `it.fails` acusa quando o caso passar, mas aceitaria também outra falha.

## T2.3 — bala visível na recarga (27/12/2026)

- `reload-visible.test.ts`: o `>= 0` virou "o item da mão (`reload-carried`, visível e com malha visível) aparece uma vez por bala que entra". Os revólveres passam a usar o corpo real (`setupWithBody`):
  com o avatar vazio não há bolsa de onde tirar e nada aparece na mão (0 de 6).
- Percorre `taurus_82`, `sw_686`, `sw_model_29` e `colt_python`: 26/26 no arquivo.
- Prova: `carried.object.visible = false` em `fx/feed-runtime.ts` (revertido): os quatro reprovam com 0 de 6 (7 no 686).
- **O aceite não vê o que está na mão.** Na família `revolver` o item de `data/reload-feed.json` é `loader` (anel de 6 balas, `LOADER_ROUNDS`), mostrado a cada bala que entra, inclusive no 686 de 7. Fica para a T4.1.
- `revolver_357` e `revolver_38` não têm `perRound`: não entram neste teste (só carregador rápido).

## T3.1 — um só estado do tambor (27/12/2026)

- **Causa:** `fx/sidearm-fire.ts` girava o tambor do corpo por uma contagem própria (`turned`), `fx/sidearm-cylinder.ts` contava estojos por outra
  (`spent`) e mostrava todas as cabeças fora da recarga; a munição da arma nunca chegava ao corpo.
- **Correção:** quem tem a munição conta ao corpo (`FirearmInHand.loaded`, `rounds` ao criar, `MannequinGunner.loaded`); giro, cabeças e estojos saem de
  `revolverView`, a mesma função da primeira pessoa. Arma sem regra (NPC) desconta os próprios tiros do tambor cheio.
- **Muda na tela:** baixar o cão sem tiro volta o tambor junto com o polegar (antes ficava adiantado), como na primeira pessoa.
- **Teste:** `revolver-cylinder-state.test.ts`, 31 passam; com o código anterior, 30 reprovam. `handgun-cylinder`, `handgun-hammer`, `handgun-actions`,
  `hammer-key`, `exact-golden` e `audio-trace` passam.
- **Sem verificar:** nenhum print nas duas câmeras; sala não aberta.

## T3.2 e T3.3 — giro, retém e extrator pelo contrato (27/12/2026)

- **Causa:** duas fórmulas de giro em sentidos opostos (`fx/revolver-cylinder.ts` na primeira pessoa, `fx/sidearm-fire.ts` no corpo), nenhuma lendo o
  contrato; o retém saía do nome do desenho e o curso do extrator era fixo.
- **Correção:** uma fórmula em `models/cylinder-turn.ts`; `buildWeaponModelById` passa `cylinder` do contrato ao construtor; no horário as câmaras, o
  carregador rápido e os estojos soltos são numerados ao contrário. `latchWay` vem de `latch`; `ejectorStroke` vem de `ejection` (`partial` = 24 mm,
  o de antes; `full` = comprimento do estojo + 2 mm).
- **Muda na tela:** o Python gira no horário nas duas câmeras; os outros cinco passam a girar no anti-horário no corpo (antes horário, e a ordem das
  câmaras saía errada). Retém e extrator: nada muda nas seis armas. A geometria parada é a mesma (o anel é simétrico).
- **Teste:** `revolver-cylinder-contract.test.ts`, 42 passam; com o `src` anterior, 15 reprovam (giro dos seis no corpo e do Python na primeira pessoa,
  retém `pull` e extrator `full` construídos fora do catálogo). O retém por arma já passava antes. `handgun-actions` e `handgun-hammer`: só o sinal
  esperado do giro passou a vir do contrato.
- **`--cost-check`:** toda peça dentro do custo gravado.
- **Sem verificar:** nenhum print; sala não aberta; o sentido do giro da S&W, da Taurus e da Colt segue pendente de fonte (decisão da T1.2); nenhuma
  arma do catálogo usa `full`.
- **Suíte afetada (Node 22):** 86 arquivos de `game-weapons-three` (revólver, golden, silhueta, z-fighting, modelos), 5580 passam e 2 reprovaram:
  `hammer-key.test.ts` (esperava o Python no anti-horário) e `exact-golden` em `model/colt_python` (ordem das câmaras espelhada). Ajustado o sinal e
  regravada só essa linha; depois, 487/487 nesses dois e no teste novo. A suíte inteira do pacote não terminou no prazo (carga acima de 20).

## T3.4 e T4.1, T4.2, T4.3, T4.5 — câmara no cano e bala a bala (27/12/2026)

- **Causas:** `revolverView` marcava como vazia a câmara seguinte à do cano (T3.4). A regra planejava bala a bala e o corpo não recebia o plano:
  tocava sempre o carregador rápido (T4.3). Na sala, `loadsWhole` era "a arma tem tambor", então todo revólver no corpo pedia `full`, mesmo sem
  carregador rápido no porta-carregador. A bala na mão era apagada pelo quadro da arma quando o corpo era posado antes dele, como na sala (T4.1).
- **Correção:** `isFiredChamber`; o evento `reload` leva `rounds`; `fx/sidearm-cylinder.ts` faz uma ida da mão por bala; `loadsWhole` só com
  carregador rápido no porta-carregador; a bala visível sai do tempo, como o carregador rápido.
- **Mudança de regra:** recarga bala a bala do revólver dura 1,2 s + `perRound` por bala + 0,86 s; o gatilho no meio só atira depois de fechar.
  Golden `weapon-scenarios.json` regravado com Node 22 (8 linhas, só os eventos de recarga dos revólveres).
- **Testes:** `revolver-reload-one-by-one.test.ts` (seis revólveres, duas mãos, duas vistas, corte na terceira bala), `revolver-reload.test.ts`,
  `range-panel.test.ts`, `revolver-cylinder-state.test.ts`. O caso "a bala na mão vista com o corpo posado antes" reprovou antes da correção; os
  demais não foram rodados contra o `src` antigo.
- **Visto na sala** (`sala-tiro`, S&W 686, destro e canhoto, duas câmeras, GPU Intel): a mão de apoio vai ao cinto e volta uma vez por bala, a
  munição sobe de uma em uma, o latão aparece na mão e no tambor, os estojos ficam no chão.
- **Não passou no olho:** na primeira pessoa, durante as idas, a arma fica baixa e a mão de apoio sai do quadro: a bala entrando quase não se vê.
  Por isso a T4.1 fica aberta.
- **Não visto:** recarga vazia e interrompida na sala; a câmara deflagrada no cano (T3.4); os sons (só o teste); a guarda de dedos mede a mão de
  apoio nas idas, não a mão contra a mão, nem a abertura e o fechamento (os mesmos do carregador rápido).
- **Fora:** `revolver_357` e `revolver_38` não têm `perRound` e seguem pela regra com o carregador rápido. O porta-carregador da sala não se enche
  sozinho: depois de usados os dois, o revólver vai bala a bala até o `restock` do painel.


## T4.1 (fecho), T4.2 e T4.4 — 27/12/2026

- **Causa (T4.1):** a arma ia para a pose de municiar do carregador rápido; vista dos olhos, o tambor ficava 0,52 a 0,70 abaixo do meio do quadro
  (1 é a borda), atrás das mãos e da barra do HUD.
- **Correção:** pose própria dos olhos para as idas (`ROUNDS_IN_VIEW`, `fx/sidearm-cylinder.ts`), achada por busca com alcance do braço, dedos e
  quadro. A pose do carregador rápido não mudou. Teste `revolver-reload-in-view.test.ts` (seis revólveres, dois corpos, duas mãos, limite 0,4):
  com a pose antiga os 24 casos ficavam acima de 0,4.
- **T4.4:** ação `check` (a mesma das pistolas, sem olhar o nome da arma): abre como na recarga, segura 1,3 s na pose em que os estojos saem e fecha,
  com `cylinder_open` e `cylinder_close`. Na mão esquerda os olhos viam o lado do tambor: a arma é virada só na primeira pessoa (`CHECK_ADD`);
  a palma esquerda sobre o tambor saiu 6 mm (o anelar entrava 14 mm nele). Deitado, na mão direita o revólver confere onde recarrega (`LAIN.cylinderR`) e na esquerda como a
  pistola (`LAIN.check`): nas outras combinações o pulso passava de 0,35 rad ou o antebraço entrava na cabeça (`handgun-prone`).
- **Culote:** visto de trás, uma câmara municiada parecia um furo vazio. Com o tambor aberto, cada câmara com bala ou estojo mostra o culote; a
  recarga lembra quantas deixou vazias. Bala viva e deflagrada são iguais vistas de trás (não há marca de percussão).
- **Visto na sala** (`sala-tiro`, S&W 686, destro e canhoto, duas câmeras, GPU Intel, prints lidos): idas da recarga parcial (tambor no meio do
  quadro, bala entre os dedos); recarga vazia (estojos saindo, idas); recarga interrompida pelo gatilho na quarta ida (3/7, três culotes e quatro
  furos na conferência); conferência depois de um tiro (sete culotes).
- **Limites:** a bala na mão fica quase toda coberta pelos dedos. No canhoto, a conferência mostra o tambor em parte atrás de um dedo da mão que
  segura, e o meio dele fica 0,41 abaixo do meio do quadro. Olhando para cima (recuo sem voltar a mira) a arma desce no quadro, como em todo
  trabalho com a pistola. Os demais revólveres só por teste; os sons só por teste (não ouvidos); deitado só pelo `handgun-prone`.
- **T3.4:** não dá para ver na sala qual culote é o deflagrado (ver acima); fica só com o teste, e a tarefa segue aberta.
- `tools/kit-audit/actions.mjs --check` passa; a ação do estande não está nas fontes que ele lê.
- **Testes:** `revolver-check.test.ts` (31) e `revolver-reload-in-view.test.ts` (24). Em `game-weapons-three`, um arquivo por vez: os arquivos de
  pistola, revólver, recarga, golden e áudio que tocam revólver passaram (2322 testes no último lote); a lista inteira não terminou (carga 17 a 19).

## T5.1 — as mãos na sala (27/12/2026)

`sala-tiro` reconstruída do HEAD, destro, parado, GPU Intel, os seis revólveres. Folhas (taurus_82, sw_686, sw_model_29 / colt_python, 357, 38),
todas lidas, fora do git em `~/Documents/personal/bugs-prints/032-t5/`: `grid-1p`, `grid-1p-aim`, `grid-3p-top`, `grid-3p-left`, `grid-3p-right`,
`grid-3p-under`, `grid-reload-1p-9`, `grid-reload-1p-12`, `grid-reload-3p`.

| Reclamação | Veredito | O que se vê |
|---|---|---|
| De cima, os dedos das duas mãos saem retos para os lados | Não reproduzido, nos seis | Dedos dobrados em volta da frente do cabo |
| Os dedos da mão de apoio cruzam por baixo da mão do gatilho | Não reproduzido | De frente e por baixo as duas mãos fecham em camadas; a de fora é a de apoio (pelo lado de onde o braço vem) |
| Quem põe as balas deve ser a mão de apoio | Atendido, nos seis | Recarga depois de 3 tiros: o pulso esquerdo anda 0,50 a 0,58 m até o porta-carregador e volta; o direito, 0,16 a 0,19 m, levando a arma |

Limites: a interpenetração de uma mão na outra não foi medida; canhoto não visto na sala nesta rodada; o dono não conferiu.

## T5.2 — desarme de `revolver_38` e `taurus_82`: causa medida, sem correção

- **A hipótese do `muzzle.x` (`wrest.ts`) está errada.** A mão dele sai do lugar num quadro só, o 13º do `wrest`, antes de `take()` e de `bringing.start`.
- **Depende da ordem.** Rodado sozinho, o caso passa (0,0129 m; `vitest -t "revolver_38 in the"` acusa o `it.fails`). Depois de outra arma no mesmo
  processo (`glock_17` ou `revolver_357`), dá 0,0434 m. `revolver_357` também muda (0,0112 para 0,0149 m).
- **Cadeia:** até o quadro anterior as duas rodadas diferem no máximo 0,1 mm (punhos, arma, corpo). No quadro 13 o IK do braço dele
  (`game-characters/src/skeleton/arm-ik.ts`) para em 40 iterações numa e, na outra, tenta outra postura (81 iterações), aceita e fica a 4,34 cm do
  cano. Ele volta nos dois quadros seguintes.
- **Não corrigido:** a escolha de postura é do solver comum (armas brancas e escudo passam por ele), o mesmo limite apontado na T2.1. Os dois casos
  seguem no `PENDING`, que na suíte inteira continua reprovando.
- **Em aberto:** de onde vem o 0,1 mm (estado que passa de uma arma para a outra no mesmo processo; não localizado).

## T3.4 (fecho) — marca de percussão (27/12/2026)

- **Causa de não se distinguir:** a face do culote usava o latão metálico (0,9); sem mapa de ambiente ela saía preta, igual a uma câmara vazia
  (confirmado trocando o material na página). O culote passou a `brassFace` (metalness 0,5) e a câmara deflagrada ganhou `parts.struck`: o mesmo
  culote com um ponto de 1,4 mm de raio, 0,4 mm para fora da face.
- **Teste:** `revolver-cylinder-state.test.ts`, "the head of a fired case" (seis revólveres, raio por trás): no código anterior o meio e a borda da
  câmara deflagrada não davam latão.
- **Visto na sala** (`sala-tiro`, S&W 686, destro, primeira pessoa, conferência depois de três tiros): sete culotes de latão, três com o ponto.
  Terceira pessoa não vista (o tambor fica pequeno demais); o canhoto não foi visto.
- Portões: z-fighting, silhueta, `--cost-check`, typecheck, eslint; golden exato regravado com Node 22 (só os seis revólveres).

## T6.1, T6.2 e T6.4 — origem das fotos e traçado do Model 29 (27/12/2026)

- **T6.1: não achada** a origem das duas fotos. O histórico do repositório e das sessões não registra o arquivo.
  - Python: `Colt_Python.JPG` (M62, CC BY-SA 3.0, 1600x956) sobreposta ao traçado: guarda e gatilho batem; a alça superior, a janela e o pé da
    coronha diferem até uns 40 px (6,5 mm). Não anotada como fonte.
  - 686 (lado direito, cerca de 1424 px de arma): nenhum candidato confirmado. Na categoria do Commons, `Smith and Wesson 686.jpg` (ATF, 1200x600)
    é menor que o traçado; `S&W-686x2.jpg` e as de Steve Z também. Nenhuma foi sobreposta.
- **T6.2 (refeito a pedido do dono, só com fotos livres):** traçado novo, sem partir do anterior. As duas fotos têm o lado esquerdo, foram
  espelhadas e ampliadas 2x; licenças conferidas na API do Commons (o SHA-1 do arquivo baixado bate com o da página).
  - Armação (`LARGE_FRAME`): `File:Smith & Wesson Model 629-2.jpg`, Hmaag, CC0, 1024x600, 0,170 mm por pixel do traçado.
  - Coronha (`LARGE_GRIP`) e cano (raio 9,5 mm, friso 12,5 mm, lug 22 mm): `File:S&W Model 29-2.png`, Mike Cumpston, domínio público, 620x350,
    0,297 mm por pixel do traçado.
  - O cano do kit (0,165 m) e as medidas de `firearms.json` não mudam. Sem marca do fabricante.
  - Contorno sobreposto às duas fotos e lido; miniatura lida. A silhueta reprovou uma vez (1 mm de luz em volta do tambor), corrigida para 0,5 mm.
  - Portões: build, typecheck, eslint, silhueta, z-fighting (pacote e manequim), `--cost-check` (triângulos desta peça: 5850 para 6292),
    contrato, mãos, coldre, cão, alavancas e furo do cano filtrados em `sw_model_29`; miniatura e golden exato regravados com Node 22 (só esta peça).
    **Não visto nesta rodada:** a arma na sala, nas duas câmeras.
- **T6.3:** adiada pelo dono (Taurus desativadas). Candidata para depois: `Taurus-82.jpg`, Ab5602, CC BY-SA 3.0, 2050x1248, lado esquerdo.

## T4.6 — genéricos bala a bala (27/12/2026)

- **Mudança:** `revolver_357` e `revolver_38` (`archetypes.json`) ganham `family: 'revolver'` e `timings` (`draw` 0,35, `reload` igual ao anterior,
  `perRound` 1, `clear` 1,2). Só o `perRound` não bastava: sem a família a regra não abre nem fecha o tambor e o corpo não tem os estágios.
- **Quem herda:** `taurus_82` (38), `sw_686`, `sw_model_29` e `colt_python` (357) têm `action` própria; do arquétipo vêm só dispersão, alcance e a base do
  recuo, que não mudaram. Nenhum deles é afetado.
- **Filtros:** `tube-reload` e `reload-visible` passam a incluir os dois pelos dados; `revolver-reload` deixou de filtrar por `perRound` e exige os seis
  contratos.
- **Golden (Node 22):** `rule-goldens/weapon-scenarios.json`, só os cenários `revolver_357` e `revolver_38`: recarga bala a bala com os estágios do
  tambor, e pane de picote no lugar do "stovepipe".
- **Testes:** `game-weapons` 920 verdes depois do golden; em `game-weapons-three`, um arquivo por vez, `reload-visible`, `revolver-reload-one-by-one`,
  `revolver-reload-in-view`, `revolver-cylinder-state`, `revolver-check`, `reload-sounds`, `reload-from-body`, `handgun-reload-arms`, `reload-running`,
  `weapons-area`, `exact-golden` e `viewmodel-effects` verdes. A suíte inteira do pacote não terminou em 30 min (carga 27 a 50) e ficou para o CI.
  `tools/weapons-catalog` tem 5 falhas iguais com e sem a mudança.
- **Visto na sala** (`sala-tiro`, tecla R com o pedido forçado para bala a bala, destro, navegador sem GPU dedicada): em primeira pessoa, nos dois, o
  tambor abre, os estojos caem e a mão de apoio leva a bala, sem carregador rápido. Em terceira pessoa o `revolver_357` mostra o braço recarregando; no
  `revolver_38` os prints (câmera de trás, longe) não deixam ver o movimento. **Não visto:** canhoto, recarga interrompida, som.

## T5.2 — braços e mãos no trabalho do tambor (28/12/2026)

- **Causa:** as poses vistas dos olhos (`IN_VIEW`, `ROUNDS_IN_VIEW`, `CHECK_ADD`) saíram de uma busca que só olhava o enquadramento. O giro do punho e a
  penetração não entravam. `IN_VIEW` já estava na `main`; as outras duas nasceram neste branch.
- **Correção:** saíram os três acréscimos. A arma tem um lugar só para descarregar, municiar e conferir, igual nas duas câmeras (`CYLINDER_WORK`,
  `fx/sidearm-cylinder.ts`; deitado, `fx/lain-work.ts`), achado por busca com o giro das duas mãos e a penetração como limite. A arma só volta à mira
  depois de o tambor fechar: antes saía com a mão ainda nele, e a mão ficava para trás.
- **Guardas:** `revolver-arms-standing` e `revolver-arms-lying` (seis revólveres, duas mãos, duas câmeras; carregador, bala a bala e conferência);
  `handgun-prone` ganhou a bala a bala. No código anterior o 686 em pé reprova nas duas mãos. `arm-joints-*` e `handgun-reload-arms` usam o personagem
  antigo da sala, que não passa por esse código: por isso a guarda é nova.

| Medida (686 em pé) | Antes | Limite da guarda |
|---|---|---|
| Cabo na mão, bala a bala, destro / canhoto | 1,08 / 0,96 rad | 0,25 |
| Cabo na mão, carregador rápido | 0,69 / 0,82 rad | 0,25 |
| Mão de apoio no que segura, destro | 0,84 rad | 0,25 |
| Arma entre as câmeras, bala a bala | 0,24 / 0,43 m | 0,02 m |
| Palma x antebraço, canhoto | 25 mm | 12 mm |

**Pendentes, escritos na guarda com o valor medido (só diminuem):**

- Canhoto deitado, bala a bala: a mão que traz a bala gira até 0,267 rad (limite 0,25).
- Canhoto em pé: braço de cima contra o lado do tórax, até 13,5 mm (limite 12). A busca não desceu disso.
- Mão livre, da vareta à bolsa (canhoto): o giro atrasa até 0,72 rad; não segura nada nesse trecho.

**Visto na sala** (686, destro e canhoto, duas câmeras, prints lidos): conferência com os sete culotes à vista. Na bala a bala em primeira pessoa o tambor
está no quadro (limite 0,4 do meio), mas no instante do print as mãos o cobrem quase todo. Outros cinco e deitado: só por teste.

## Recarga interrompida (28/12/2026)

- **Causas:** no corte a pose da arma saltava para a que o tambor pede sem mistura (`desk`); a mão misturava em 0,18 s, os dedos e a bala na mão mudavam num
  quadro; a bala assentada (0,9 a 1,0 da ida) sumia, porque a regra só a contava no fim da ida.
- **Correção:** arma, mão e dedos saem do que tinham (0,35 s); a bala na mão cai; a regra e o corpo contam a bala assentada (`REVOLVER_SEATED_SHARE`).

| Medida (686, masculino, 3ª pessoa) | Antes | Depois |
|---|---|---|
| Corte aos 2,1 s, em pé: arma num quadro | 22,5 cm, 59° | dentro do movimento normal (2,2 cm, 5°) |
| Corte aos 2,1 s, deitado | 13,2 cm, 36° | o mesmo da recarga sem corte |

- **Guardas:** `revolver-cut-standing` e `revolver-cut-lying` (seis revólveres, duas mãos, duas câmeras, nove fases de corte). **Sem print e sem sala.**

**Pendentes para o dono (vistos, não corrigidos):**

- Estalo do ombro canhoto de 31° num quadro (`arm-ik`, solver compartilhado).
- Deitado, a arma gira 20 a 28° num quadro aos cerca de 2 s, com ou sem corte.
- Não há olhar nem respiração no manuseio.
- A segunda e a terceira idas são idênticas.
- **A entrada no trabalho do tambor segue brusca** (0,25 s, `AT.in`): 1,8 a 3,1 m/s em pé. Levar a entrada até 0,56 s (`CYLINDER_SWAP.on`) baixa o pico para
  0,8 a 1,4 m/s, mas reprova `revolver-arms-*`: a mão de apoio chega ao retém aos 0,28 s com a arma ainda a caminho (giro de até 1,06 rad, limite 0,25).
  Revertido. Falta atrasar o retém, o que mexe nos tempos da abertura e nos sons.

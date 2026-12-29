# Calibre 12 no manequim: lista do dono

Base: tudo que valeu nas pistolas (specs/031-pistola-no-manequim/lista-do-dono.md, spec.md, tasks.md) mais o que é próprio da 12.
Análise feita por leitura de código em 2026-12-25; nenhum print da 12 foi olhado. O que está como "verificar" ainda não foi confirmado rodando.

## Armas (12 modelos; mais 3 arquétipos genéricos a conferir)

- Bomba: remington_870, mossberg_500, mossberg_500_cruiser (sem coronha), mossberg_590, cbc_pump_military_3_0, franchi_spas_12 (bomba/semi), kel_tec_ksg (dois tubos, 14).
- Semi de tubo: benelli_m4. Carregador: saiga_12, aa_12 (auto/semi). Basculante: boito_double_barrel. Alavanca: winchester_1887 (categoria `hunting` no dado).

## Ordem

1. **Uma arma completa: Remington 870**, itens A1 a A4, nas duas câmeras. Print ao dono e **esperar a aprovação dele** antes das outras armas.
2. A5 a A10 na 870.
3. As outras famílias: bombas, Benelli, carregador, Boito, Winchester. PR só quando pronto e revisado.

## A. Movimentos e ações

- [ ] A1 Coronha no ombro, rosto na coronha, mão de apoio na telha (Cruiser tem pose própria, sem coronha). Checklist antigo: mão até 2,5 cm fora em AA-12, Boito, KSG e Saiga (docs/checklist-ajustes.md, itens 10.9 e 50 a 52).
- [ ] A2 Bombear depois do tiro: a mão vai junto com a telha e o ferrolho; o estojo sai na volta, pela janela já aberta.
- [ ] A3 Recarga cartucho a cartucho no tubo, interrompida pelo tiro; vazia, um pela janela; Boito abre e fecha; KSG escolhe o tubo; Saiga e AA-12 trocam o carregador; Winchester pela alavanca.
- [ ] A4 Tranco forte no ombro e no tronco, com volta natural.
- [ ] A5 Trava, conferir a câmara, abrir/puxar, sanar pane, inspecionar. Só a Boito tem peça `safety` no modelo.
- [ ] A6 Bandoleira vestida: guardar nas costas, sacar, trocar para a pistola.
- [ ] A7 Cartuchos no corpo (cinto ou porta-cartuchos na arma), contados.
- [ ] A8 Coronhada com as duas mãos e estocada com o cano, por região mirada, com marca e sangue (reaproveitar o que a coronhada da pistola fez, PR #1023).
- [ ] A9 Guarda alta e baixa, andando e correndo.
- [ ] A10 Ferida de chumbo que abre com a distância; balote faz um furo.
- [ ] A11 Mesmas teclas e ações da pistola (mannequin-range.ts): nada de tecla que só funciona em uma arma. Tecla sem ação naquela arma avisa.
- [ ] A12 Joelho no chão dos dois lados, baixo no calcanhar, agachado, deitado, rastejando.
- [ ] A13 Acessórios: lanterna, laser, red dot, bandoleira; silenciador só onde houver compatível real (o catálogo hoje não oferece nenhum).
- [ ] A14 Desenho da arma melhor: silhueta, boca do cano aberta, janela de ejeção, porta de carga. Sem marca.
- [ ] A15 Som: bomba, cartucho entrando, tiro, estojo no chão.
- [ ] A16 Contrato de espingarda no `game-weapons`, no modelo do §20 (`HANDGUNS`), com bancada que percorre a lista; ligar ao §19 nos golpes. O contrato vem antes do segundo modelo.

- [ ] A17 (dono, 2026-12-25) Junto do colete com as pistolas e os coldres, a **bandoleira** e as **munições** no corpo, à vista desde o início. Entra já na primeira entrega (870), não espera A6/A7.

- [ ] A18 (dono, 2026-12-25) Conferir depois o desenho de todas as calibre 12, como foi feito com as pistolas: foto ou esquema com licença anotada, silhueta contra a referência, boca do cano aberta, janela de ejeção e porta de carga de verdade, peças móveis separadas, mira desimpedida, z-fighting, sem marca, folha de prints por arma olhada. Começa pela 870; junta o A14.

## B. O que reaproveitar das pistolas

- Quase direto: joelho/deitado/rastejar, mira por região com pés firmes e passo atrás, marcas e sangue, desarme, arma solta, cópia de modelo (model-copy.ts), método de prova (`.omc/calibre-12/ferramentas-pistolas`).
- Com adaptação: contrato, troca de carregador (Saiga, AA-12), dedos, sons, acessórios.
- Não serve: coldre, par de pistolas, empunhadura de pistola.
- Hoje no manequim novo a 12 só é segurada e atira: `body-guns.ts` só dá `works` a pistola/revólver e `firearm-in-hand.ts` só cria `createSidearmActions` se `handgun`.
- O sistema antigo já tem clipes de recarga por cartucho (animation/reload-clips.ts), pegada da telha (fx/hand-hold.ts) e bandoleira (fx/holstered.ts, holster-rig.ts).

## C. O trabalho do GPT (worktree `merrow`, nunca commitado)

Só leitura: não editar nem apagar o `merrow`. Cópia do diff em `.omc/calibre-12/gpt.patch` e `gpt-arquivos-novos.tgz`.
**Não aplicar o patch**: a base é de 15/12, mais de 1300 commits atrás, com conflito em 19 arquivos, e mistura anatomia do corpo que não é desta frente (não trazer nada de game-characters-three dele). Foi feito na sala antiga de armas, não na sala de tiro do manequim. Os testes dele não foram rodados aqui.

Aproveitar a ideia, refazendo no caminho novo e com teste:
- **Som do estojo**: em `particles.ts` da main o corpo com física só avisa quando quica (`reading.bounceSpeed`); cartucho que bate e para fica mudo. Ele passou a ler os contatos da física. É a causa certa pelo código; provar com teste que reprova na main. Não trazer junto o ganho dobrado em `casing-sound.ts` sem ouvir.
- `pumpStroke`: telha e ferrolho andam juntos e o estojo sai com a janela aberta (na main só a telha anda).
- Estado da câmara `empty/live/spent` separado da contagem, e tubo mais câmara. Conferir com o que as pistolas já têm antes de criar outro.
- O mesmo cartucho some do cinto e aparece na mão, sem cópia.
- Bandoleira no corpo e arma contornando o tronco pelo lado até as costas.
- Recorte real da janela, boca do cano oca, categoria "Calibre 12" no menu.

Não trazer (daria bug ou quebra regra):
- `clearShotgunFromBody` (viewmodel.ts): empurra a arma até 24 cm para fora do tronco com números fixos. Esconde o sintoma (§16); a causa é a pose.
- Durações da ação escritas à mão em `weapon-commands.ts` (0,66/1,55/1,65 s) repetidas nos clipes: duas fontes que se desencontram.
- `chamberHandling` só em CBC e Benelli: foi por isso que N, F e Shift+F "não funcionaram" para o dono.
- `if (o.cbcPump)` no desenho e `isCaliber12`/`category === 'smg'` no viewmodel: regra por nome em vez de contrato.
- Inspeção que só gira a arma inteira, com as mãos paradas na pegada; trava sem gesto da mão (§18).
- Bandoleira de 6 caixas retas; cinto fixo de 4 cartuchos, sempre o mesmo saindo.
- `new Vector3` por quadro no feed-runtime e modelo inteiro montado ao guardar (§15); mudanças em room.ts.

## D. Reclamações do dono sobre a versão do GPT (viram critério de aceite)

- [ ] D1 Desenho da primeira arma estranho.
- [ ] D2 Bala "saindo do nada".
- [ ] D3 Cadê a bandoleira: visível desde o início.
- [ ] D4 Estojo caindo sem barulho.
- [ ] D5 Arma atravessando o personagem. Nada atravessa nada, em nenhuma pose.
- [ ] D6 Golpes, N, F, Shift+F e V sem funcionar em outra arma que não a primeira.
- [ ] D7 J largava a arma em vez de guardar.
- [ ] D8 Depois de pegar a arma do chão, a mira não subia.

## E. Regras desta frente

- Falar com o dono em português, direto. Olhar o print antes de dizer pronto; primeira e terceira pessoa, parado e andando, mira alta, reta e baixa.
- Só o boneco novo. Fuzis da Taurus continuam desativados.
- CLAUDE.md §1 a §20. Golden ou limite não se afrouxa. Sem carga artificial de CPU; no máximo 2 trabalhos pesados na máquina.
- Subagente pequeno, um assunto cada, sonnet por padrão; revisor-anatomia e revisor-naturalidade antes do PR.
- Push só na branch do PR, com `--no-verify`, e CI acompanhado; o dono mescla. Nunca push na main.
- Outras sessões mexem em: `mannequin-hit-rising.ts`, `mannequin-play.ts`, `mannequin-shove-palms.ts`, `palm-push.ts` (fix/empurrao-no-chao), `strike-arm.ts` (feat/golpes-completos), `mannequin-punch-aim.ts` e `aim-region.ts` (feat/faca-no-jogar). Os testes vermelhos de anatomia, boca e mira de game-characters-three na main são da sessão `surgeonfish` (fix/personagens-main-verde): não consertar.

## Decisão do dono (2026-12-25): bandoleira e troca de arma

- [ ] A19 A bandoleira fica presa na própria arma. Ao trocar, a espingarda vai embora com a alça dela, sem desencaixar nada; com a pistola na mão, a 870 fica pendurada na frente do corpo.
- [ ] A20 Até duas armas longas e a pistola no corpo: ao pegar a segunda arma longa, a que sai da mão passa pela alça para as costas e a outra vem para a mão.
- [ ] A21 Cabeça em pé e olhar na direção do tiro, nunca para o chão (vale mirando para cima, reto e para baixo).
- [ ] A22 Nenhuma mão atravessa a arma.
- [ ] A23 (dono, 2026-12-25) Além do cinto, bandoleiras de cartuchos no peito: uma cruzando na diagonal, ou duas em X.
- [ ] A24 (dono, 2026-12-25) A recarga pega o cartucho onde ele está (cintura ou peito): a mão vai até a presilha de onde ele some. Conferido por medida e por print.

## Outra frente, para spec própria depois da 870: tática de escudo (dono, 2026-12-25)

- [ ] E1 Chegar perto de quem tem escudo e pedir cobertura ("Pedir cobertura"); o escudeiro vai à frente.
- [ ] E2 O dono escolheu "você guia": o escudeiro anda, para, abaixa e vira conforme o movimento do jogador; um aperto no ombro manda avançar.
- [ ] E3 Quem vai atrás fica encostado, com a mão no ombro dele, e atira pela borda do lado livre; o cano nunca aponta para as costas do escudeiro.

## R. Relatos do dono na sala (2026-12-26)

- [ ] R1 O cartucho deflagrado, depois do tiro, sai do ar e não da arma. Causa: ele era convertido da física para a arma antes de o corpo assumir o giro do ombro recuado (38 cm fora). Corrigido (`settled` em `long-gun-actions.ts`), medido em teste e na sala; falta o dono confirmar.
- [ ] R2 Cano serrado e cano longo não mudam o desenho (o dado só muda alcance e dispersão; não há modelo).
- [ ] R3 J não guarda a arma (arma longa não tem coldre; depende da bandoleira, A19/A20).
- [ ] R4 H não faz nada (guarda baixa, A9).
- [ ] R5 Ao terminar de recarregar tudo, engatilhar. Hoje, com a arma vazia, bombeia depois do primeiro cartucho. Proposta: câmara vazia, bombear no fim; câmara cheia, só conferir a câmara (bombear jogaria fora um cartucho cheio).
- [ ] R6 Visualizar a arma (N) não funciona.
- [ ] R7 Sem coronhada (G) (A8).
- [ ] R8 AA-12, Boito, Franchi e as demais: palma aberta atravessando, dedo fora do gatilho, sem recarga e sem cartuchos (ainda não adaptadas).

## P. Tudo o que a pistola tem, comparado com a 870 (2026-12-26)

Estado: FEITO (medido), FALTA ACERTAR, NÃO EXISTE, NÃO TESTADO. Vale depois para as outras calibre 12.

| # | Na pistola | Na calibre 12 | 870 hoje | Item |
|---|---|---|---|---|
| P1 | Empunhadura com duas mãos, dedo no gatilho | coronha no ombro, rosto, mão na telha | FALTA ACERTAR (5 de 30 testes; coronha e cabeça) | A1, A21, A22 |
| P2 | Mira em 1ª pessoa | massa de mira no olho | FALTA ACERTAR (mão e braço tapam a tela) | A1 |
| P3 | Tiro, coice por peso | tranco no ombro e tronco | NÃO TESTADO no olho do dono | A4 |
| P4 | Ferrolho após o tiro, estojo saindo | bombear, estojo pela janela | FALTA ACERTAR | A2, R1 |
| P5 | Recarga por carregador | cartucho a cartucho, interrompível | FALTA ACERTAR (engatilhar no fim) | A3, A24, R5 |
| P6 | Puxar o ferrolho (F) | bombear à mão | NÃO EXISTE | A5 |
| P7 | Conferir a câmara (Z) | recuar a telha um pouco e olhar | NÃO EXISTE | A5 |
| P8 | Visualizar (N) | virar a arma com as mãos | NÃO EXISTE | A5, R6 |
| P9 | Trava (B) | botão no guarda-mato | NÃO EXISTE | A5 |
| P10 | Pane e destravar (X) | falha de alimentação ou ejeção | NÃO EXISTE | A5 |
| P11 | Cão (vírgula) | só Boito e Winchester, se o modelo tiver | NÃO EXISTE | A5 |
| P12 | Coldre (J), cinto e coxa | bandoleira presa na arma: peito e costas | NÃO EXISTE | A19, A20, R3 |
| P13 | Guarda alta e baixa (O, H), andando e correndo | idem | NÃO EXISTE | A9, R4 |
| P14 | Coronhada por região (G), marca e sangue | coronhada com a coronha e estocada com o cano | NÃO EXISTE | A8, R7 |
| P15 | Carregadores contados no corpo | cartuchos no cinto e no peito | cinto FEITO; peito NÃO EXISTE | A7, A23 |
| P16 | Uma mão / duas pistolas (Shift+O, Shift+J) | não se aplica; vale arma longa + pistola | NÃO EXISTE | A20 |
| P17 | Agachado e joelho | joelho dos dois lados, baixo no calcanhar | NÃO TESTADO | A12 |
| P18 | Deitado e rastejando | idem | NÃO TESTADO | A12 |
| P19 | Andar e correr | idem | NÃO TESTADO | A9, A12 |
| P20 | Canhoto e mulher | idem | FALTA ACERTAR (só em teste, sem print) | P1 |
| P21 | Desarme pelo NPC e arma no chão | idem | NÃO TESTADO | A11 |
| P22 | Escudo | atirador atrás do escudeiro (frente própria) | NÃO EXISTE | E1–E3 |
| P23 | Acessórios (T): lanterna, laser, ponto vermelho | + cano serrado e longo | NÃO TESTADO; cano NÃO EXISTE | A13, R2 |
| P24 | Sons um a um | bomba, cartucho, tiro, estojo | NÃO TESTADO | A15 |
| P25 | Contrato tipado e bancada (§20) | contrato de espingarda | NÃO EXISTE (só `LONG_GUNS` com mecanismo e alimentação) | A16 |
| P26 | Desenho revisado arma por arma | idem | NÃO EXISTE | A14, A18 |
| P27 | Desempenho medido | idem | NÃO TESTADO | — |
| P28 | Tecla sem ação avisa na tela | idem | NÃO EXISTE (falha em silêncio) | A11 |

2026-12-26: contrato de P7 (conferir), P8 (visualizar) e P12 (guardar e trazer para a frente) escrito em `LONG_GUNS`, com teste. **Só o contrato**: as teclas N, Z e J continuam sem efeito na 870 até a animação existir.

- [ ] R9 (dono, 2026-12-26) Lanterna e laser na calibre 12. Hoje a 870 só tem encaixe de cano e de bandoleira (`canFit`): não aceita lanterna, laser nem ponto vermelho. Como se monta de verdade: telha com lanterna embutida, abraçadeira no tubo/cano para lanterna e laser, trilho na caixa da culatra para o ponto vermelho. Junta com A13.

2026-12-26, R5: recarga com a arma vazia enche o tubo e bombeia no fim; com cartucho na câmara não bombeia. Medido em teste e na sala; falta o dono conferir. Em aberto: atirar no meio de uma recarga vazia dispara sem bombear antes (a regra não sabe que a câmara está vazia).

## Estado após a onda 1 (2026-12-26, madrugada): nada marcado como pronto

- N, Z, G, B e aviso de tecla: existem. F: telha anda, mas não desconta munição. Relatório e prints: `.omc/calibre-12/agentes/maos.md`.
- Falta acertar: arma encosta no braço direito e tórax (N, Z, F, G); F com a coronha na frente do rosto; G com o cano de lado no impacto; B sem peça no modelo; Z sem janela nem latão (A14).
- Cano serrado/longo, lanterna, laser, ponto vermelho: desenhados na 870 (`agentes/acessorios.md`). Falta: lanterna com folga sob a arma; menu T só tem tecla até 9; golden das duas peças novas por gravar.

## Onda 2 (2026-12-26): bandoleira, J, guardas, cartuchos no peito

Feitos e medidos em teste na 870 (`.omc/calibre-12/agentes/onda2.md`), prints só de homem destro. Raspa até ~6 cm no braço ao guardar. Nada marcado como pronto.

## Onda 3 (2026-12-26): postura de tiro

Causas e medidas em `.omc/calibre-12/agentes/onda3.md`. 3ª pessoa: coronha no corpo ≤ 14 mm (eram 64), cabeça ≤ 21,8°. 1ª pessoa: câmera a ≤ 1 mm da linha de mira. Aberto: 15 testes de gestos (poses da postura antiga), coronhada em 1ª pessoa tapando a tela, recarga interrompida, agachado/deitado/andando.

## Onda 4 (2026-12-26): gestos na postura nova e recarga interrompida

162/162 nos testes de arma longa; atirar no meio de recarga vazia bombeia antes (R5 fechado em teste). Aberto: coronhada em 1ª pessoa tapa ~42% da tela (pico 66%); recarga `in_hand` em tubo vazio atira sem bombear. Detalhes: `.omc/calibre-12/agentes/onda4.md`.

- [ ] R10 (dono, 2026-12-26, com print) As bandoleiras de cartuchos no peito entram por baixo da pele nos ombros.

- [ ] R11 (dono, 2026-12-26) Colete com a pistola e os pentes, junto com a calibre 12 e os cartuchos: o usuário pode usar tudo ao mesmo tempo (coldre no peito e na cintura, saque, troca de pente, recarga da 12), sem uma coisa atravessar a outra.

## Onda 5 e tiras (2026-12-26)

Andar, correr, joelho, deitado, desarme, som da bandoleira (`agentes/onda5.md`); R10 corrigido e R11 medido (`agentes/tiras.md`). Aberto: recarga deitado (mão 9–13 cm curta), rastejando (cabeça 50 mm na caixa), cinto agachado/deitado, coronha na tela em 1ª pessoa, 870 sem mão por um instante no desarme.

- R12 (dono, 2026-12-26, com print): braço de apoio quase reto na 870 e olho fora da linha de mira. Em correção.
- R13 (dono, 2026-12-26): coisas entram na pele durante o movimento. Falta medir o movimento inteiro, não só pose parada (depois da postura).

## Onda 6 (posturas, `agentes/onda6-posturas.md`)

Recarga deitado e agachado, rastejo, cotovelo e bochecha em pé (R12): medidos no teste; prints só de homem destro e mulher canhota. Abertos: cabeça/arma até 23 mm rastejando; mão de apoio na traseira da telha; ombro subindo ~24° (passar no revisor-anatomia); coronha grande na tela em 1ª pessoa. R13 (pele em movimento): em correção.

## Onda 7 (R13, pele em movimento, `agentes/onda7-pele.md`)

Pior caso caiu de 67 mm para 38 mm. Abertos: bombear homem com colete (22 mm R, 38/31 mm L, este fora da varredura), 15–27 mm de braço contra o que veste (recarga, agachada andando, trazer das costas, saque da pistola); custo por quadro não medido; guarda baixa mudou (4 cm à frente, cano 26°), dono olhar.
- R14 (achado nos prints): mulher com colete mira com a cabeça tombada quase de lado. Em correção.

## Onda 9 (contrato e chumbo, `agentes/onda9-contrato.md`)

A16 feito para a 870; 11 armas pendentes. A10 funciona (9 bagos, abre com a distância). Decisão do dono pendente: leque `pelletSpreadDeg` 3 (sem fonte, ~10,5 cm/m, contradiz `patternCm`) contra ~2,8 cm/m (0.8; quebra 3 testes de `launcher-shot-wall`, causa não verificada); capacidade 6 no arsenal contra 4 no manual da 870.

## Escopo (dono, 2026-12-26): "fecha a 870"

As outras 11 espingardas 12 e a tática com escudo (E1–E3) ficam para depois. Fechar a cabeça tombada (R14), conferir, e o dono testa a 870 com os defeitos abertos listados acima.

## Onda 8 (R14, `agentes/onda8-cabeca.md`)

Cabeça ereta (9–15° de inclinação, antes 34–50°), ombro 15°. Abertos: bochecha entra 4–10 mm na coronha; 1ª pessoa com a coronha tampando a mira. `tests/support/gun-in-body.ts` mudou (não contar o que está acima da abertura do pescoço). Aguardando o dono testar a 870.

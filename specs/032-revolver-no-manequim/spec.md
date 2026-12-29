# 032 — Revólver no manequim

Pedido do dono em 27/12/2026: levar para os revólveres os contratos e a bancada feitos para as pistolas (spec 031 e regra 20).
Plano em [`plan.md`](plan.md), tarefas em [`tasks.md`](tasks.md).

## Armas

`taurus_82` (fora do menu), `sw_686`, `sw_model_29`, `colt_python`, e os genéricos `revolver_357` e `revolver_38`.

## Ponto de partida

Levantamento por leitura do código em 27/12/2026. Nenhum teste rodado e nenhuma sala vista; a T2.2 confirma ou derruba cada item.

| Situação | Onde |
|---|---|
| Os seis usam o mesmo contrato `DOUBLE_SINGLE`: cão e gatilho, nada de tambor | `game-weapons/src/handguns.ts` |
| As quatro fontes são enciclopédia, comparador e resenhas; a regra 20 pede manual ou fabricante | `handguns.ts` |
| Model 29 e Taurus 82 são o traçado do 686 ampliado (1,09) e reduzido (0,94) | `game-weapons-three/src/models/revolver.ts` |
| As fotos citam "Wikimedia Commons" sem arquivo, autor ou licença | `models/revolver-trace.ts` |
| Recarga bala a bala é a regra padrão, mas o corpo toca o carregador rápido | `game-weapons/src/reload.ts`, `game-characters-three/src/test-area/mannequin-range.ts` |
| Em terceira pessoa o tambor conta os tiros por conta própria, sem ler a munição da arma | `game-weapons-three/src/fx/sidearm-cylinder.ts` |
| Um só sentido de giro e um só gesto de retém para todos os fabricantes | `fx/revolver-cylinder.ts`, `fx/sidearm-cylinder.ts` |
| Conferir a câmara exige ferrolho: revólver não tem a ação | `fx/sidearm-actions.ts` |
| Dedos, guarda e coronhada percorrem só o menu e pulam o `taurus_82` | `handgun-fingers-clear`, `handgun-guard`, `handgun-guard-fingers`, `handgun-whip` |
| Escudo, desarme, deitado e uma mão testam um ou dois revólveres | testes de `game-weapons-three` |
| `reload-visible.test.ts` aceita `>= 0` e não reprova nunca | mesmo arquivo |
| "A mão está esquisita" e "quem põe as balas é a mão que segura" seguem abertos | `docs/checklist-ajustes.md` §1 |

## Requisitos

1. **Contrato do tambor**, tipado, lido por desenho, mãos, som e sala, sem `if` por nome: número de câmaras, sentido de giro, direção do retém, curso do
   extrator (os estojos saem inteiros ou não) e calibres aceitos.
2. **Fonte lida** (manual ou página do fabricante) para cada campo do contrato. O que não for achado fica numa lista no teste, que só diminui.
3. **Desenho próprio** do Model 29 e do Taurus 82, de foto com arquivo, autor e licença anotados; a mesma anotação para o 686 e o Python.
4. **Recarga bala a bala**, vazia e parcial: abrir, tirar os estojos, pôr uma bala por vez, fechar. Na parcial, a bala viva fica no tambor.
5. **Um só estado do tambor**: primeira e terceira pessoa mostram as mesmas câmaras cheias, gastas e vazias, lidas da munição da arma.
6. **Conferir o tambor**: abrir, olhar e fechar, com animação e som.
7. **Mãos**: a mão de apoio municia; nenhum dedo atravessa a outra mão ou a arma, nas duas pegadas e nas duas câmeras.
8. **Bancada** percorrendo os seis revólveres, inclusive o que está fora do menu.

## Herdado das pistolas, só conferir

Sacar, guardar, olhar a arma, coldres e porta-carregador rápido, coronhada, desarme, guarda alta e baixa, escudo, par, deitado, ajoelhado, correndo,
canhoto, cão, sons de tiro e de tambor.

## Não se aplica

Ferrolho, trava, seletor, desarmador, bala extra na câmara, carregador estendido e silenciador.

## Decisões tomadas por padrão (o dono pode trocar)

| Assunto | Decisão |
|---|---|
| `taurus_82` | Continua fora do menu; entra em todos os testes |
| Genéricos | Seguem o contrato do modelo de marca com que são desenhados; dispensam fonte própria |
| .38 no .357 | O contrato declara os calibres aceitos; **carregar** o outro calibre fica fora desta spec |
| Acessórios (ponto vermelho, lanterna) | Só entra se o manual ou o fabricante mostrar o encaixe de fábrica; senão `mounts` segue vazio |

## Vale para a entrega

§5 (duas câmeras), §13 (sem z-fighting), §16 (causa raiz), §17 (uma montagem), §18 (toda ação com animação), §20 (contrato de pistola e revólver),
piso de 30 fps, nenhuma nova alocação por quadro.

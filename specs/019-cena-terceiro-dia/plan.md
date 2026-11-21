# Plano — Spec 019

## Princípio

**Toda fase termina com os números da cena gravados**, por trecho, no `evidence.md`, com o JSON ao lado em `medicoes/`. O trabalho de desempenho
é ordenado pelo que a cena mostra: o maior módulo do pior trecho vem primeiro (regra 15,
[`15-quadro-e-desempenho.md`](../regras/15-quadro-e-desempenho.md)). Cada fase pode ser entregue sozinha e deixa a cena rodando.

## Ordem com outras specs

- **Depende da D0.** Com a D0 em (a), as Fases 0 e 1 usam o host e o traçado da 011 (`createKitWorld`, `examples/reference-district`) e esta
  spec acrescenta o cenário `?run=street`, o diretor e a régua por trecho. Com (b), a cena tem exemplo próprio e o mesmo host.
- **As Fases 2 a 5 precisam da ação do jogador (G2),** que é a Fase 1b da 011. Até lá, a cena mede só o estático e os trechos sem ação.
- No máximo duas frentes ao mesmo tempo (regra da 011). Esta spec não abre frente nova enquanto a 011 e a 018 estiverem abertas, a não ser a
  Fase 0, que é só medição e esqueleto.

## Fases

| Fase | O que entrega | Portão |
|---|---|---|
| 0 | Inventário confirmado com `kit_owner`/`kit_origin`; desenho do diretor; esqueleto da rua em caixas cinzas, sem comportamento; script da régua; **primeira medição da cena vazia** | JSON da cena vazia gravado; `check:layers` com a regra nova; A1 e A3 |
| 1 | Cena estática completa: casas de planta ao longo da rua (G3), farmácia, mercado, postes, plantas, carros parados e o batido, interiores, clima nublado parado | régua do estático; prints nas duas câmeras; A2, A8 |
| 2 | Trechos 1 a 4 (`interior`, `loot`, `street`, `breach`) tocados pelo diretor | régua por trecho; A4 parcial (4 marcadores), A5, A6 parcial |
| 3 | Trecho 5 e a primeira parte do 6: horda pelo alarme e pelo barulho, tiro, infecção | régua por trecho com a horda da D3 |
| 4 | Final do trecho 6 e o 7: explosivo, muro, carro, fogo, explosão secundária, chuva aumentando | régua por trecho; pior quadro do `blast` comparado com a M67 da sala |
| 5 | Trecho 8: ligar o carro e fugir | régua dos 8 trechos; A4, A6 completos |
| 6 | Régua na rodada diária, base gravada, rodada na integrada, pedido de rodada em AMD | A7, A9, A10; A11 depois da D7 |

Lacuna sem solução no momento da fase: o trecho roda sem ela, o JSON marca o sistema como `skipped` e a lacuna fica aberta na tabela da
`spec.md` §7. A fase não espera a lacuna.

## Decisões de desenho (desta spec, não do dono)

- **Traçado e roteiro são dados** (JSON), separados do código de montagem. Trocar a ficção não mexe em código.
- **O diretor entrega entrada por tique**, nunca por tempo de relógio, e marca início e fim de cada trecho. É isso que permite comparar rodadas e
  máquinas.
- **A régua é um script só**, que reaproveita `page-stamp.mjs`, `stale-dist.mjs`, o par de páginas por hash, a trava e o modo de prazo. Não se
  copia código do `perf.mjs` nem da `room-explosion.mjs`: o que for comum sai para um módulo de `tools/gpu/`.

## Riscos

Ver `spec.md` §12.

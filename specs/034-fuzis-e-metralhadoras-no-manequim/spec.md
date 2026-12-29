# 034 — Fuzis automáticos e metralhadoras no manequim novo

Pedido do dono (2026-12-28): fazer nas metralhadoras de assalto o que foi feito com pistolas, revólveres e calibre 12 (contratos, desenho,
comportamento), **separando em categorias** e **verificando acessórios e contratos de comportamento**.

Leitura do pedido (minha, a confirmar): "metralhadora de assalto" = os fuzis automáticos **e** as metralhadoras. Submetralhadoras são a spec 033.

Base: `specs/031-pistola-no-manequim`, `specs/032-calibre-12-no-manequim`, `specs/033-submetralhadora-no-manequim`. Nada disso é refeito.

## Categorias

A categoria é o que a arma é, e aparece no menu. O que as mãos fazem sai dos campos do contrato, nunca da categoria nem do nome (§20).

| Categoria | Armas |
|---|---|
| `assault_rifle` fuzil de assalto (cartucho intermediário) | colt_m4a1, colt_m16a2, hk416, taurus_t4*, imbel_ia2, hk_g36, hk_g36k, hk_g36c, steyr_aug_a1, famas, iwi_tavor, l85a2, fn_scar_l, ak_47, akm, ak_74, aks_74u, ak_12 |
| `battle_rifle` fuzil de batalha (7,62×51) | fn_fal, fn_parafal, hk_g3a3, fn_scar_h |
| `light_machine_gun` metralhadora leve | fn_minimi, fn_m249, fn_minimi_para, rpk |
| `general_machine_gun` metralhadora de uso geral | pkm, m60, fn_mag, fn_m240b, mg3, mg42 |
| `heavy_machine_gun` metralhadora pesada ou de montagem | browning_m2, m134 |

\* `offMenu` por decisão do dono: fora do menu, dentro dos testes. `taurus_t4_civil` é só semi: fica em `rifle`, com `sks` e `m1_garand`.
`vss_vintorez`, `m14_ebr`, `svd_dragunov` e `knights_sr_25_mk11` são de precisão (`dmr`).

`WeaponDef.category` continua `rifle`, `dmr` ou `machine_gun` (postura, som, slots e regras dos jogos leem dela); a categoria fina é do contrato.

## Entrega

| Item | Aceite |
|---|---|
| S1 Contrato `AUTOMATIC_GUNS` | Toda arma da tabela tem contrato; cada fato com a página lida, ou `null` numa lista de pendentes que só diminui |
| S2 Categorias no menu | Uma seção por categoria, em português e inglês |
| S3 Acessórios | O que cada arma aceita, declarado e conferido no catálogo inteiro, nos dois sentidos (aceita, não aceita) |
| S4 Dados | Modos, capacidade, massa e medidas do arsenal iguais à fonte |
| S5 Uma arma inteira: M4A1 | As ações da `lista-do-dono.md`, 1ª e 3ª pessoa, print ao dono antes de espalhar |
| S6 As demais | Por mecanismo: AR, Kalashnikov, bullpup, 7,62, fita com bipé, montadas |
| S7 Desenho | Foto com licença anotada, silhueta, peças móveis separadas, sem marca |

## Dependência

S5 em diante usa a troca de carregador em arma longa, que a spec 033 (tarefa 2.3) está fazendo na branch `feat/submetralhadoras`. Dois mecanismos não.
Aqui não se mexe em `firearm-in-hand.ts` nem em `long-gun-actions.ts` antes disso. A fita (tampa, bandeja, corrente) é desta spec.

# 033 — Submetralhadora no manequim novo

Pedido do dono (2026-12-28): tudo o que foi feito com pistolas, revólveres e calibre 12 (contratos, desenho, comportamento) agora nas submetralhadoras.

Base: `specs/031-pistola-no-manequim` (troca de carregador, ferrolho, alavancas, acessórios), `specs/032-revolver-no-manequim` e
`specs/032-calibre-12-no-manequim` (coronha no ombro, rosto na coronha, bandoleira, guardas, coronhada, cartuchos e colete). Nada disso é refeito:
a submetralhadora junta o carregador da pistola com o corpo da arma longa.

**Régua de pronto: as pistolas** (dono, 2026-12-28: "o de pistolas está com a cobertura maior em questão de estar pronto"). Onde pistola e calibre 12
resolvem a mesma coisa de jeitos diferentes, vale o da pistola. Da 12 vem só o que a pistola não tem: ombro, rosto na coronha, bandoleira e coronhada de
arma longa; essa parte ainda tem defeitos abertos (`checklist-870.md`) e não é dada como certa.

## Armas

20 no menu; `taurus_smt9` continua desativada (`offMenu`, decisão do dono em 24/12) mas passa nos testes.

| Família (como as mãos trabalham) | Armas |
|---|---|
| F1. Carregador à frente do gatilho, ferrolho fechado | hk_mp5a3, hk_mp5sd3, hk_ump_45, hk_ump9, kriss_vector, cz_scorpion_evo_3, sig_mpx, pp19_bizon |
| F2. Curta, sem coronha ou de coronha mínima | hk_mp5k, vz61 |
| F3. Carregador dentro do punho | uzi, mini_uzi, mac_10, hk_mp7a1, bt_mp9 |
| F4. Clássicas de ferrolho aberto | mp40, ppsh_41, thompson_m1a1 |
| F5. Carregador em cima, bullpup | fn_p90, fn_ps90 |

A família é só a ordem de trabalho. No código ninguém pergunta pela família nem pelo nome: as mãos leem o contrato (§20).

## O que é próprio da submetralhadora

1. **Ferrolho aberto ou fechado.** Com ferrolho aberto (Uzi, MAC-10, MP40, PPSh...) não existe bala na câmara com a arma pronta: conferir a câmara
   não se aplica (olha-se o carregador), não há "+1" na recarga tática, e o ferrolho anda para a frente no tiro.
2. **Ferrolho que fica ou não aberto no fim do carregador.** Na MP5 não fica: a recarga vazia começa pela alavanca de manejo.
3. **Rajada.** O recuo acumula e a mira sobe e volta; o corpo aguenta o empurrão contínuo sem tremer a cabeça; estojos saem na cadência.
4. **Seletor** com as posições reais, na ordem real, com o dedo que alcança, som e efeito (trava, semi, rajada, automático).
5. **Coronha que dobra ou recolhe**, com a mão que a trabalha; recolhida, a arma sai do ombro e muda a pegada e a mira.
6. **Mão de apoio** onde se segura de verdade (guarda-mão, punho frontal, alça), nunca no carregador quando o manual proíbe.

## Entrega

| Item | Aceite (medido **e** visto no print, 1ª e 3ª pessoa) |
|---|---|
| S1 Contrato | Toda submetralhadora com contrato e fonte; o que não foi lido fica `null` e numa lista que só diminui |
| S2 Dados | Modos, cadência, capacidade, massa e medidas do arsenal iguais à fonte |
| S3 Uma arma inteira: MP5A3 | Tudo da tabela P de `lista-do-dono.md`; print ao dono antes de espalhar |
| S4 As demais | Família por família, na ordem da tabela acima |
| S5 Desenho | Foto com licença anotada, silhueta, boca furada, janela de ejeção, peças móveis separadas, sem marca |
| S6 Bancada | Os testes percorrem o contrato: arma nova é medida sem editar teste |

## Dependência

A branch sai de `Andersonfrfilho/calibre-12-no-manequim` (636d075d4), ainda não mesclada e em uso por outra sessão. Regras de convivência:

- Não editar o worktree dela. Acompanhar os commits dela por merge.
- Código novo em arquivo próprio; em `firearm-in-hand.ts` só a ligação, porque a outra sessão está mexendo nele.
- Saiga-12 e AA-12 (T5 da 032) trocam carregador numa arma longa: usam o mesmo mecanismo daqui, não um segundo.

## Fora

Metralhadoras, lançadores e granadas (próximos grupos da ordem do dono) e fuzis.

---
'@adatechnology/game-destruction': patch
---

O cobrimento de um bloco que um tiro arranca de um membro armado (pilar, poste, viga) sai da seção da faixa, não só as crateras dentro dele (`wearMember`): o concreto fora dos estribos (`REBAR_COVER` de cada face) que lascou não carrega nada; o núcleo confinado pelos estribos só vai com o corte da faixa. Toda faixa que o bloco leva além do corte (`MEMBER_CUT_LOSS`) é cortada na hora, a do tiro ou a vizinha (`cutBand`).

---
'@adatechnology/game-vfx': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-vehicles': minor
---

O fogo de dentro do carro não atravessa mais o teto. A chama passa a ser carregada pelo ar como a fumaça (os sprites aditivos do Workshop e o tipo
fixo `fire` respeitam os espaços fechados; brasa e gota continuam caindo). Dentro de um espaço fechado o efeito fica a meio tamanho da parede
(`ConfineMove.inner`, e o parâmetro `inner` de `Confiner.confine`), sai livre por abertura inteira e, por fresta com vazão, já aparece do lado de
fora. Banco e painel pegam fogo na temperatura do material (`CABIN_PARTS` com `ignitionC` e `fuelShare`): antes a cabine só queimava na carcaça.

O espaço fechado aceita um teto que não é reto: `Enclosure.ceiling` (`game-contracts`, `VfxEnclosure.ceiling` em `game-vfx`), alturas do teto ao longo
do comprimento da caixa. A cabine do veículo passa a declarar a linha do teto e dos vidros, lida do corpo desenhado (`roofLine`, `knownRoofLine`,
`roofLineAt`, `ROOF_LINE_SAMPLES`, `UNDER_SKIN` em `game-vehicles`): junto ao para-brisa a caixa ficava até 35 cm acima da chapa.

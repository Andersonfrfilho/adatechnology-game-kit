---
'@adatechnology/game-floorplan-three': minor
---

As espécies das plantas da casa chegam só por opção: `vegetation.GameVegetationSpecies` no renderizador e `vegetationSpecies` no `furnitureSpec` (o preset é `defaultVegetationSpecies()` do `game-kit-defaults`). O adaptador não importa mais o pacote de conteúdo `game-vegetation-species`. Sem as espécies, uma casa com plantas (ou uma planta/floreira montada sozinha) falha com `MissingVegetationSpeciesError`, que diz a opção que falta: a casa nunca desenha planta própria nem a deixa de fora.

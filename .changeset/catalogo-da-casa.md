---
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-kit-defaults': minor
---

Catálogo da casa no SDK (spec 024, G0): `houseCatalogueCases(content)` em `@adatechnology/game-floorplan-three/testing` lista todo caso do que uma casa do kit tem (os tipos interativos, os móveis da planta pelos dois caminhos do §17, as espécies que a casa desenha e os achados), a mesma lista que a sala `?area=house_complete` põe e que as guardas de catálogo percorrem. O conteúdo vem por opção; o padrão do kit é `defaultHouseCatalogueContent()` de `@adatechnology/game-kit-defaults` (que passa a depender de `game-interactables-household` e `game-items-goods`). Carro, carro pequeno, moto, bicicleta e edícula deixam de ser móveis da sala. As tabelas de espécies da vegetação da casa saem para `houseVegetationMaps()`, sem mudar o desenho.

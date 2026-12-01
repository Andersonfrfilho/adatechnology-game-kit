---
'@adatechnology/game-items-goods': patch
'@adatechnology/game-items-three': minor
---

O material que o catálogo declara é o material com que o item quebra: `tagForDestruction` lê as partes do item (`DrawableItem.parts`, `DestructionTagOptions.parts`) e um item de uma parte só é todo daquele material, seja qual for a tinta do modelo ou da forma simples (a taça e o copo são vidro, o frasco de detergente plástico, a esponja espuma, o chinelo borracha, o prato louça). O pacote de bens põe por baixo do item as partes do seu tipo (`tableware` é louça, `metal_can` aço), como já fazia com o lacre; o copo passa a ser de vidro.

---
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-three': patch
---

O interior de um veículo responde ao tiro como o que é. Os construtores do interior marcam as malhas (`userData.cabin`, `cabin-part.ts`) e o modelo de peças ganha `seats` (papel `seat`, material `fabric`) e `dashboard` (papel `trim`, `plastic`: painel, volante, manche e console), com as etiquetas `cabin`. Antes o banco não era peça: num carro o tiro passava sem evento e num ônibus respondia como a lateral de aço. A bala atravessa o banco perdendo pouco (resistência do `fabric`), sem faísca; o módulo de veículos não pede faísca nem som de chapa para peça de cabine (`cabinIdsOf`). A tela e os mostradores do painel deixam de ser contados como lâmpada da carroceria (`strayLampsOf`). `PartRole` ganha `seat` e `trim`; quem valida materiais das peças precisa aceitar `fabric`. Exporta `CABIN_PARTS`, `cabinPartOf` e `isCabinPartId`.

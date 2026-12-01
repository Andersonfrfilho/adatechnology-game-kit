---
'@adatechnology/game-vfx': minor
'@adatechnology/game-vehicles-three': minor
---

O vidro de um carro pede o efeito pelo tipo de vidro. `game-vfx` ganha `vehicle_glass_chip` (laminado: pó e grãos no ponto do tiro) e `vehicle_glass_shatter` (temperado: brilhos e pó, os grãos são do veículo). O módulo de veículos deixa de pedir `glass_burst` (a vitrine, 75 cacos de 5 a 18 cm) para todo `hole` e `fracture` de vidro e pede um efeito por vidro (`glassEffectsOf`); `VehicleEffectIds` ganha `glassChip` e o padrão de `glass` passa a ser `vehicle_glass_shatter`. **Quem monta `VehicleEffectIds` à mão precisa passar `glassChip`** (campo obrigatório novo). O que é vidro vem do modelo de peças (`paneIdsOf`), não do nome: `glassEffectsOf` e `isGlassEvent` recebem o conjunto de vidros do veículo.

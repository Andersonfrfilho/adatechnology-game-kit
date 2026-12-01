---
'@adatechnology/game-interactables': minor
---

O entupimento do vaso entra no save: o mundo guarda a água de cada bacia com sifão (`World.drain(objeto, bacia)`, `BasinDrain.save`/`restore`, `WorldState.objects[id].drains`), e os usos do vaso leem a água dali. Salvar e carregar devolve a água, a caixa, o entupimento e o que está na bacia ou entalado no sifão; `ObjectControls.serialize`/`load` salvam um objeto com controles.

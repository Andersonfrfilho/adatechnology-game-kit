---
'@adatechnology/game-floorplan-three': minor
---

Todo tipo de móvel da planta tem um uso do corpo ou diz por que não (`PLAN_FURNITURE_SEATS`, `PLAN_FURNITURE_WITHOUT_USE`, dívida que só diminui): o balanço e a sauna são para sentar, a espreguiçadeira para deitar, a banheira de imersão para sentar dentro, e `furnitureItems` entrega esses assentos ao host. A casa montada da planta também os oferece: o balanço, a sauna, a banheira e a espreguiçadeira viram alvo da casa (`InteractiveItem.seats` com o quadro da peça em `mount`, aviso "E: sentar"/"E: deitar"), e a área de teste leva o corpo pelo `ModuleHost.seating`.

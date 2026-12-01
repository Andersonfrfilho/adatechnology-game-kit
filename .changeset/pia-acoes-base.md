---
'@adatechnology/game-items': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-three': patch
---

Base das ações da pia: espuma genérica que a água enxágua (`foam.ts` do game-items), o host das ações lendo e mexendo nos itens ao alcance (`ItemControlsHost.itemAt`, `itemsInside`, `takeDose`, `playUse`, `holdItem`, `placeItem`, `setDirt`, `fillItem`, `drinkItem`, `lather`, `rinse`) e os usos `wash` e `drink` em `ObjectSpec.uses`, com a rotina de abrir a torneira, ensaboar, enxaguar pela vazão da torneira e fechar, ou encher o copo, fechar, beber e devolver. As peças sem água da rede (`mains.water: false`) deixam de receber água.

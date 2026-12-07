---
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-household': minor
'@adatechnology/game-interactables-three': patch
'@adatechnology/game-test-room': patch
---

O que está numa prateleira cai quando ela some. `SlotSpec.on` diz em que partes de destruição cada vaga se apoia; a montagem da casa (`assembleHouseholdType`) mede isso das tábuas desenhadas logo abaixo da vaga (ou da parte em que ela anda, ou das vagas de baixo) e escreve no spec de todo cômodo que desenha a peça (`HouseholdAssembly.slotSupports`). `drawSlotContents` e `createContentsView` levam o apoio para `userData.contents.on`, e a sala solta a pilha como item solto assim que nenhuma dessas partes está inteira na peça, quando uma parte sai como peça própria e quando a peça tomba mais de 45°.

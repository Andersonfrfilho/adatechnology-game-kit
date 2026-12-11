---
'@adatechnology/game-test-room': minor
---

`createHeadlessRoom(options)` e `headlessRenderer()`: a sala de teste sem tela (um contêiner no documento e um renderizador que não desenha), o caminho único com que os testes de cada pacote montam a sala (spec 025, TA.0). Quem chama passa a física e libera a sala ao fim do teste.

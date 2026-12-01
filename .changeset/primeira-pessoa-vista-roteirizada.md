---
'@adatechnology/game-test-room': patch
'@adatechnology/game-characters-three': patch
---

Em primeira pessoa, uma vista pedida por roteiro (`room.look`: cenários, a mesa de testes, a vista com que uma área abre) deixava a câmera no meio do corpo, acima do colarinho, e olhando para baixo aparecia um arco azul enorme: o alto da camisa com a abertura do pescoço. A vista continua exatamente onde o roteiro pede, e agora o corpo recua para que os olhos fiquem nela (`createEyePlacement`, que sai de `room.ts`). E, ao levantar depois de agachar ou sentar, o tronco volta ao repouso: a inclinação da pose ficava no corpo e o olho de pé ficava 5 cm mais baixo.

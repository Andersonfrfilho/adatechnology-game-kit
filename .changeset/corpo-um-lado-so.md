---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-characters-people': minor
'@adatechnology/game-characters-undead': minor
---

Uma convenção só de lados no corpo (spec 027): o personagem olha para +z, a esquerda dele é +x e a direita −x. As chaves de pose (`armL/armR`, `elbL/elbR`, `armLz/armRz`, `legL/legR`, `kneeL/kneeR`), os canais dos clipes, `mirrorPoseClip`, as posturas dos mortos-vivos e os cortes do construtor chamam de esquerdo o membro que está em +x (antes o braço em +x se chamava `armR` e a perna em −x `legL`). O rig ganha os campos nomeados `armL`, `armR`, `legL` e `legR` (nenhum índice de lista carrega lado); `RestPose` e `GaitSample` passam de lista para `{ L, R }`. Nenhuma pose, tamanho ou desenho muda: os hashes de matriz de todos os nós de cada clipe, marcha e estado do avatar ficam idênticos.

---
'@adatechnology/game-weapons': patch
'@adatechnology/game-weapons-three': patch
'@adatechnology/game-characters-three': patch
'@adatechnology/game-contracts': patch
'@adatechnology/game-test-room': patch
---

O revólver no corpo recarrega uma bala por vez: abre, solta só os estojos (a bala viva fica), leva uma bala por câmara vazia com a mão de apoio e fecha; interrompida, fica no tambor o que já entrou. O carregador rápido só é usado enquanto há um no porta-carregador. A recarga dura o que a regra diz (abrir 1,2 s, `perRound` por bala, fechar 0,86 s), o evento de recarga leva `rounds` e cada bala tem o seu som. Depois do tiro, a câmara deflagrada fica no cano.

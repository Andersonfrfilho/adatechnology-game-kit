---
'@adatechnology/game-destruction': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-test-room': patch
---

Revisão do #681: o raio que nasce dentro de um vão só encontra a peça quando é bala, estilhaço ou corpo em voo (mira e oclusão ficam como antes, e o golden de fratura volta ao da main); a peça arremessada usa o mesmo raio de corpo em voo que a granada (`flyingBodyHit`); a marca assentada na face curva testa só os triângulos sob ela (cerca de 1.400 por marca em vez de 11 mil), reaproveita os temporários e não guarda a face depois de desenhar.

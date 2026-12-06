---
'@adatechnology/game-test-room': patch
---

O log da sala guarda a sessão inteira: só as linhas de desempenho por quadro (`slow_frame`, `long_frame`, `long_task`, `gc_pause`) têm limite (as 5.000 mais novas); as mais antigas saem e a primeira linha do log (`log_trimmed`) diz quantas saíram, de que tipo e entre que horas. Antes o log inteiro ficava nas últimas 5.000 linhas, e uma sessão de 29 min com quadros lentos chegava só com os últimos 3,5 min.

---
'@adatechnology/game-vehicles': patch
---

O engate de reboque sai de baixo da saia traseira, sem atravessar o para-choque nem a carroceria. A posição vem do desenho do veículo (`hitchSeatOf`): o pescoço e a bola ficam logo atrás da parte mais traseira da carroceria na altura do engate (para-choque, saia, estribo), nunca à frente da traseira medida do veículo; o receptor fica logo abaixo do que passa por cima dele. O desenho do engate (receptor, pescoço, colar e bola de 50 mm) veio do trabalho salvo em `backup/2026-12-03/nao-commitado/falhas-carro`. Antes, a barra passava pelo meio do para-choque e, no caminhão-tanque e no trator, o engate ia parar na cabine.

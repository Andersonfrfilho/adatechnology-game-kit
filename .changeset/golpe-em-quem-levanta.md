---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Quem está se levantando leva golpe: soco, chute, rasteira e empurrão acertam o corpo como ele está desenhado, na região que a mira escolhe entre as expostas. Com o quadril abaixo de 75% da altura de pé (`FALL_AGAIN.stands`) ele volta ao chão a partir da pose em que está, sem salto (`fallAgainOf`), e se levanta de novo; acima disso reage como quem está de pé. Nocauteado no meio do levantar, fica no chão. O passo de quem recua ou se vira saindo da base de luta não troca mais as pernas num quadro só (o joelho girava cerca de 49 graus): a base sai enquanto as pernas do passo entram. O chute apertado durante outro golpe acerta quem levanta ou está no chão quando chega a vez dele, e o chute sai mesmo com o clipe de algum pé ainda por compilar. De joelho, com o tronco erguido (`isRaised`), o soco e o empurrão vão ao tronco que está sob a mira, e as mãos não atravessam mais o corpo no caminho. A rasteira mira onde a perna vai estar no contato (`MannequinAvatar.kickReachTo`). Quem volta ao chão não cai mais por dentro do jogador, que recua.

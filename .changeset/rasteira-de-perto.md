---
"@adatechnology/game-characters": minor
"@adatechnology/game-characters-three": minor
---

De perto, a rasteira e os chutes não atravessam mais o outro corpo: o jogador abre a distância que o golpe pede com um passo para trás antes da perna sair (`skeleton.strikeRoomStepOf`, `skeleton.kickRoomOf`), pelas regras de movimento da sala. Sem espaço atrás, a rasteira sai com a perna da frente, que deixa o tronco atrás. O pé inteiro (bordas e dedos), o joelho, a panturrilha e o tronco ficam fora do outro corpo, também quando ele cai por cima da perna (`PlantedKick.keepTrunkOut`). Em quem está no chão, a tecla da rasteira vira o chute no chão, e o pisão e o chute baixo param na pele, com o pé de apoio fora do corpo caído. O pé que chuta não puxa mais o corpo para baixo do piso no chute baixo (o quadril saltava mais de 20 cm num quadro), e o pé de apoio chega ao lugar antes de o outro sair do chão (`StepFeet.begin(..., within)`).

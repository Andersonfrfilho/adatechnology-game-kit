---
'@adatechnology/game-urban': minor
'@adatechnology/game-urban-three': minor
'@adatechnology/game-kit-scene': patch
---

Calçada, guia rebaixada e sarjeta como dados e peças do SDK (fases C-0 e C-b do projeto da calçada).

- `game-urban-three`: some a rampa solta de `parking.ts` (um `Mesh` só de desenho, inclinado dentro da pista, sem colisão, com uma tábua no ar atrás; R9): o acesso de veículo é da calçada, nunca da pista. `drawParking` perde o parâmetro `lowered`. `drawKerbs` ganha `lowered` (a guia rebaixada: pedra a 5 mm da pista no vão e afinando até a guia inteira nas abas) e `gutters` (a sarjeta: faixa de concreto junto à guia, com caimento para ela, contínua no vão da garagem; R32), e devolve `gutter`. `KERB_HEIGHT` e `KERB_WIDTH` leem a seção da rua.
- `game-urban`: `streetSection`, `drivewayOf`, `gutterRiseAt` e `STREET_SECTION_RULES`: pista, sarjeta, guia, passeio de 2,00 m com faixa livre de 1,20 m, rebaixo e rampa de acesso só na faixa de serviço, sem degrau. Medidas com fonte no comentário de `STREET_SECTION_RULES`.
- `game-kit-scene`: o teste do estacionamento passa a afirmar que não há rampa na pista.

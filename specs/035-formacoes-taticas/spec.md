# 035: formações táticas de equipe

Pedido do dono (2026-12-28): "a forma de andar, opções de time para formações táticas".

## O que existe

Nada de formação de equipe no kit. O que se aproveita: `game-crowd` (agentes, obstáculos, portas; `behaviours/survivors.ts`, `flock.ts`), o passo de `game-characters/src/gait` e o
porte da arma da spec 034 (lista W). A roda de conversa de `skeleton/interaction` é outra coisa: corpos parados.

## Proposta

- **Dono**: regra pura no `game-crowd`, sem three.js. Formação é DADO: um lugar por membro (à frente, ao lado, em relação ao líder), o setor que ele vigia e o espaçamento. Formação nova = linha de dado.
- **Formações**: coluna, fila, linha, cunha, V, escalão à direita e à esquerda, losango, em volta (360 graus), e empilhada na porta.
- **Equipe de 2 a 8**; faltando gente, os lugares fecham pela ordem de importância.
- **Movimento**: junto; por lances (metade anda, metade cobre); em corredor estreito a formação vira fila e volta a abrir depois.
- **Comando**: formar, seguir, parar, segurar posição, trocar de formação, dispersar. O jogo decide quem comanda (jogador ou um membro).
- **Quem é da equipe** é do jogo: aliados, soldados, bandidos. O kit não conhece facção.

Os números (distâncias, setores, ordem) precisam de fonte lida, como nas armas; até lá ficam numa lista de pendências.

## Critérios

- F1 Cada membro chega ao seu lugar e olha o seu setor, com equipes de 2 a 8, em toda formação do catálogo.
- F2 Ninguém atravessa ninguém, nem parede, nem ao trocar de formação.
- F3 Nenhuma boca de arma cruza um aliado.
- F4 Passa por porta e corredor e se refaz do outro lado.
- F5 Membro que cai: a formação se fecha.
- F6 Mesma semente, mesmo resultado; custo medido com várias equipes em cena.
- F7 Prints na sala: de cima e em terceira pessoa.

## Ordem

1. Fontes e contrato com o teste de catálogo. 2. Coluna e cunha na sala, print ao dono. 3. As outras formações. 4. Porta, corredor e lances.

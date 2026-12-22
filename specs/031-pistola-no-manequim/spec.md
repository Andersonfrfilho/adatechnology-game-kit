# 031 — Pistola no manequim novo

Requisitos pedidos pelo dono em 22/12/2026. Ainda sem plano nem tarefas.

## Requisitos

1. **Carregadores no corpo**: porta-carregador preso em suporte ou cinta no personagem, visível; a recarga tira o carregador dali.
2. **Recarga completa**: tirar o carregador vazio, pegar o novo na cinta, inserir e puxar o ferrolho nas armas que precisam.
3. **Empunhadura e mira**: com as duas mãos e com uma só.
4. **Destro e canhoto**.
5. **Duas pistolas**, uma em cada mão, com efeito na mira (dispersão e recuo).

## O que o SDK já tem (§1: usar, não recriar)

- `dualWield` em `game-weapons` (quais armas, multiplicadores de dispersão e recuo, tempo de guardar uma para recarregar).
- `hands.slots` em `game-weapons` (lugar no corpo por categoria, como o coldre na cintura).
- Ciclo do ferrolho na recarga de pistola (`game-weapons-three/src/animation/reload-clips.ts`, `PISTOL_RELOAD`).
- Modelos das pistolas e pegada com uma ou duas mãos (`game-weapons-three`).

## Depende de

- O manequim novo ainda não segura arma de fogo. A branch `feat/manequim-armas-brancas` mexe nos mesmos arquivos (avatar, luta, lado da mão) e precisa entrar antes.
- Acerto e furo de bala: branch `feat/manequim-tiro`.

## Vale para a entrega

§5 (primeira e terceira pessoa), §18 (toda ação com animação), §19 (contrato de arma), piso de 30 fps.

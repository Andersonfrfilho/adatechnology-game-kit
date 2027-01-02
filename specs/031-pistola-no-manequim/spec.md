# 031 — Pistola no manequim novo

Requisitos pedidos pelo dono em 22/12/2026. Ainda sem plano nem tarefas.

## Requisitos

1. **Carregadores no corpo**: porta-carregador preso em suporte ou cinta no personagem, visível; a recarga tira o carregador dali.
2. **Recarga completa**: tirar o carregador vazio, pegar o novo na cinta, inserir e puxar o ferrolho nas armas que precisam.
3. **Empunhadura e mira**: com as duas mãos e com uma só.
4. **Destro e canhoto**.
5. **Duas pistolas**, uma em cada mão, com efeito na mira (dispersão e recuo).

6. **Lugar variável dos carregadores e coldres** (cintura, coxa, colete, tornozelo), saque e guarda animados, peso real. O que cabe em cada coldre depende da pistola.
7. **Reação ao tiro por região** (mesma regra do combate de mão, decisão do dono): cabeça, pescoço, ombro, peito, costela, barriga, braço, perna. Todo tiro que acerta alguém vivo tem reação da região, na direção do tiro e com a força do calibre. Os nomes das regiões são os de `feat/regiao-da-mira` (mapa junta -> `SegmentId`), sem segunda lista.
8. **Nenhuma mão atravessa a outra, a arma ou o corpo**: medido por peça desenhada, não só pela posição do punho.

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

## Acessórios, pontaria e comandos da pistola (dono, 2026-12-22)

- **Gatilho**: a cada tiro o indicador puxa e o gatilho recua no eixo de cima, nas duas câmeras (a primeira pessoa antiga gira para a frente: corrigir).
- **Pegada**: uma e duas mãos, destro e canhoto; o médio embaixo do guarda-mato, o polegar em volta do cabo.
- **Trava e seletor**: Glock 17 e 19 sem alavanca (a trava é a lâmina do gatilho); seletor de rajada só na Glock 18, atrás, do lado esquerdo do ferrolho (hoje desenhado do direito); as pistolas com trava de alavanca ganham o movimento do polegar.
- **Miras abertas**: alça com recorte em todas; opcional de fibra (massa vermelha, alça com dois pontos verdes), usada ao mirar em primeira pessoa.
- **Opcionais por pistola, escolhidos no menu que já existe**: lanterna, laser, silenciador, red dot pequeno. Encaixe declarado por modelo (`mounts`), conferido em fonte; peso somado; coldre compatível.
- **Animação de cada opcional** (regra 18), destro e canhoto, nas duas câmeras:
  - lanterna, laser e red dot: ligar e desligar, com o dedo no botão e a luz mudando no instante do toque;
  - silenciador: encaixe (pegar no corpo, levar à boca do cano, rosquear, voltar à pegada) e desencaixe (o inverso, guardando).
- Mira de fibra não liga nem desliga: capta a luz do ambiente.

## Pegadas, porte e coldres (dono, 2026-12-22)

**Pegadas da pistola**, uma escolha por personagem, trocável no menu:

| Pegada | Quando | Efeito |
|---|---|---|
| Duas mãos fechadas (padrão) | combate, tiro rápido, andando | menor recuo, volta mais rápido ao alvo |
| Mão embaixo, apoiando ("xícara e pires") | personagem sem treino, tiro lento parado | firme no primeiro tiro, cano sobe mais, volta mais devagar |
| Uma mão | outra mão ocupada, braço ferido, duas pistolas | mais balanço e mais recuo |

Os multiplicadores de recuo e balanço entram com fonte ou marcados como escolha de jogo; nunca no código solto.

**Porte ao andar**: pistola para cima (cano para o alto, na linha do ombro da mão que atira e inclinado para fora, nunca na frente dos olhos; cotovelos dobrados, dedo fora do gatilho) parado, andando e correndo, e a passagem dela para a mira e de volta. Nas duas câmeras, destro e canhoto, uma e duas mãos.

**Guardar e sacar**: a mão leva a arma ao coldre daquele lugar, encaixa e solta; o saque é o inverso. Dedo fora do gatilho o tempo todo.

**Lugares do coldre** (proposta, a conferir no manequim com cada pistola):

| Lugar | Pistolas | Mão que saca |
|---|---|---|
| Cintura, lado da mão forte (padrão) | todas | forte |
| Cintura, lado oposto (segunda pistola) | todas | a do próprio lado |
| Coxa | todas | a do próprio lado |
| Peito do colete, cruzado (exige colete) | todas menos Desert Eagle, Python e S&W 29 | forte |
| Tornozelo, lado de dentro da perna oposta | só G2C, Makarov e TH380 | forte, ajoelhando |

- Com duas pistolas: uma em cada lado da cintura ou uma em cada coxa.
- Com lanterna, red dot ou silenciador, só o coldre que declara caber; silenciador montado não vai ao tornozelo nem ao peito.
- Pistola não vai nas costas: esse lugar é da arma longa.
- Carregadores: cintura do lado da mão de apoio (padrão), colete ou coxa oposta à do coldre.
- Reaproveitar `createBodySlots` (`game-characters-three/src/player/body-slots.ts`: `hip`, `belt`, `pouchBelt`, `pouchChest`), `hands.slots` e `fx/holstered.ts`; faltam coxa, peito e tornozelo.

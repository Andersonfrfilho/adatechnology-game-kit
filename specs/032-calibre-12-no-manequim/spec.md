# 032 — Calibre 12 no manequim novo: Remington 870, A1 a A4

Lista completa e regras: `lista-do-dono.md`. Aqui só a primeira entrega; as outras armas esperam a aprovação do dono.

## Entrega

| Item | Aceite (medido **e** visto no print, 1ª e 3ª pessoa) |
|---|---|
| A1 | Coronha no ombro, rosto na coronha (cabeça inclinada), mão de apoio na telha; nada atravessa; parado, andando, mira alta, reta e baixa |
| A2 | Telha, ferrolho e mão andam juntos no mesmo relógio; o estojo sai pela janela aberta; som de ir, voltar e do estojo no chão |
| A3 | Um cartucho por vez, do cinto até a porta de carga, o mesmo cartucho na mão; vazia: um pela janela, fecha, depois o tubo; o tiro interrompe |
| A4 | Tranco no ombro e no tronco, proporcional ao calibre, com volta |
| A17 | Bandoleira na arma e munição no corpo (cinto e colete), à vista desde o início, junto com colete, coldres e pistolas |

## Desenho

- **Contrato** `LONG_GUNS` em `game-weapons/src/long-guns.ts` (mecanismo, alimentação, fonte), no molde de `HANDGUNS`: nenhum `if` por nome.
- **Ações** em `game-weapons-three/src/fx/long-gun-actions.ts`, irmã de `sidearm-actions.ts`; `firearm-in-hand.ts` escolhe pelo contrato.
- **Regra**: arma de bomba vazia carrega o primeiro pela janela e bombeia antes do tubo (`reload.ts`), para o gatilho não disparar com a câmara vazia.
- A mão segue a telha porque o alvo dela anda com o mesmo curso que move a peça.
- Estojo, cartucho e queda no chão: os mesmos da pistola (`createThrownRound`, `buildRound`).
- Cartuchos no cinto: desenhados agora para o cartucho não sair do nada; a contagem é o A7.

## Fora

A5 a A16 (menos o mínimo do contrato) e as outras armas. Do trabalho do GPT, só consulta.

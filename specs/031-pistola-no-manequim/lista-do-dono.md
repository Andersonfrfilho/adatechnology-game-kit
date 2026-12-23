# Lista da frente de pistolas (atualizada em 23/12/2026)

Marcar [x] só com medida E print olhado.

## A. Relatos de hoje (com prints)
- [x] A1 Conferir a bala: a janela de ejeção e a bala não aparecem (mão tapa, arma baixa demais)
- [x] A2 Desert Eagle: vão grande entre as duas mãos
- [x] A3 Puxar o ferrolho/cão: dedos atravessam a arma
- [x] A4 3ª pessoa andando para a direita: mão direita estica
- [x] A5 3ª pessoa andando para a esquerda: mão solta da arma
- [x] A6 Ver o personagem de frente e continuar agindo (V: 1ª, 3ª, de frente)
- [x] A7 Duas pistolas em 3ª pessoa: atira uma e as duas se mexem
- [x] A8 Trava sem animação com as duas mãos (conferir uma pistola com duas mãos E uma em cada mão)
- [x] A9 Pegada por baixo: mão aberta; fechar os dedos em volta, como nas fotos de referência
- [x] A10 Acessórios difíceis de achar no painel
- [x] A11 22 fps na tela cheia do dono (piso 30): o catálogo da direita criava 251 camadas do navegador; agora 16. Atirando em 2560×1553 na placa integrada: 2 → 49 fps; pior cena 32 (3ª pessoa andando)
- [ ] A14 Engasgo isolado de 374 ms andando em 3ª pessoa (visto uma vez na medição do A11)
- [x] A12 Pergunta: o que é o X vermelho (respondida)
- [x] A13 Boca do cano tapada na Desert Eagle (e em outras 23 de 26 armas curtas): furo de verdade, no diâmetro do calibre; silenciador de pistola também

## H. Várias pistolas no corpo (pedido 23/12, fazer logo depois da A)
- [x] H1 (falta só o tornozelo, que entra com o joelho no chão da J) Duas ou três pistolas em dois ou três coldres (cintura D/E, coxa, peito, tornozelo), cada uma só onde cabe
- [x] H2 Carregadores de cada pistola na bolsa dela, contados em separado
- [x] H3 Botão saca uma numa mão (J) e outro saca a outra na outra mão (Shift+J); segurar J escolhe com três
- [x] H4 A que não está na mão aparece no coldre; sacada, o coldre fica vazio
- [x] H5 Teste e print nas três câmeras, destro e canhoto

## I. Desarme pelo NPC (pedido 23/12, depois da H)
- [ ] I1 NPC agarra e toma a arma: mão no cano/punho, torção, a arma passa para a mão dele (e ele pode usá-la)
- [ ] I2 NPC golpeia a mão/o braço e a arma cai: cai com física, fica no chão, dá para pegar de volta
- [ ] I3 Reação do corpo do jogador nos dois casos, nas três câmeras; chance conforme distância, uma ou duas mãos, arma presa no coldre
- [ ] I4 Defesa do jogador: segurar firme, puxar de volta, atirar no agarrão, sacar a segunda pistola
- [ ] I5 Também o contrário: jogador desarmando o NPC (perguntar/validar depois)
- [ ] I6 Testes e prints

## J. Agachado com arma (pedido 23/12, com 3 fotos de referência)
- [ ] J1 Parado: joelho do lado da arma no chão, ponta do pé apoiada atrás, outro pé plano à frente com joelho a ~90 graus, tronco ereto, olho na mira
- [ ] J2 Versão mais baixa: sentado sobre o calcanhar (foto 3)
- [ ] J3 Descer e levantar animados; andar agachado com arma é pose própria (ninguém anda de joelho)
- [ ] J4 Com uma pistola, duas pistolas e escudo; destro e canhoto; homem e mulher; três câmeras; mira alta/reta/baixa
- [ ] J5 Sem arma continua o agachado de hoje

## B. Escudo balístico + pistola
- [ ] B1 Visor na frente do olho, 1ª pessoa (ajustado; conferir o print final)
- [ ] B2 Coldre, troca de arma, limpar a sala com o escudo
- [ ] B3 Boneco-alvo atrás de um escudo para atirar
- [ ] B4 Teste de estilhaço; testes dos controles; custo de desenho e golden do escudo

## C. Uma pistola em cada mão
- [ ] C1 J guarda e saca as duas
- [ ] C2 Teste de recarga com dois revólveres
- [ ] C3 Trava, seletor, cão e recarga com uma mão só: animação

## D. Todas as pistolas
- [ ] D1 Revisão das 26, uma por uma, nas duas câmeras
- [ ] D2 Prints que faltam: P320, P226, Makarov, Desert Eagle; coldre de perto; bolsa da DE; recarga em 1ª pessoa
- [ ] D3 Coldre no tornozelo
- [ ] D4 Bala na câmara: recarga tática fica 15+1
- [ ] D5 Peso real mudando o manuseio
- [ ] D6 Polegar de apoio fora do cabo na pegada por baixo
- [ ] D7 Ícones de chute e empurrão
- [ ] D8 Sons: conferir todos

## E. Regras, contratos e testes
- [ ] E1 Contrato tipado da pistola e teste que reprova pistola incompleta
- [ ] E2 Regra em specs/regras/20 e linha no CLAUDE.md
- [ ] E3 Dados das pistolas conferidos com manuais
- [ ] E4 Menu conferido

## F. Fechamento
- [ ] F1 Desempenho: tiro, troca de arma, duas armas, acessórios, escudo, sangue
- [ ] F2 Todas as suítes comparadas com a base; lint; z-fighting; custo de desenho
- [ ] F3 README, changeset, limpeza (.omc/base, .omc/bt, .omc/pose)
- [ ] F4 room.ts tem que diminuir (cresceu 17 linhas com A6)
- [ ] F5 PR só quando tudo pronto

## G. Decisão do dono
- [ ] G1 Trocar a PT100 da patrulha da PM pela Beretta 92FS enquanto as Taurus estão desligadas?

## Feito e conferido em print
Carregamento até tudo pronto; sangue e reação no chão; arma vazia só recarrega no R; pistolas redesenhadas pelas fotos; revólveres com carregador rápido; mira no botão direito; câmera no ombro; furos por munição; fratura e órgãos; cores; Taurus desligadas; escudo: segurar, mirar, recarregar na alça, pancada.

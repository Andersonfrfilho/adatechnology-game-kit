---
'@adatechnology/game-contracts': minor
'@adatechnology/game-items': minor
'@adatechnology/game-fluids': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-household': minor
'@adatechnology/game-interactables-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-destruction-three': minor
---

Os objetos da casa fazem o que o spec deles diz. `TestableItem.controls` (contrato novo, `ItemControls`) dá a cada objeto os controles dele; o
`createObjectControls` do game-interactables monta esses controles a partir dos dados do objeto (aparelhos, torneiras, descarga, queimadores e os novos
`ObjectSpec.uses`: programa com tempo, pôr o que está na mão, esvaziar, encher pote, fazer 1 ou 2), num mundo próprio alimentado pela rede (tomada e água).
O `createControlsView` do game-interactables-three desenha o estado (tela da TV no canal, nível dos potes, o que ficou no vaso). A TV liga e troca de canal,
a máquina de lavar lava e seca com a porta fechada e recebe a roupa da mão pela porta aberta, as pias abrem a torneira, o vaso tem descarga e 1 ou 2, as
lixeiras recebem o lixo da mão e esvaziam, a casinha tem pote de ração e de água para encher, a churrasqueira acende e recebe a comida na grelha, a caixa de
correio fica fixa no chão (abrir não a derruba) e a porta do box abre um vão do tamanho do corpo (72 cm).

Na sala de teste, o menu U lista os controles do objeto (os indisponíveis em cinza, com o motivo), "Guardar na bolsa" só aparece quando o objeto cabe na
mochila agora (peso, volume e comprimento contra o que ela já leva, `Inventory.canTake` novo do game-items) e "Empurrar" só no que fica no chão para ser
empurrado (`pushable`). O E com mais de uma ação no objeto mirado abre a escolha por prioridade (abrir/usar antes de pegar, pegar antes de empurrar), a
primeira já marcada; com uma só, faz direto. Empurrar vira escolha: E de novo solta. O passo do jogador para fora de algo que entrou no corpo (uma porta que
abre sobre ele) não é mais recusado pela sobreposição de que ele está saindo (`stepOut`): a porta aberta sobre o jogador o faz recuar e abre inteira.
`FluidWorld.decant` (game-fluids) despeja de um recipiente num pote que não é do mundo de líquidos.
A porta de um objeto fixo aberta deixa de parar o jogador onde ficava fechada: a sala guardava a caixa do objeto até ele se mexer inteiro (as partes que se
mexem dentro dele não contavam); agora a parte que se mexe (porta, tampa, registro) mede de novo o objeto na sala e no mundo físico
(`DestructionRenderer.markPartsMoved`, novo). Com isso o jogador entra no box pela porta aberta. O que passa por cima da cabeça (o trilho de cima da porta do box) também não soma mais com o piso baixo
(a borda do box) numa parede da altura dos dois: o jogador sobe a borda e passa sob o trilho.

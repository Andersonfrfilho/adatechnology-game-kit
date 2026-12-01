---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-floorplan-three': minor
---

A carga perto da laje rasga a malha e a luz cai. `game-destruction`: a abertura que uma explosão faz numa peça armada rasga o aço tanto quanto a carga
estava perto (`PartState.torn`, de quase todo o furo encostada a nada fora do alcance de corte), as barras rasgadas saem cortadas com a ponta torta
(`tearBarsByDisc`), e o que está preso à peça por uma junta que não carrega (uma luminária sob a laje) solta quando o furo tirou o que o segurava: o aço
rasgado acima dele, ou o furo inteiro numa peça sem aço. `game-floorplan-three`: cada ponto de luz (o soquete da instalação e a luminária do cômodo) é uma
peça da casa, presa ao que está acima dela (`holdOn: 'ceiling'`: a laje ou o painel dela, a viga ou o telhado; a arandela na parede).

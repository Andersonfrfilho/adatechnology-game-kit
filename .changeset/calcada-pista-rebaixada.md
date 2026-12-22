---
'@adatechnology/game-kit-scene': minor
'@adatechnology/game-urban-three': minor
---

A rua da sala das casas (`?street=1`) lê a seção da rua do `game-urban`: a pista desce 12 cm por uma zona de terreno com `level`, a guia fica rente ao passeio de 2,00 m, a guia rebaixada e a rampa de acesso ficam só na faixa de serviço no vão de cada garagem (uma zona para a rampa e uma por coluna de vértices em cada aba), a sarjeta corre nos dois lados, inclusive no rebaixo, e o que está na pista (tampas e grades pela cota da rede, tinta das baias, carros estacionados, água da chuva) desce para o nível novo. `StreetFrame.roadLevel` e `StreetFrame.gutter` (`game-urban-three`) dizem a cota da pista e a largura da sarjeta; as linhas das baias começam depois da sarjeta e o canteiro encostado na guia não desenha pedra própria. O site recusa uma célula de terreno acima de 0,2 m (`STREET_MAX_CELL`, arena de 100 m).

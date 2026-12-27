---
"@adatechnology/game-contracts": minor
"@adatechnology/game-characters-three": patch
"@adatechnology/game-weapons": minor
"@adatechnology/game-weapons-three": patch
---

O golpe foi redesenhado: o tronco fica de frente para o alvo e a face que bate vai à frente. O giro do corpo somava por cima do giro do clipe, desfazia a subida e dobrava depois do impacto (o taco terminava com o peito 180 graus virado e as mãos atrás das costas). Agora ele só cresce na batida, quadril e peito não passam da própria amplitude, e cada ataque diz quanto dele usa (`BodyCommit.turnShare`, obrigatório). A batida e o acompanhamento são uma varredura só das juntas do braço pelo ponto mirado, e o tronco só se curva quando a mira está abaixo do ombro: o taco no nível não passa mais por cima da cabeça. Também `ReachTrial.head` (opcional).

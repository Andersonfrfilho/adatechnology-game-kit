---
'@adatechnology/game-weapons-three': patch
---

Miras desenhadas como as reais, para o olho mirando em 1ª pessoa ver o alvo através delas: toda luneta, ponto vermelho e ocular é um tubo aberto em volta do vidro (`tubeX` do kit, sem tampa maciça) e toda alça de dioptro tem o furo (`peep`, `ModelParts.aperture`). A linha das miras de uma arma com dioptro passa pelo meio do furo até o topo da massa (`sightLineOf`). Vale para `scope` (todas as lunetas e ópticas acessório), o PGO-7 do RPG-7, a mira do Carl Gustaf, o colimador do M32, a óptica da alça do G36 e o ponto vermelho sobre ela (a perna da frente da alça vira um arco), o SUSAT do L85A2, a mira do Tavor, a janela da óptica do PS90, a alça rebatível da AT4 e as abas do M72 (dioptro atrás, retículo transparente na frente). O vidro das ópticas (`M.lens`) passa de opacidade 0,9 para 0,35: continua tingido, mas o alvo aparece através dele.

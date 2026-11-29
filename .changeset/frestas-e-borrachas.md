---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-fleet': patch
'@adatechnology/game-vehicles-three': patch
---

Frestas como as montadoras desenham: as linhas das portas, da tampa traseira, do capô e da portinhola de combustível são fios finos (2 mm) sobre a lataria, um pouco mais escuros que a pintura (`userData.gap`, fora dos cascos de colisão); o capô ganha a fresta na carroceria e um vão menor (`gap` em `makeHood`). Os vidros laterais têm borracha fina (fixos) e canaleta (portas) pelo raio por vidro (`seal` em `sideWindows`). O canal da divisão do vidro da porta só cobre a altura dos vidros (`divisionSpan`); o acabamento sob o para-brisa termina com a faixa preta do vidro sem degrau sobre os para-lamas; `fuelDoor` no `FleetCarSpec` desenha a portinhola.

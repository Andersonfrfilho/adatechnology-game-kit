---
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-weapons-three': minor
---

Pistolas no boneco: cores de fábrica por arma, fratura exposta e órgãos no caminho da bala.

- `finishesOf(id)` e `buildWeaponModelById(..., { finish })` cobrem as cores de fábrica de 16 armas curtas (a primeira é a de sempre); ferrolho e armação são pintados separados.
- Cão em fresta própria no ferrolho e Five-seveN desenhada pela foto.
- Tiro forte num osso de braço ou perna quebra e, com energia bastante, expõe a fratura (`boneStrikeOf`, `createMannequinFractures`).
- A bala acha os órgãos no caminho (`organHarmOf`, `createMannequinOrgans`); `setLevel('xray')` mostra órgãos e ossos.
- `GunnerSettings.finish` virou `finishes`, a cor escolhida por arma.

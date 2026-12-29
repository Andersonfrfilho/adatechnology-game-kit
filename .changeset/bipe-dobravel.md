---
'@adatechnology/game-weapons': minor
'@adatechnology/game-weapons-three': minor
---

O bipé comum tem pernas que dobram (`AttachmentDef.legs`): começa fechado, abre com `toggle` só quando `WeaponStance.supported` vale, e só aberto corta o recuo. Quem contava com o bipé sempre aberto precisa chamar `toggle('bipod')`. As pernas abertas deixam de se cruzar, e a MG42 sai com o bipé dela.

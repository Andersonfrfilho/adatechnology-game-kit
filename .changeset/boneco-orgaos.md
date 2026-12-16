---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Nível de órgãos no boneco anatômico (spec 027, PR 3).

- Órgãos do BodyParts3D (CC BY 4.0): encéfalo, coração, os cinco lobos dos pulmões, traqueia e brônquios principais, esôfago, diafragma, fígado, estômago, baço, pâncreas, rins, duodeno, jejuno, íleo, cólons, reto, bexiga e próstata; a 3.0 alinhada à 4.0 pelos ossos axiais onde a 4.0 não tem superfície fechada.
- Cada órgão escalado à massa de referência da ICRP 89 (Tabela 2.8, sexo e idade; `organMassOf` em `game-characters`), na densidade do tecido, e preso à coluna, à pelve e à caixa torácica como os músculos: uma malha, uma chamada de desenho.
- Nível "Órgãos (e ossos)" com a chave "Músculos sobre os órgãos"; `setBreath` expõe a respiração (diafragma e pulmões) sem animar.
- O perfil da pele do tronco é medido sem os braços (`armFree` em `tools/anatomy-asset`): o registro do tórax deixa de contar os braços encostados como largura do tronco.

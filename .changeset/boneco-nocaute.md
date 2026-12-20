---
'@adatechnology/game-player': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

Nocaute e luta até o desmaio: saúde, fôlego e atordoamento numa luta (`createFightVitals` no `game-player`, dano por zona e força, bloqueio que absorve quase tudo, golpes e defesas gastando fôlego, guarda caindo e golpes lentos com cansaço, atordoamento acumulado por golpes seguidos na cabeça, nocaute por atordoamento ou saúde zerada, números escolhidos em `FIGHT_VITALS_DEFAULTS` com as referências). A queda do nocaute fica no SDK (`fallOf` com a causa `knockout`): mole, para trás ou para o lado do golpe, alguns segundos no chão e levantar devagar em 3,7 a 3,8 s; o levantar da rasteira (`get_up`) cai de 6,5 s para 4,0 s. Uma luta pura e com semente entre dois corpos (`createBout`), e no modo jogar do boneco Shift+L (ou o botão da bancada) põe dois bonecos para lutar sério até um cair desmaiado, com as barras de saúde, fôlego e atordoamento na tela. O jogador também tem os mesmos dados: nocauteia um NPC e pode ser nocauteado (tela escurece e a vista vai ao chão em primeira pessoa, `TestRoom.knockOutPlayer`; o corpo cai em terceira pessoa).

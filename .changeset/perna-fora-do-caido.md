---
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
---

As pernas de quem soca ou chuta alguém caído ficam menos dentro do corpo dele: o braço ou o joelho que o caído recolhe com o golpe para na perna de quem bateu (a cabeça, o pescoço e o tronco reagem sempre por inteiro), o pé de apoio do chute passa por cima dele e volta ao lugar durante a recuperação, o contorno da perna é conferido em pontos mais próximos uns dos outros, e com os dois pés erguidos a conta segue o corpo como ele é desenhado, apoiado no chão. Ainda entram: até 7 cm quem já começa o golpe com as pernas entre os membros do caído (pelos pés ou pela cabeça dele; no soco quase nunca passa de onde começou, no chute ainda piora nos primeiros quadros), até 3,3 cm nos outros golpes, quase sempre o pé que chuta no lugar onde acerta, e até 6 cm por um instante em alguns socos em que a perna passa por cima do corpo. Novos: `LegsClear.depthOf` mede um corpo já posado, `LegsClear.depth` mede uma perna só, e `layGroundKickReaction` aceita a parte da reação de cada membro (`GroundLimbShares`).

Também: as pernas seguem fora do caído enquanto ele se levanta depois do golpe (antes passavam por dentro do peito ao voltar a ficar de pé); dois chutes apertados juntos no caído valem os dois como chute no chão (o segundo passava as pernas pelo corpo); um chute depois do soco larga o alvo do soco; o pé que acompanha o da pose sobe no máximo a 7 m/s e um quadro longo conta como 1/30 s, para o pé não saltar.

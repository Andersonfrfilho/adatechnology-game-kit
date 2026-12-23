---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Todo golpe que toca um corpo aparece nele desde o quadro do contato: no rosto a cabeça vai com o golpe, no corpo o tronco dobra, na guarda alta, baixa ou encenada o braço cede e o tronco absorve, com os pés no chão. `blowReactionOf`, `createBlowReactionLayer` e `createPoseCarry` são a regra pura (direção, força, região, guarda e massa; números em `BLOW_REACTION_RULES`), para qualquer golpe e qualquer corpo. O olhar não desfaz mais o recuo da cabeça, e o golpe antes de a encenação ficar pronta também tem reação e dano.

Muda o ritmo da luta: quem se defende e recua dá o passo para trás 0,2 s depois da defesa, em vez de 0,5 s.

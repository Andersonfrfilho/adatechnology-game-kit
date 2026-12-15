---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Catálogo de animações do esqueleto puro e os 14 golpes do corpo antigo portados para ele.

- `skeleton.BODY_ANIMATIONS` / `bodyAnimationsOf(skeleton)`: cada animação com id, categoria (`ANIMATION_CATEGORIES`), nomes em en e pt-BR, duração, quadros no formato das sequências de demonstração, legendas e eventos.
- `src/skeleton/clips/attack-clips.json`: os 14 clipes de `attack-clips.json` convertidos uma vez (`tools/body-clips/port-attack-clips.mjs`) para as juntas do esqueleto, dentro dos limites; o JSON antigo fica intacto para o corpo antigo.
- Sala do boneco: seletor de categoria e de animação lidos do catálogo; palco e fileira tocam a escolhida, com a legenda traduzida.

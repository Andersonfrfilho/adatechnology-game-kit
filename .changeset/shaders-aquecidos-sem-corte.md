---
'@adatechnology/game-render-three': patch
'@adatechnology/game-destruction-three': patch
---

O aquecimento de shaders desenha os efeitos (choque da explosão, partículas sólidas) sem corte de frustum: antes, com a câmera olhando para outro lado no carregamento, o primeiro tiro de RPG-7 num poste ligava no quadro do golpe os programas do anel e da casca do choque. O aquecimento da destruição também ganha a lasca de pano rasgado (cores por vértice).

---
"@adatechnology/game-characters": minor
"@adatechnology/game-crowd": minor
"@adatechnology/game-characters-three": minor
"@adatechnology/game-vfx": patch
---

O corpo da multidão reage ao tiro onde foi acertado. Antes o acerto só tirava vida: `damageWith` conhecia a região, mas não o ponto, a direção nem a força, então nada chegava ao desenho nem ao equilíbrio. Agora `shootCrowd` passa o impacto (`CrowdHit.impact`) e: a cabeça, o tronco, o braço ou a perna leva um tranco no sentido do tiro, somado ao clipe em curso e amortecido em menos de um segundo (`skeleton.flinchPose`), com a rajada limitada ao alcance das juntas; a força sai da energia e do momento do projétil, e nenhum corpo ganha velocidade com a bala; tiro pesado ou vários em pouco tempo fazem cambalear, perder ritmo ou cair (`FALL_CAUSE.SHOT`), e o tiro na perna derruba mais fácil; quem morre cai a partir da pose em que estava, para o lado do tiro. Liga por padrão só para acerto com `impact`; `createCrowd({ hitReaction: false })` desliga e `CrowdType.hitReaction` ajusta por tipo. O efeito `impact_flesh` aceita a idade da infecção em `param`.

---
"@adatechnology/game-characters": minor
"@adatechnology/game-crowd": minor
"@adatechnology/game-characters-three": minor
"@adatechnology/game-vfx": patch
---

O corpo da multidão reage ao tiro onde foi acertado. Antes o acerto só tirava vida: `damageWith` conhecia a região, mas não o ponto, a direção nem a força, então nada chegava ao desenho nem ao equilíbrio. Agora `shootCrowd` passa o impacto (`CrowdHit.impact`) e: a cabeça, o tronco, o braço ou a perna leva um tranco no sentido do tiro, somado ao clipe em curso e amortecido em menos de um segundo (`skeleton.flinchPose`), com a rajada limitada ao alcance das juntas; a força sai da energia e do momento do projétil, e nenhum corpo ganha velocidade com a bala; tiro pesado ou vários em pouco tempo fazem cambalear, perder ritmo ou cair (`FALL_CAUSE.SHOT`), e o tiro na perna derruba mais fácil; quem morre cai a partir da pose em que estava, para o lado do tiro. Liga por padrão só para acerto com `impact`; `createCrowd({ hitReaction: false })` desliga e `CrowdType.hitReaction` ajusta por tipo. O tranco é um exagero de leitura, para se ver a 20 m de frente, e não a física da bala (um projétil quase não move 75 kg): a força entre calibres segue a energia e o momento, o tamanho é escolha de desenho. Os pés ficam onde o clipe os tem; é a bacia que desce, só sobre a perna que carrega o corpo; quem está caído não cede a perna, encolhe para fora do chão.

Muda o comportamento de quem já usa a multidão: para quem pode cambalear (`balance` ligado e `canFall`), um tiro com `impact` troca o atordoamento antigo (`hitStun`, parado) pelo cambalear, que começa parado pelo mesmo tempo e segue em `staggerSpeed` (que já não depende de `pressure`), e interrompe o golpe e a chamada; quem não pode cambalear (rastejante, tipo com `canFall: false`, multidão sem `balance`) continua com o atordoamento. Para voltar ao antigo: `createCrowd({ hitReaction: false })`.

O formato do snapshot da multidão (`writeHordeSnapshot`/`readHordeSnapshot`) mudou: campos `hit*` e `flinch`, de 288 para 441 bytes por agente. Quem escreve e quem lê precisam ser da mesma versão; um snapshot gravado antes não serve.

O efeito `impact_flesh` aceita a idade da infecção em `param`.

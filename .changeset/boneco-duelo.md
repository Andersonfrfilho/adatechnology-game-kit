---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Duelo entre dois bonecos nas interações: um ataca (jab, direto, gancho, uppercut, empurrão com as duas mãos) e o outro recebe, bloqueia ou esquiva (ou `auto`, pelo tempo de reação).

- `duelInteraction(ataque, defesa, habilidade)` e `DUEL_INTERACTIONS` no `game-characters`: o golpe é um contato novo (`strike`), solucionado contra o corpo do parceiro (os nós dos dedos no rosto, na mandíbula, no queixo ou no tronco; a palma no peito no empurrão). A defesa recebe (recuo pela energia do golpe e pela razão das massas, passo de desequilíbrio), bloqueia (luva ou antebraço no caminho, no tempo do contato) ou esquiva (de lado no direto, por baixo no gancho, para trás no uppercut e no empurrão), começando um tempo de reação citado depois da preparação do golpe.
- A distância vem do alcance de cada corpo; os pés ficam plantados (IK das pernas, o peso sobre as solas plantadas) ou dão os passos declarados.
- A verificação das interações ganhou `guard`, `miss` e `step`; o aceno agora sobe a mão acima da junta do ombro do esqueleto (o centro glenoumeral), não da altura medida do acrômio.
- Na sala de personagens: interações → "Luta", com seletores de ataque e defesa; habilidade e velocidade reaproveitam os controles do boneco.

# Referência de anatomia do corpo inteiro para o rig de personagem

Data: 2026-12-11. Pesquisa de mesa; nenhum repositório de código foi tocado. Complementa `referencia-movimentos.md` (braço) e verifica `auditoria-corpo-inteiro.md`.

## Como ler (marcas)

- **[S#]** = número que vi com meus olhos em documento aberto nesta pesquisa (lista de fontes no fim, com a URL aberta). Quando o documento aberto é só uma reprodução de outra obra (AAOS, Dempster, Winter), digo "reprod." e a obra original NÃO foi aberta.
- **[F?]** = número de literatura citado de memória ou visto só em resumo de busca/página que não abri; conferir antes de virar régua.
- **[est.]** = estimativa minha, sem fonte direta.
- Frações de estatura: H = estatura. "Joelho a 0°" = perna esticada. Ângulos em graus; velocidades converti de rad/s em °/s quando a fonte usa rad/s (conta minha, marcada "conv.").
- Limite honesto: várias tabelas de ADM só têm média agrupada (idade 2-69, sexos juntos). Onde a fonte não separa sexo ou idade, digo.

---

## 1. Proporções de segmento (fração da estatura H)

Populações: **D&C** = Drillis & Contini 1966, adultos (o resumo [S31] confirma que os dados-fonte são de adultos; a descrição "homens americanos de 20-40 anos" vi só em resumo de busca, **[F?]**; relatório original não aberto); valores lidos da Fig. 4.1 de Winter [S1]. **ANSUR II** = militares dos EUA, 4.082 homens e 1.986 mulheres (contagens = linhas dos CSV públicos [S4]); médias e frações calculadas por mim dos CSV (estatura média: M 1756 mm, F 1628 mm; massa M 85,5 kg, F 67,8 kg). **deLeva** = lengths da Tab. 1/4 de de Leva 1996 [S3] dividido pela estatura dos sujeitos de Zatsiorsky (M 1,741 m; F lida como 1,735 m, mas ver aviso abaixo); universitários brancos jovens (atletas).

| Segmento (ponto a ponto) | D&C (M adulto) | ANSUR II M | ANSUR II F | deLeva M | deLeva F |
|---|---|---|---|---|---|
| Altura da cabeça (vértice-queixo) | 0,130 [S1] | - | - | vértice-cervical 0,1395 | 0,1405 |
| Cabeça+pescoço até C7 (H menos altura de C7) | 1-0,864 | 0,136 (C7 a 0,8640 H) | 0,143 (C7 a 0,8570 H) | - | - |
| Pescoço (comprimento vertical isolado) | [est.] ~0,01-0,03 H (queixo 0,870 H [S1, rótulo inferido] contra C7 0,864 H [S4]) | - | - | - | - |
| Tronco quadril-ombro (altura do acrômio menos altura do trocânter) | 0,288 (0,818-0,530) | 0,307 | 0,301 | tronco total cervical-quadril 0,407 | 0,398 |
| Largura biacromial | - | 0,2367 | 0,2244 | - | - |
| Largura bideltóidea (ombro a ombro, com músculo) | 0,259 [S1] | 0,2906 | 0,2765 | - | - |
| Largura do quadril em pé | 0,191 [S1, rótulo inferido] | 0,1969 | 0,2173 | - | - |
| Braço (ombro-cotovelo) | 0,186 | 0,191 (acrômio-rádio) | 0,191 | 0,162 (centro-centro) | 0,159 |
| Antebraço (cotovelo-punho) | 0,146 | 0,1525 (rádio-estiloide) | 0,1482 | 0,1545 | 0,1523 |
| Mão | 0,108 | 0,1101 | 0,1112 | 0,109 (estiloide-dedo 3) | 0,099 (ver aviso) |
| Coxa | 0,245 (0,530-0,285) | 0,233 (proxy: trocânter menos epicôndilo lateral) | 0,233 | 0,2425 (centro-centro) | 0,212 (ver aviso) |
| Perna/canela | 0,246 (0,285-0,039) | 0,238 (proxy) | 0,248 (proxy) | 0,2493 | 0,2492 |
| Comprimento do pé | 0,152 | 0,1544 | 0,1512 | 0,148 | 0,132 (ver aviso) |
| Altura do pé (maléolo lateral) | 0,039 | 0,0415 | 0,0385 | - | - |
| Largura do pé | 0,055 | - | - | - | - |
| Altura do quadril (trocânter) | 0,530 | 0,5130 | 0,5191 | - | - |
| Altura do ombro (acrômio) | 0,818 | 0,8204 | 0,8198 | - | - |
| Altura dos olhos em pé | 0,936 [S1; rótulo inferido da posição no desenho] | não medido em pé (sentado 0,458 M; 0,459 F) | idem | - | - |
| Altura do joelho | 0,285 | meio da patela 0,2781 | 0,2757 | - | - |
| Altura do cotovelo / punho / ponta dos dedos (braço pendente) | 0,630 / 0,485 / 0,377 [S1; rótulos inferidos] | - | - | - | - |

Confiança: todas as colunas **[S1/S3/S4]** (números abertos). Rótulos marcados "inferido" vêm da posição no desenho; os de ombro (0,818) e quadril (0,53) batem com ANSUR II. A linha "pescoço" é [est.].

**Avisos que mudam o uso no rig:**
1. D&C mede em pontos de superfície (ombro = acrômio). Para um rig de **centros de junta**, o braço correto é o de de Leva (0,162 H), não 0,186 H. A diferença é 15%.
2. deLeva F: dividido pela estatura declarada, coxa (0,212) e pé (0,132) saem implausivelmente curtos frente ao ANSUR II F (0,233 proxy e 0,151); a estatura feminina que li no OCR do cabeçalho (173,5) é inconsistente com as próprias lengths. **Usar deLeva só para massa e centro de massa, não para razões de comprimento feminino.**
3. Um estudo de Wisner et al. (crianças, centenas por faixa etária) achou D&C subestimando braço (~5%), antebraço (~10%) e altura sentado (~9%) e superestimando largura de ombros (~16%) [S31, só resumo aberto, sem a tabela].
4. Bitrocantérica: ANSUR II público não tem; largura do quadril em pé (0,197/0,217) é a mais próxima [S4]. NASA: quadril em pé mínimo-máximo 29,8-40,6 cm [S6].

### 1b. Crianças (estatura mediana, adulto jovem de referência)

| Idade | Meninos (P50, cm) | Meninas (P50, cm) | Fonte |
|---|---|---|---|
| 4 anos (48,5 meses) | 102,5 | 101,0 | CDC 2000 stature-for-age, linha 48,5 meses [S30] |
| 8 anos (96,5) | 128,1 | 127,8 | idem |
| 12 anos (144,5) | 149,3 | 151,5 | idem |
| 20 anos (240) | 176,8 | 163,3 | idem |

Frações de segmento por idade: **não achei tabela aberta e extraível**. O relatório de Snyder et al. 1977 (UM-HSRI-77-17) está em varredura com OCR ilegível nas tabelas (abri: 646 páginas) [S34]; não uso número dele. Tendência qualitativa: segmentos de adulto escalados erram para criança (D&C: erros de 5-16% acima [S31]; tabelas adultas de inércia diferem 12% em média da tabela pediátrica de Jensen em massa de segmento [S32, resumo]). Cabeça relativa maior na criança: **[F?]** (de memória: ~1/4 de H aos 2 anos, ~1/6 aos 6, ~1/7,5 adulto).

---

## 2. Massa e centro de massa por segmento

Massa = fração da massa corporal. CM = fração do comprimento do segmento **a partir da extremidade proximal/cranial** (de Leva e Winter). Três fontes lado a lado, porque têm extremidades diferentes (não misturar).

| Segmento | Winter/Dempster massa [S1] | CM prox. Winter [S1] | Plagenhoef M / F massa % [S2] | CM prox. Plagenhoef M / F % [S2] | de Leva M / F massa % [S3] | de Leva M / F CM % [S3] |
|---|---|---|---|---|---|---|
| Mão | 0,006 | 0,506 | 0,65 / 0,50 | 46,8 / 46,8 | 0,61 / 0,56 | 79,00 / 74,74 (punho-MET3); 36,24 / 34,27 (punho-dedo3) |
| Antebraço | 0,016 | 0,430 | 1,87 / 1,57 | 43,0 / 43,4 | 1,62 / 1,38 | 45,74 / 45,59 |
| Braço | 0,028 | 0,436 | 3,25 / 2,90 | 43,6 / 45,8 | 2,71 / 2,55 | 57,72 / 57,54 |
| Pé | 0,0145 | 0,50 | 1,43 / 1,33 | 50,0 / 50,0 | 1,37 / 1,29 | 44,15 / 40,14 (calcanhar-ponta) |
| Perna (canela) | 0,0465 | 0,433 | 4,75 / 5,35 | 43,4 / 41,9 | 4,33 / 4,81 | 44,59 / 44,16 |
| Coxa | 0,100 | 0,433 | 10,5 / 11,75 | 43,3 / 42,8 | 14,16 / 14,78 | 40,95 / 36,12 |
| Cabeça (+pescoço em Winter/Plag.) | 0,081 (cabeça e pescoço) | 1,000 de C7-T1 a canal do ouvido, rótulo confuso | 8,26 / 8,20 | 55,0 / 55,0 (topo da cabeça a C7) | 6,94 / 6,68 (só cabeça) | 59,76 / 58,94 (vértice-midgonion); 50,02 / 48,41 (vértice-cervical) |
| Tronco total | 0,497 | 0,50 | 55,1 / 53,2 | 63,0 / 56,9 (rótulo: quadril a ombro) | 43,46 / 42,57 | 44,86 / 41,51 (supraesternal-quadril) |
| Tórax / tronco superior | 0,216 | 0,82 | 20,1 / 17,02 | 56,7 / 56,3 | 15,96 / 15,45 | 29,99 / 20,77 (supraesternal-xifóide) |
| Abdome / tronco médio | 0,139 | 0,44 | 13,06 / 12,24 | 46,0 / 46,0 | 16,33 / 14,65 | 45,02 / 45,12 |
| Pelve / tronco inferior | 0,142 | 0,105 | 13,66 / 15,96 | 5,0 / 5,0 | 11,17 / 12,47 | 61,15 / 49,20 |

População: Winter = Dempster 1955 (cadáveres de homens idosos, via Winter 2009 tab. 4.1, reprod.) [S1]. Plagenhoef 1983: massas em 35 homens e 100 mulheres vivos (água), CG em 7 homens e 9 mulheres [S2]. de Leva 1996: sujeitos de Zatsiorsky, universitários, ajustados a centros de junta (M 73,0 kg, 1,741 m; F 61,9 kg) [S3]. Confiança: todas [S]. Diferenças reais entre fontes: coxa 10-11,75% (Winter/Plag.) contra 14,2-14,8% (de Leva), porque de Leva inclui parte da pelve. Massa maior nas mulheres: coxa e canela; menor: tronco, braço (Plagenhoef, de Leva).

Aviso: a massa que o dono quer para o jogo (corpo todo = 100%) fecha em de Leva: M 6,94+43,46+2×(2,71+1,62+0,61)+2×(14,16+4,33+1,37) = 100,0 (conta minha com os valores acima).

NASA (tabelas de volume/massa 12 segmentos, 5º percentil F leve / 95º M pesado) existem em [S6, Apêndice B tab. 4-6] mas são extremos de percentil, não média; não uso.

---

## 3. Amplitude de movimento (graus, 0 = posição neutra anatômica)

Convenções: AAOS = valores da AAOS **como reproduzidos** em tabela suplementar de Hendriks et al. 2020 [S8] (a obra AAOS original não foi aberta; a própria tabela avisa que adução do ombro e abdução do CMC do polegar foram "adicionadas" e que os dedos vêm de Richard & Parry). CDC = Public Use Dataset, ADM **passiva**, n=674, 2-69 anos (média 33,4), sexos e idades **agrupados** nas estatísticas que abri [S7]. NASA = candidatos a astronauta 1979-80, 192 H (idade média 33) e 22 M (30), média de D e E, ativa; valores com * foram substituídos por Thompson 2001 [S6]. VA = 38 CFR 4.71a, valores "normais" para fins de avaliação [S9] (não é estudo; é régua regulatória).

| Articulação e movimento | AAOS (reprod.) | CDC média (DP) [S7] | NASA [S6] | Outro |
|---|---|---|---|---|
| **Cervical** flexão | 45 | | 65 | VA 45 |
| extensão | 45 | | 34 | VA 45 |
| flexão lateral | 45 | | D 35 / E 29 | VA 45 |
| rotação (cada lado) | 60 | | D 73 / E 72 | VA 80 |
| **Toracolumbar** (juntos) flexão / extensão / lat. / rot. cada lado | não abri | | | VA 90 / 30 / 30 / 30 [S9] |
| Torácica e lombar separadas | **[F?]** (de memória, Kapandji/AAOS: lombar flexão ~60, extensão ~25; torácica rotação ~35 por lado); não abri | | | |
| **Escápula**, na elevação do braço no plano da escápula, 3D com pinos/sensores (n=desconhecido, saudáveis) | | | | rotação para cima 50 (DP 4,8), inclinação posterior 30 (DP 13,0), rotação externa 24 (DP 12,8); razão glenoumeral:escapulotorácica **1,7:1** (McClure 2001 [S10]) |
| Escápula: elevação/depressão/protração/retração em graus | **[est.]** (clavícula eleva e retrai com a elevação do braço [S10, qualitativo]; sem número aberto) | | | |
| **Ombro** flexão | 180 | 170,2 (8,8) E; 170,5 (8,4) D | 152 | |
| extensão | 60 | | 33 | |
| abdução | 180 | | 135* | |
| adução (a partir do lado) | 40 (adicionada) | | 45* | |
| rotação interna / externa | **[F?]** 70 / 90 (AAOS memória, nota anterior) | | 91 / 46 (convenções diferentes) | |
| abd./adução horizontal | **[F?]** 45 / 135 (nota anterior) | | | |
| **Cotovelo** flexão | 150 | 148,0 (6,2) | 141 | |
| extensão / hiperextensão | 0 | ext. -0,6; hiperext. 3,9 (DP 4,7; máx. 22) | | |
| **Antebraço** pronação / supinação (0 = polegar para cima) | **[F?]** 80 / 80 | 80,0 (7,0) / 87,5 (8,9; máx. 131) | 78 / 83 | |
| **Punho** flexão / extensão | 80 / 70 | | 62 / 40 | |
| desvio radial / ulnar | **[F?]** 20 / 30 | | 16 / 19 | |
| **Polegar** MCP flexão | 50 | | | |
| polegar IP flexão | 80 | | | |
| polegar CMC abdução (palmar/radial) | 60 / 60 (adicionada) | | | |
| **Dedos** MCP / PIP / DIP flexão | 80 / 90 / 65 (Richard & Parry, mediana do indicador) | | | |
| **Quadril** flexão (joelho dobrado) | 120 | 132,1 (8,6) (joelho livre para dobrar) | 117 | |
| flexão com joelho reto | **[est.]** ~70-90 (limitada pelos isquiotibiais; sem fonte aberta) | | | |
| extensão | 20 | 18,6 (7,7) (decúbito lateral) | | |
| abdução / adução | 40 / 20 | | 35 / 30 | |
| rotação interna / externa | **[F?]** ~45 / ~45 (visto só em resumo de busca do Physiopedia/AAOS; não abri) | | | |
| **Joelho** flexão | 135 | 140,3 (8,0) | 118 | |
| extensão / hiperextensão | 0 | ext. -0,3; hiperext. 1,8 (DP 2,9; máx. 19) | | |
| rotação com joelho a 90° | **[F?]** (memória: interna ~10, externa ~30-40) | | | |
| **Tornozelo** dorsiflexão | 20 | 14,8 (7,1) | 7 | |
| plantiflexão | 50 | 56,7 (9,6) | 36 | |
| **Subtalar** inversão / eversão | **[F?]** ~5 / ~5 (resumo de cartão de estudo, não confiável) | | | |
| **Dedos do pé** MTP extensão / flexão | 70 / 45 | | | |

Idade e sexo: o CDC reporta que a ADM média cai com a idade em todas as articulações e que as médias diferem das normas comuns (resumo do estudo de Soucie et al. 2011, Haemophilia 17:500; vi só o resumo em resultado de busca, **[F?]** para a frase "mulheres mais móveis em quase todas as medidas"). Os valores acima são médias agrupadas (2-69 anos, ambos os sexos), não de adulto jovem; adulto jovem e mulher tendem a ficar acima da média agrupada **[F?]**. Os arquivos do CDC trazem Excel/SAS por sexo e idade (baixar `Normal Dataset.xls` para separar) [S7]; não baixei.

Observações de rig: (a) média CDC é **passiva**; NASA é ativa e menor (ex.: dorsiflexão 7 contra 14,8); em golpe rápido o limite ativo vale mais que o passivo. (b) AAOS é a régua mais restritiva só em alguns casos (cotovelo 150 contra 148 do CDC são equivalentes; ombro 180 contra 170 médios).

---

## 4. Velocidades angulares de pico (°/s), movimentos voluntários rápidos

**Marcação de população**: "atleta" = só há dado de atleta; nenhum estudo aberto traz pessoa comum nesses movimentos.

| Movimento / articulação | Valor de pico | Tarefa, estudo, população | Marca |
|---|---|---|---|
| Soco direto (cross), ombro (rotação horizontal) | 742 (sanda) / 662 (boxe) (conv. de 12,95 / 11,55 rad/s) | Xu et al. 2024, n=20 por grupo, atletas; ângulos projetados no plano horizontal [S11] | [S11] atleta |
| cross, quadril (cintura) | 600 / 596 (conv. de 10,47 / 10,40) | idem | [S11] atleta |
| cross, tronco | 621 / 667 (conv. 10,83 / 11,64) | idem | [S11] atleta |
| cross, cotovelo (extensão) | 663 / 598 (conv. 11,57 / 10,44) | idem | [S11] atleta |
| Uppercut, ombro / quadril / tronco / cotovelo | 738 / 590 / 509 / 365 (sanda); 665 / 699 / 445 / 329 (boxe) (conv.) | idem | [S11] atleta |
| Soco, ombro e cotovelo, boxeadores amadores (jab/uppercut) | até ~1070 ombro (uppercut traseiro), ~651 cotovelo | só visto em resumo de busca (n=15 amadores) | [F?] |
| Roundhouse, pelve (giro axial) | 493 (Muay Thai) / 452 (karatê) / 448 (taekwondo) | Gavagan & Sayers 2017, n=8 por grupo, praticantes peritos [S14] | [S14] atleta |
| Roundhouse, flexão do quadril | 281 / 250 / 341 (MT / K / TKD) | idem | [S14] atleta |
| Roundhouse, extensão do joelho | 706 (DP 200) / 947 (94) / 943 (106) | idem | [S14] atleta |
| Arremesso (beisebol), pelve | 675 (IC95% 620-731) | Leenen et al. 2022, arremessadores adolescentes de elite, bola rápida [S15] | [S15] atleta |
| Arremesso, rotação interna do ombro | ~7500 (DP 900); extensão do cotovelo ~2300 | Fleisig e col., resumo de ASMI visto só em busca; nota anterior cita 6000-7000 | [F?] atleta |
| Giro do tronco superior (beisebol, rebatida) | 857 adulto / 717 jovem; extensão do cotovelo da frente 752 / 598 | Escamilla et al. 2009, da nota anterior (não reabri) | [F? da nota anterior] atleta |
| Sprint, quadril, média na fase de apoio | ~640-670 | Nagahara et al. 2017 (Biol Open), citado dentro do artigo; velocista [S16] | [S16] atleta, **não é pico de balanço** |
| Sprint, pico de balanço do quadril e joelho | não obtive | Clark et al. 2020 mostra só correlação linear coxa-velocidade (3,1-10 m/s) [S16] | [est.] (lacuna) |
| Olho, sacada (pico, platô) | ~600 acima de 20-30° de amplitude | revisão Laborde et al. 2025 [S20] | [S20] |
| Cabeça, impulso rápido (VOR) | 150-300 | idem | [S20] |

Teto de velocidade sugerido para o rig, com a ressalva de que são picos de atleta: tronco/quadril em giro ≈ 450-700°/s; cotovelo em extensão de soco ≈ 330-660°/s (ou 750+ no beisebol); joelho em chute ≈ 700-950°/s; ombro em soco ≈ 660-740°/s no plano horizontal; arremesso por cima muito acima (milhares). **[est.]** como ponto de partida para cadeias de golpe lento, porque nenhum dos estudos abertos mediu pessoa não treinada.

---

## 5. Velocidades lineares de mão e pé

| Gesto | Valor (m/s) | Estudo e população | Marca |
|---|---|---|---|
| Cross (punho) | 8,48 (DP 0,61) sanda; 7,30 (0,49) boxe | Xu 2024, n=20 por grupo [S11] | [S11] atleta |
| Uppercut (punho) | 11,00 (1,05) sanda; 9,88 (1,11) boxe | idem [S11] | [S11] atleta |
| Soco máximo único (jab/cross/gancho) | 9,26 (DP 2,09); em combinação 7,5-8,0 | Piorkowski, Lees, Barton 2011, boxeadores [S12] | [S12] atleta |
| Soco, literatura histórica | 8,9 (um profissional), 8,16 (amadores) | citado dentro de [S12] (Atha 1985; Walilko) | [S12] indireto |
| Gancho de esquerda, boxeador amador | ~11,95 | só visto em resumo de busca | [F?] |
| Pé, roundhouse | faixa 6,9-18,3 (máx. 18,3) | revisão com 88 estudos, mocap em 96%, 49% só homens, 68% de 18-30 anos [S13] | [S13] atleta |
| Pé, chute frontal | 5,2-16,7 | idem [S13] | [S13] atleta |
| Pé, lateral / trás / machado | 5,6-12,7 / 6,0-12,2 / 6,5-10,9 | idem [S13] | [S13] atleta |
| Pé de roundhouse com alvo físico vs sem alvo | ~10,6 vs ~14,6 | resultado de busca, não abri | [F?] |
| Cabeça do taco, 7-ferro | amador de handicap baixo ~39,2-39,7 m/s (87,8-88,7 mph); handicap alto ~36,7-37,3 (82,1-83,4 mph) | estudo com 7-ferro, homens amadores destros de 20-30 anos [S17]; m/s é conv. minha | [S17] amador |
| Cabeça do taco de beisebol | ~30 (universitários, tee) e ~36,5 (rebatedores hábeis) | só em resumo de busca | [F?] |
| Mão (punho) no taco/martelo | não obtive número | | [est.] (lacuna) |

Nota de cuidado: a ligação entre ângulo e linear fica pelo braço de alavanca. Conferir sempre que 7,3-11 m/s de punho é compatível com ~660-740°/s de ombro mais cotovelo (braço ~0,6-0,7 m): ω·r = 12,95 rad/s × 0,6 m ≈ 7,8 m/s, da mesma ordem de 8,48 m/s [conta minha].

---

## 6. Olhos e respiração

### 6a. Piscada
| Medida | Valor | Fonte | Marca |
|---|---|---|---|
| Taxa em repouso | 17/min (n=150, 5-87 anos) | Bentivoglio et al. 1997 [S18] | [S18] |
| Taxa em conversa | 26/min | idem | [S18] |
| Taxa lendo (foco) | 4,5/min | idem | [S18] |
| Taxa lendo (tela/papel) | 10,7 (DP 9,7)/min | Chidi-Egboka 2023, n=24, 18-40 anos, medida com rastreador no campo [S19] | [S19] |
| Taxa conversando / andando | 32,4 (12,4) / 31,3 (15,5)/min | idem | [S19] |
| Faixa relatada na literatura (repouso/olhar fixo) | 5-26/min; leitura 4-14; conversa 11-36 | citado dentro de [S19] | [S19 indireto] |
| Duração da piscada | ~100-150 ms espontânea; faixa larga 100-400 ms | só vi em resumo de busca (Wikipedia/BioNumbers); não abri estudo primário | [F?] |

Piscar é mais frequente em conversa e andar do que em repouso; concentrado/lendo cai ~55% (-55,08% [S18]).

### 6b. Movimento dos olhos e da cabeça (todos via revisão Laborde et al. 2025 [S20], que cita Freedman 2008 e outros; fonte primária não aberta)
| Medida | Valor | Marca |
|---|---|---|
| Faixa oculomotora (olho na órbita) | ~53° | [S20] indireto |
| Amplitude máxima de sacada | 40-45° | [S20] |
| Velocidade de pico de sacada | cresce com a amplitude e satura ~600°/s acima de 20-30° | [S20] |
| Período refratário entre sacadas | 120-200 ms | [S20] |
| Perseguição suave ótima | 15-30°/s (até 100°/s com movimento previsível) | [S20] |
| Coordenação olho-cabeça em desvio grande | o olho sai primeiro: acaba ~30° deslocado na órbita com cabeça ainda a <2°; a cabeça segue por ~250 ms e ~15° a mais, e o VOR devolve o olho ao centro | [S20] indireto |
| Quanto de desvio antes de a cabeça girar | **[est.]** olho sozinho até ~20-30° de excentricidade (limite de conforto bem abaixo dos ~53° da faixa mecânica); sem número aberto de limiar | [est.] |

### 6c. Respiração
| Medida | Valor | Fonte | Marca |
|---|---|---|---|
| Frequência em repouso, adulto | 12-20/min | American Lung Association, equipe editorial [S22] (fonte leiga, não revisão por pares) | [S22] fraca |
| Criança, 1º ano | 30-60/min; chega à faixa adulta aos 14-18 | idem [S22] | [S22] fraca |
| Pico de frequência em esforço máximo | 35-70/min, muito variável entre pessoas | Harbour et al. 2022, citando Blackie 1991, Naranjo 2005 [S21] | [S21] indireto |
| Esforço moderado | **[est.]** ~20-30/min (interpolação entre repouso e pico; sem número aberto) | [est.] |
| Recuperação ao repouso | **[est.]** frequência volta a perto do repouso em ~2-5 min após esforço moderado e ~5-10 min após esforço máximo; sem fonte | [est.] |
| Excursão do diafragma, respiração calma | 10-25 mm, ambos os lados | Boussuges et al. 2020, revisão de ultrassom, adultos [S23] | [S23] |
| Excursão do diafragma, inspiração profunda (hemidiafragma direito) | ~6-7 cm (6,0 DP 0,7; 6,8 DP 0,8 em dois estudos) | idem [S23] | [S23] |
| Excursão da parede torácica/abdome/ombro (mm ou cm) | não obtive medida aberta de deslocamento externo da caixa (as buscas só deram volumes e ultrassom) | | [est.] ordem de grandeza: AP do tórax alto 5-10 mm em respiração calma, 20-30 mm em profunda; abdome inferior 10-20 mm calma, 30-50 mm profunda; ombros ~2-5 mm calma, 10-20 mm profunda |

---

## 7. Órgãos: posição por referências ósseas

Fontes: Gray's Anatomy (texto reproduzido em hithera.com; edição não declarada na página; unidades em cm) [S25]; Loyola, tabela de níveis vertebrais [S24]; Holden & Shuter, *Landmarks Medical and Surgical* (texto antigo de domínio público, vértebras em "espinhas"; "dorsal" = torácica) [S26]. Onde um número aparece só numa fonte, está marcado. "Prof. da frente" (profundidade a partir da pele anterior) **não achei em nenhuma fonte aberta**: todas as profundidades abaixo são [est.].

| Órgão | Posição óssea | Fonte | Cobertura óssea |
|---|---|---|---|
| Coração | ápice no 5º espaço intercostal esquerdo a 9 cm da linha média (Gray's); a 8 cm (tabela da UAMS [S27]); entre 5ª e 6ª costelas, 2 polegadas abaixo e 1 polegada medial ao mamilo (Holden); contorno quadrangular: borda direita da 3ª cartilagem costal direita (1 cm do esterno) até 4 cm da linha média no 4º espaço, borda esquerda da 2ª cartilagem esquerda (2,5 cm do esterno), margem inferior do ápice à 7ª junção esternocostal direita; níveis vertebrais T4 (borda superior) a T8 (inferior) | [S25], [S26], [S27] | esterno (corpo T5-9 [S24]) e cartilagens 2-7; costelas 3-6 |
| Pulmões | ápice 2,5 cm acima da clavícula (varia de quase zero a 4-5 cm, Gray's); 1,5 polegada (Holden); borda anterior perto da linha média até a 4ª cartilagem; borda inferior em expiração cruza a linha hemiclavicular na 6ª costela, a axilar média na 8ª e chega à espinha de T10; borda posterior de C7 a T10; fissura oblíqua de T2 à 6ª costela (hemiclavicular); fissura horizontal à 4ª cartilagem | [S25], [S26] | costelas 1-8 (todas as costelas até a 8ª com pulmão por baixo na expiração) |
| Pleura | pleura direita cruza a 7ª articulação esternocostal, a 8ª junção costocondral (linha mamária), a 10ª costela (axilar média), termina em T12; esquerda desce junto à direita até a 4ª cartilagem e segue ligeiramente mais baixo | [S25]; Holden: parte mais baixa da pleura em T12 | costelas até a 10ª/12ª |
| Fígado | limite superior no meio ao nível da junção xifoesternal (~T10); à direita sobe à 5ª cartilagem (linha mamária) e desce à 7ª costela; lobo esquerdo até a 6ª cartilagem, a 5 cm da linha média; limite inferior 1 cm abaixo da margem costal direita até a 9ª cartilagem, depois sobe oblíquo à 8ª cartilagem esquerda; borda inferior fina pode passar ~1 cm abaixo das cartilagens | [S25], [S26] | costelas 5-10 direitas; esterno inferior |
| Estômago | cárdia atrás da 7ª cartilagem esquerda a 2,5 cm do esterno, nível T10; piloro ~1 cm à direita da linha média, nível L1 (Gray's) ou perto da cartilagem da 8ª costela direita (Holden); fundo alcança o 5º espaço intercostal/6ª cartilagem na linha lateral esquerda; tamanho varia muito | [S25], [S26] | cartilagens 6-8 esquerdas; costelas 8-10 |
| Baço | sob as costelas 9-11 esquerdas, eixo longo ao longo da 10ª costela; ponto mais alto a 4 cm da linha média posterior ao nível da espinha de T9; ponto mais baixo na linha axilar média ao nível de L1 (Gray's); Holden: borda superior em T9, inferior em T11 | [S25], [S26] | costelas 9-11 (esquerdas), por trás |
| Rins | espinhas T11/T12 até L3 (paralelogramo de Morris); hilo em L1 a 5 cm da linha média (plano transpilórico); polo superior a 5 cm e inferior a 7 cm da linha média pela frente; o direito ~1 cm (Gray's) a ~2 cm (¾ polegada, Holden) mais baixo; descem ~1,3 cm na inspiração profunda | [S25], [S26]; Loyola: hilo em L1, esquerdo acima, direito abaixo [S24] | 11ª e 12ª costelas atrás, margem costal |
| Intestinos | cólon transverso com borda inferior pouco acima do umbigo (nível L3 pelo Holden); flexura direita onde cruzam a linha subcostal e a lateral direita; flexura esquerda no cruzamento da lateral esquerda com o plano transpilórico; ceco nas regiões ilíaca/hipogástrica direitas; descendente até a crista ilíaca; duodeno do piloro até a flexura duodenojejunal a 2,5 cm à esquerda no plano transpilórico | [S25], [S26] | pouco coberto por osso; costelas inferiores e crista ilíaca |
| Bexiga | vazia fica na pelve atrás da sínfise púbica; cheia sobe acima do púbis, às vezes até o umbigo | [S26] (descrição qualitativa) | pelve (púbis) |
| Aorta | arco atinge o ponto mais alto ~1 polegada abaixo da borda superior do esterno e termina em T4; passa o diafragma em T12; origem na linha média ~4 cm acima do plano transpilórico (celíaco 4 cm acima, mesentérica superior 2 cm acima, renais 2 cm abaixo); divide em L4, a 2 cm à esquerda da linha média | [S25], [S26] | coluna T4-L4; esterno (arco) |
| Veia cava inferior | passa o diafragma em T8 (Loyola); formada pela confluência das ilíacas comuns em ~L5 (Loyola, leiaute ambíguo) | [S24] | coluna lombar |
| Artérias | braquial: linha do centro da axila ao meio da prega do cotovelo, por dentro do bíceps, comprimível contra o úmero (Holden); carótida comum bifurca em C3-C4 (Loyola, leiaute ambíguo) ; femoral: **[F?]** ponto médio entre espinha ilíaca anterossuperior e sínfise (de memória) | [S26], [S24] | úmero (braquial), vértebras cervicais, ramo púbico (femoral) |
| Medula espinhal | termina em L2 (Holden, texto antigo) ; **[F?]** moderno: L1-L2 | [S26] | canal vertebral |
| Cérebro e olhos | cérebro dentro do crânio; olho na órbita; dados NASA de envelope da cabeça: comprimento 17,3-21,6 cm, largura 13,3-16,5 cm, largura interpupilar 5,3-7,4 cm (faixas mín-máx, M e F juntos) [S6]; ANSUR II comprimento da cabeça M 199,5 mm, F 189,8 mm [S4]. Tamanho do cérebro e profundidade do olho: **[F?]** | [S6], [S4] | crânio (frontal, zigomático, maxilar) |
| Referências gerais | ângulo esternal = T4/T5 (UAMS [S27]); processo xifoide/junção xifoesternal = T9 (Loyola); margem costal T9-L3; plano transpilórico a meio caminho entre a incisura jugular e a sínfise púbica = L1 (Loyola, UAMS); crista ilíaca = L4/L5; umbigo L3 (Holden) | [S24], [S27], [S26] | |

Profundidade a partir da pele da frente: coração logo atrás do esterno e das cartilagens (~3-5 cm) [est.]; fígado e estômago ~2-4 cm atrás da parede abdominal [est.]; rins ~5-8 cm de profundidade pelas costas [est.]. Frações da altura do tronco: não aparecem nas fontes; derivar de H: hilo renal e piloro em L1 ≈ ponto médio entre incisura jugular e sínfise [S24]; ombro 0,818 H e quadril 0,53 H [S1] dão tronco ≈ 0,29-0,31 H.

---

## 8. Reação e equilíbrio

| Medida | Valor | Fonte e população | Marca |
|---|---|---|---|
| Apoio em uma perna, olhos abertos, melhor de 3 | 18-39 anos: 45,1 (F, n=44) / 44,4 (M, n=54) s; 40-49: 42,1 / 41,6; 50-59: 40,9 / 41,5; 60-69: 30,4 / 33,8; 70-79: 16,7 / 25,9 s; **teto do teste 45 s** | Springer et al. 2007, voluntários saudáveis militares, n=549 [S28] | [S28] |
| idem, média de 3 tentativas, 18-39 | 43,5 (F) / 43,2 (M) s | idem | [S28] |
| idem, olhos fechados, melhor de 3, 18-39 | 13,1 (F) / 16,9 (M) s | idem | [S28] |
| Limite teórico de estabilidade (modelo do corpo como pêndulo, equipamento Balance Master) | para frente 6,25°, para trás 4,45°, 8° para cada lado; CM em 0,5527 × altura, 2,3° à frente do plano frontal; ex.: pessoa de 160 cm → 9,7 cm para frente e 12,4 cm para os lados | Jbabdi et al. 2008, descrevendo o protocolo (n=24 idosos de 62-85 anos no estudo; os ângulos são do modelo do fabricante, não medidos) [S29] | [S29] teórico |
| Base de apoio em pé quieto | **[est.]** pés à largura do quadril: ~0,19-0,22 H de largura (ANSUR hip breadth [S4]) por ~0,15 H de comprimento do pé; área do polígono ~ largura entre calcanhares x comprimento do pé | [est.] |
| Excursão do CM antes de precisar dar passo | **[F?]** (de memória: o CM extrapolado com velocidade, XcoM de Hof, deve ficar dentro da base; não abri o artigo); os 6,25° / 4,45° / 8° acima são o limite estático, e o passo é disparado antes disso se o CM tem velocidade | [F?] |
| Tempo de reação | **[est.]** 150-250 ms simples (visual); não abri fonte | [est.] |

---

## (a) Números da auditoria que as fontes CONTRADIZEM ou corrigem

Só entrou o que tem número em `auditoria-corpo-inteiro.md`. O que apenas confirmo não está aqui (cabeça 0,13; ombro 0,818; quadril 0,53; braço 0,186; antebraço 0,146; coxa 0,245; perna 0,246; tronco 0,288: todos conferem com a Fig. 4.1 de Winter [S1], e ANSUR II dá o mesmo ombro, 0,820).

1. **Braço "0,186 H, puro 0,172 está 7% curto"**: 0,186 é comprimento de superfície (acrômio-cotovelo). Para centros de junta, de Leva dá **0,162 H (M) / 0,159 (F)** [S3]; ANSUR II acrômio-rádio 0,191 [S4]. Contra a régua de junta, o puro (0,172) está **6% longo**, não curto. Antebraço: Winter 0,146; ANSUR 0,1525/0,1482; de Leva 0,1545/0,1523: o 0,167 do puro está **+8%** acima do de Leva, não +14%.
2. **Perna "0,246 H, puro 0,211 está 14% curto"**: confirmado e agravado: de Leva 0,2493 (M), 0,2492 (F) [S3]; o puro fica **15-16% curto**. Coxa 0,245 (Winter) contra 0,233 (ANSUR proxy) e 0,2425 (de Leva M): o puro 0,233 está certo se a régua for ANSUR, **-4%** se for Winter/de Leva.
3. **Quadril "0,53 H"**: ANSUR II dá altura do trocânter **0,513 (M) / 0,519 (F)**; o 0,53 do Winter é altura do centro da junta. Os dois valem; usar 0,513-0,53 como faixa. O puro 0,50 fica 2-6% abaixo; o desenhado 0,454 fica ~11-14% abaixo (confirmado).
4. **"Largura de ombros 0,47 m, puro 0,61 m (+31%)"**: o 0,47 m (= 0,259 H × 1,8 m) é D&C [S1] e é uma largura **bideltóidea intermediária**. Por ANSUR II, para 1,80 m: biacromial **0,43 m** (M) e bideltóidea **0,52 m** (M; 0,50 m F por 1,80 m) [S4]. O puro a 0,61 m está **+17% sobre a bideltóidea e +43% sobre a biacromial**: a conclusão "largo demais" **confirma**, mas a régua certa depende de qual ponto o rig representa (junta do ombro = biacromial ~0,43 m).
5. **Cabeça "0,13 H, desenhada 0,183 H (+41%)"**: 0,13 confirma (vértice-queixo, D&C); de Leva vértice-cervical 0,14 [S3]; +41% confirmado (+31% sobre 0,1395).
6. **RAGDOLL_LIMITS "ombro 80°, quadril 69°, torção da coluna 17° são curtos"**: confirmado. Ombro: flexão passiva média 170° [S7], ativa NASA 152° [S6]; quadril: flexão 132° passiva [S7], 117° ativa [S6], 120 AAOS [S8]; torção toracolumbar normal 30° por lado [S9] (17° é ~57% disso). Atenção: 80° e 69° podem ser uma convenção diferente (cadáver "relaxado"), a auditoria não diz.
7. **Nota do braço (`referencia-movimentos.md`)**: "o modelo usa pronossupinação ±92° = 184°, acima do total normal": CDC mostra pronação 80,0 (DP 7,0) e supinação 87,5 (DP 8,9, máx. 131) [S7]; ±92 está **0,5 DP acima da média de supinação e 1,7 DP acima da de pronação**, dentro do alcance passivo observado, só não é o que o braço faz sozinho em golpe. Razão glenoumeral:escapulotorácica "2:1": McClure 2001 mediu **1,7:1** com sensores 3D em vivo [S10]; o 2:1 é Inman 1944, não reaberto.
8. **"Criança = adulto em escala"**: a auditoria apresenta isso como defeito. Fontes confirmam que escalar segmentos de adulto erra para criança (erros de 5-16% em D&C; 12% em massa de segmento) [S31, S32], mas **não tenho tabela de proporção por idade** para corrigir.

Nada na auditoria é contradito além disso: não há outros números anatômicos no arquivo.

## (b) O que não consegui fonte e deixei [F?]/[est.]

- Frações de segmento para crianças de 4, 8 e 12 anos (só estaturas CDC e erros relativos de D&C). Snyder 1977 abri mas está ilegível.
- Pescoço: comprimento isolado; altura dos olhos em pé além do rótulo inferido em D&C; largura bitrocantérica.
- ADM: coluna torácica e lombar separadas; escápula em graus de elevação/depressão/protração/retração; rotação interna e externa do ombro e do quadril; abdução/adução horizontal do ombro; rotação do joelho; subtalar; flexão do quadril com joelho reto; separação por sexo e por idade (só médias agrupadas); valores da AAOS e de Kapandji originais (só reproduções); Norkin & White não aberto.
- Velocidades: picos de balanço de quadril e joelho em sprint; arremesso (Fleisig) aberto só em resumo; qualquer estudo com pessoa não atleta; golpe de martelo/taco de beisebol em m/s; bat speed com número aberto.
- Olhos: duração da piscada (estudo primário); limiar de olho-cabeça em graus; Freedman 2008 não aberto (via revisão).
- Respiração: frequência em esforço moderado e tempo de recuperação; excursão da parede torácica/abdome/ombros em mm; fonte clínica revisada para o repouso (usei página leiga).
- Órgãos: profundidade a partir da frente; frações da altura do tronco; tamanho do cérebro e profundidade do olho; femoral; medula (valor moderno); veia cava com leiaute de tabela ambíguo.
- Equilíbrio: limite de excursão do CM antes do passo com velocidade (Hof/Pai); tempo de reação; base de apoio medida em estudo.

## Fontes abertas (todas as URLs que abri; consultas de busca só com termos genéricos de anatomia/biomecânica)

- S1 Winter, *Biomechanics and Motor Control of Human Movement* 4ª ed. 2009, cap. 4 (Fig. 4.1 D&C; Tab. 4.1 Dempster), reprodução: https://courses.grainger.illinois.edu/me481/sp2021/Anthro-Winter.pdf
- S2 Plagenhoef, Evans, Abdelnour 1983, *Anatomical Data for Analyzing Human Motion*, Res Q Exerc Sport 54(2):169-178: https://courses.grainger.illinois.edu/me481/sp2021/Anthro1.pdf
- S3 de Leva 1996, *Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters*, J Biomech 29(9):1223-1230: https://ebm.ufabc.edu.br/wp-content/uploads/2013/12/Leva-1996.pdf (certificado do servidor inválido; baixei ignorando o aviso)
- S4 ANSUR II, bases públicas: https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv e .../ANSUR_II_FEMALE_Public.csv (médias calculadas por mim)
- S5 NASA RP-1304, *Anthropometric Survey of Astronaut Applicants 1985-1991* (1993): https://ntrs.nasa.gov/api/citations/19930020135/downloads/19930020135.pdf (varredura com OCR ruidoso; usada só como conferência de população; H M 178,47 cm n=399, F 165,17 n=74)
- S6 NASA/SP-2010-3407 Rev1, *Human Integration Design Handbook*, Apêndice B (Tab. 1a-f, Tab. 2 ADM, tab. 4-6): https://www.nasa.gov/sites/default/files/atoms/files/human_integration_design_handbook_revision_1.pdf
- S7 CDC, *Public Use Dataset for Normal Joint Range of Motion* (Descrição e tabelas; Métodos): https://stacks.cdc.gov/view/cdc/153156/cdc_153156_DS1.pdf e https://stacks.cdc.gov/view/cdc/153157/cdc_153157_DS1.pdf
- S8 Hendriks et al. 2020, tabela suplementar "Normal ROM values according to AAOS", Plast Reconstr Surg Glob Open: https://cdn-links.lww.com/permalink/prsgo/b/prsgo_8_6_2020_04_17_hendriks_gox-d-20-00155r2_sdc1.pdf
- S9 38 CFR 4.71a, nota (2) da fórmula geral para coluna: https://www.law.cornell.edu/cfr/text/38/4.71a
- S10 McClure et al. 2001, J Shoulder Elbow Surg 10(3):269-277: https://pages.uoregon.edu/biomech/obl/articles/2001_mcclure_jses2001.pdf
- S11 Xu et al. 2024, *A comparative analysis of punching in boxing and sanda*, Front Sports Act Living: https://frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2024.1441470/pdf
- S12 Piorkowski, Lees, Barton 2011, *Single maximal versus combination punch kinematics*: https://clok.uclan.ac.uk/3757/1/piorkowski-et-al-2011-punch-kinematics.pdf
- S13 Corcoran et al. 2024, *Impact Force and Velocities for Kicking Strikes in Combat Sports: A Literature Review*, Sports 12(3):74: https://pmc.ncbi.nlm.nih.gov/articles/PMC10974023
- S14 Gavagan & Sayers 2017, roundhouse Muay Thai/karatê/taekwondo, PLoS One: https://pmc.ncbi.nlm.nih.gov/articles/PMC5571909
- S15 Leenen et al. 2022, fastball pitching, Front Sports Act Living: https://pmc.ncbi.nlm.nih.gov/articles/PMC9727238
- S16 Nagahara et al. 2017, Biol Open: https://pmc.ncbi.nlm.nih.gov/articles/PMC5450322 ; Clark et al. 2020, Biol Open: https://pmc.ncbi.nlm.nih.gov/articles/PMC7595692
- S17 7-ferro, velocidade da cabeça do taco: https://pmc.ncbi.nlm.nih.gov/articles/PMC10877370/
- S18 Bentivoglio et al. 1997, *Analysis of blink rate patterns in normal subjects*, Mov Disord (resumo): https://pubmed.ncbi.nlm.nih.gov/9399231/
- S19 Chidi-Egboka et al. 2023, IOVS 64(2):14: https://pmc.ncbi.nlm.nih.gov/articles/PMC9927758
- S20 Laborde et al. 2025, *Vision toolkit part 1*: https://pmc.ncbi.nlm.nih.gov/articles/PMC12225304
- S21 Harbour et al. 2022, *Breath Tools*, Front Physiol: https://pmc.ncbi.nlm.nih.gov/articles/PMC8967998
- S22 American Lung Association, frequência respiratória: https://www.lung.org/blog/respiratory-rate-vital-signs
- S23 Boussuges et al. 2020, ultrassom do diafragma: https://pmc.ncbi.nlm.nih.gov/articles/PMC7322428
- S24 Loyola, *Vertebral Levels*: https://www.meddean.luc.edu/lumen/meded/grossanatomy/2010/VertebralLevels.pdf
- S25 Gray's Anatomy, marcas de superfície (reprodução, edição não declarada): https://www.hithera.com/?p=2492 e https://www.hithera.com/?p=2489
- S26 Holden & Shuter, *Landmarks Medical and Surgical*: https://www.gutenberg.org/cache/epub/67734/pg67734.txt
- S27 UAMS, tabelas de anatomia topográfica: https://medicine.uams.edu/neuroscience/education/medical-school-courses/human-structure-module/anatomy-tables/topographical-anatomy-tables/topographical-anatomy-of-the-thorax/ e .../topographical-anatomy-of-the-abdomen/
- S28 Springer et al. 2007, *Normative Values for the Unipedal Stance Test*, J Geriatr Phys Ther 30(1): https://geriatrictoolkit.missouri.edu/balance/Normative_Values_for_the_Unipedal_Stance_Test_Springer-JGPT.pdf
- S29 Jbabdi et al. 2008, BMC Geriatrics 8:8: https://pmc.ncbi.nlm.nih.gov/articles/PMC2311297
- S30 CDC 2000 growth charts, stature-for-age (LMS e percentis): https://www.cdc.gov/growthcharts/data/zscore/statage.csv
- S31 Wisner, Branta, Haubenstricker, Seefeldt 2006, segmentos superiores em crianças (resumo ISBS): https://ojs.ub.uni-konstanz.de/cpa/article/view/292/249
- S32 Otmani et al. 2023, tabelas adultas para inércia infantil (resumo e texto): https://pmc.ncbi.nlm.nih.gov/articles/PMC11072689
- S33 Tabela Dempster de membros inferiores em PMC9602786 (via texto completo no Europe PMC), conferida contra S1 (coxa 0,1175/0,105, pé 0,0133/0,0143)
- S34 Snyder et al. 1977, UM-HSRI-77-17 (varredura ilegível): https://math.nist.gov/~SRessler/anthrokids/child77lnk.pdf

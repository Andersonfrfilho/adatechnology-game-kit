---
'@adatechnology/game-characters-three': minor
---

Cortes de cabelo do boneco novo, cada um com quem o usa.

- Tabela tipada de cortes (`HAIR_CUTS`): curto masculino com degradê, comprido solto, rabo de cavalo, coque, chanel, infantil curto, infantil com marias-chiquinhas, careca, calvície masculina (Norwood 3 e 6) e crespo/afro volumoso. Cada corte lista quem o usa (`male`, `female`, `child` ou `any`); `hairCutsFor` filtra e `defaultHairOf` dá o corte do corpo pelo sexo e pela idade. Os ids antigos (`short`, `medium`, `long`, `tied`) saíram.
- A sala do boneco oferece só os cortes que cabem no corpo escolhido e a fileira veste cada corpo com o corte do seu sexo e da sua idade.
- A linha do cabelo desce até a costeleta, no meio da orelha (Farkas, 1994), sem passar do plano dos olhos.
- Rabo de cavalo que afina para a ponta, com seção achatada e mechas; coque e marias-chiquinhas; a calota ganha mechas irregulares, risca e a espiral da coroa.
- O cabelo que pende cai com a gravidade quando a cabeça abaixa (corrente de mechas por quadro, sem alocação: a gravidade entra e a última usada ficam em `Float64Array`, não em argumentos nem em variáveis do fechamento, que alocavam 32 B por chamada já otimizada e mais até lá).

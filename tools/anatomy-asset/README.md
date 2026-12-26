# anatomy-asset

Gera o asset dos níveis de anatomia do boneco (`packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts`) a partir das malhas do
**BodyParts3D** (DBCLS, release 4.0, e a 3.0 para quatro músculos e cinco órgãos que a 4.0 não tem como superfície fechada; CC BY 4.0). Roda fora do jogo e fora do CI: o asset gerado é versionado, e o kit nunca lê as malhas.

## Licença

> BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

Página da licença: https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html (CC BY 4.0, conferida em 2026-12-15). A mesma
atribuição vai no asset (`source.attribution`), em `ANATOMY_CREDITS`, no `CREDITS.md` do pacote e na sala do boneco. **Não use o Z-Anatomy**: ele tem
modelos não comerciais (NC).

## Baixar as malhas

Numa pasta própria, fora do repositório (os arquivos baixados são dados não confiáveis: a ferramenta só lê as linhas `v` e `f` de cada OBJ, com limite
de tamanho e índices conferidos, e nunca executa nada deles):

```sh
mkdir -p ~/bodyparts3d && cd ~/bodyparts3d
curl -LO https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip
unzip partof_BP3D_4.0_obj_99.zip
# os músculos: a árvore IS-A da 4.0
curl -LO https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip
unzip isa_BP3D_4.0_obj_99.zip
# o grande dorsal, o reto do abdome, o masseter e o temporal, que a 4.0 não tem: a 3.0 (mesma base, mesma licença)
curl -LO https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip
curl -LO https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/parts_list_e.txt
unzip BodyParts3D_3.0_obj_99.zip
```

Os OBJ da 3.0 não têm cabeçalho: o arquivo se chama pelo id FMA, e o nome vem do `parts_list_e.txt` (lido como dado, só id e nome).

## Gerar

```sh
node tools/anatomy-asset/src/cli.ts --source ~/bodyparts3d/partof_BP3D_4.0_obj_99 --isa ~/bodyparts3d/isa_BP3D_4.0_obj_99 \
  --bp3 ~/bodyparts3d/BodyParts3D_3.0_obj_99 --bp3-list ~/bodyparts3d/parts_list_e.txt --report .omc/anatomy-report.json
```

O que ela faz, em ordem:

1. `src/parts.ts`: as peças escolhidas (arquivo FJ, nome em inglês conferido no cabeçalho do OBJ, grupo de registro, camada); o lado direito é o
   espelho do esquerdo.
2. `src/landmarks.ts`: mede no BodyParts3D os mesmos marcos que o esqueleto do kit tem (centros das juntas pelas esferas da cabeça do fêmur e do
   úmero, epicôndilos, maléolos, estiloides, discos intervertebrais, côndilos occipitais) e o perfil da pele ao longo de cada grupo; o rádio e a mão
   são girados para a pronação neutra da pose de referência do kit (palmas para as coxas). Onde o braço encosta no tronco, a largura do tronco é a da caixa
   torácica mais as partes moles (`armFree`), não a da pele, que contaria o braço.
3. `src/reduce.ts`: solda e reduz cada peça (meshoptimizer, MIT) até o orçamento de triângulos da camada (`LAYER_BUDGET` em `src/pack.ts`).
   Antes, `src/fuse.ts` une num sólido só o músculo que o BodyParts3D desenha em cascas empilhadas (`STACKED` em `src/parts.ts`: o grande dorsal, três). Depois,
   `src/unpleat.ts` desfaz as dobras que a redução deixa (duas faces do mesmo vértice deitadas uma sobre a outra).
4. `src/align.ts`: a 3.0 é outra malha do mesmo corpo (a mandíbula dela fica 14 mm acima da da 4.0): os músculos dela entram na 4.0 por uma semelhança
   (método de Horn) ajustada nos centroides de superfície dos ossos que as duas versões têm, uma para a cabeça e uma para o tronco (erro de 0,1 e 5,1 mm;
   a ferramenta para se passar de 6 mm). Os órgãos da 3.0 (lobos dos pulmões, fígado, parede do coração, jejuno, íleo) entram por uma terceira, só nos ossos
   axiais (5,2 mm).
5. `src/separate.ts`: os músculos em lâmina do BodyParts3D se deitam uns sobre os outros (grande dorsal sobre o redondo maior, trapézio sobre o grande
   dorsal); de duas faces rentes, viradas para o mesmo lado e sobrepostas, a de trás entra 2 mm (§13). O mesmo vale para os órgãos, entre eles.
   Depois de cada empurrão a peça recupera a forma: a espessura fica a até 10 % da original e o volume perde no máximo 5 % (`MAX_LOSS`), então a lâmina fina anda
   inteira em vez de virar do avesso. A ferramenta para se sobrar face rente ou se uma peça perder mais que isso (`assertWhole`).
   `src/overlap.ts` mede quanto os órgãos do próprio BodyParts3D entram uns nos outros e grava no asset (`organOverlapsMm`), que o teste do kit tolera.
6. `src/pack.ts`: põe cada osso no referencial do seu grupo e cada músculo no do primeiro grupo da sua cadeia, com o vínculo para os outros grupos
   dela e, por vértice, os dois grupos com que ele se move e o peso do segundo: o osso mais próximo (a origem do adutor magno fica no ísquio, o
   tendão do flexor fica no dedo), ou, nos músculos só do tronco, o nível da coluna ao longo do músculo. Quantiza em 16 bits na caixa da peça e grava
   o asset (base64) com os números de cada grupo. Os órgãos seguem os músculos do tronco (o nível da coluna) e levam o volume que a ICRP 89 pesa de cada um
   (`organs`), para o kit escalar à massa de referência; são reduzidos depois dos ossos e dos músculos (o simplificador muda um pouco o resultado conforme as
   chamadas anteriores, e essa ordem deixa os ossos e os músculos iguais). Só entram os de `DRAWN_ORGANS`: a aorta, o útero, a medula e os outros de `NOT_DRAWN` estão na lista, mas o nível ainda não os desenha.

O registro em cada corpo (escala por segmento, sexo, idade e compleição) é feito no kit, em `src/mannequin/anatomy/register.ts`, com as juntas e as
medidas do esqueleto puro.

## Gerar o nível de órgãos

O nível de órgãos tem um asset separado. A ferramenta usa a lista de elementos PART-OF 4.0 para selecionar peças do cérebro e dos intestinos. Coração, lobos pulmonares, fígado e baço vêm da versão 3.0, alinhados pelos mesmos marcos ósseos do tronco.

```sh
node tools/anatomy-asset/src/organs.ts ~/bodyparts3d/partof_BP3D_4.0_obj_99 \
  ~/bodyparts3d/BodyParts3D_3.0_obj_99 ~/bodyparts3d/partof_element_parts.txt \
  ~/bodyparts3d/isa_BP3D_4.0_obj_99 ~/hra
```

A pasta `~/hra` contém `male.glb` (VH_M_United), `female.glb` (VH_F_United) e `spinal-cord.glb` (VH_M_Spinal_Cord). Os links e a atribuição estão em [CREDITS.md](../../packages/game-characters-three/CREDITS.md). O segundo conjunto de malhas se alinha aos centros das vértebras e ao sacro e aos ossos do quadril. Essa adaptação serve à visualização da bancada.

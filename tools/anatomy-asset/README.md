# anatomy-asset

Gera o asset dos níveis de anatomia do boneco (`packages/game-characters-three/src/mannequin/anatomy/asset.generated.ts`) a partir das malhas do
**BodyParts3D** (DBCLS, release 4.0, CC BY 4.0). Roda fora do jogo e fora do CI: o asset gerado é versionado, e o kit nunca lê as malhas.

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
```

## Gerar

```sh
node tools/anatomy-asset/src/cli.ts --source ~/bodyparts3d/partof_BP3D_4.0_obj_99 --report .omc/anatomy-report.json
```

O que ela faz, em ordem:

1. `src/parts.ts`: as peças escolhidas (arquivo FJ, nome em inglês conferido no cabeçalho do OBJ, grupo de registro, camada); o lado direito é o
   espelho do esquerdo.
2. `src/landmarks.ts`: mede no BodyParts3D os mesmos marcos que o esqueleto do kit tem (centros das juntas pelas esferas da cabeça do fêmur e do
   úmero, epicôndilos, maléolos, estiloides, discos intervertebrais, côndilos occipitais) e o perfil da pele ao longo de cada grupo; o rádio e a mão
   são girados para a pronação neutra da pose de referência do kit (palmas para as coxas).
3. `src/reduce.ts`: solda e reduz cada peça (meshoptimizer, MIT) até o orçamento de triângulos da camada (`LAYER_BUDGET` em `src/pack.ts`).
4. `src/pack.ts`: põe cada peça no referencial do seu grupo, quantiza em 16 bits na caixa da peça e grava o asset (base64) com os números de cada grupo.

O registro em cada corpo (escala por segmento, sexo, idade e compleição) é feito no kit, em `src/mannequin/anatomy/register.ts`, com as juntas e as
medidas do esqueleto puro.

# Créditos de terceiros

## Anatomia do boneco (níveis de ossos, de músculos e de órgãos)

Os ossos, as cartilagens, os músculos e os órgãos dos níveis de anatomia do boneco (`src/mannequin/anatomy/asset.generated.ts`) vêm do BodyParts3D:

> BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

- Licença: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/
- Fonte: https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html (licença conferida em 2026-12-15; a página diz CC BY 4.0, atualizada em 2025-02-25)
- Versão: release 4.0, árvore PART-OF (ossos, cartilagens e órgãos) e árvore IS-A (músculos e baço), arquivos OBJ da redução de 99 %
- Músculos que a 4.0 não tem (grande dorsal, reto do abdome, masseter superficial e profundo, temporal): BodyParts3D 3.0 (2011-09-15), mesma base e mesma licença
  CC BY 4.0, arquivos OBJ da redução de 99 % (https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/), alinhados à 4.0 por uma semelhança (Horn) ajustada nos ossos
  que as duas versões têm
- Órgãos que a 4.0 não tem como superfície fechada (os cinco lobos dos pulmões, o fígado, a parede do coração, o jejuno e o íleo): BodyParts3D 3.0, mesma
  base e mesma licença, alinhados à 4.0 por uma semelhança ajustada só nos ossos axiais (costelas, esterno, coluna, pelve)
- Referência: Mitsuhashi N. et al., "BodyParts3D: 3D structure database for anatomical concepts", Nucleic Acids Research 37 (2009), D782-D785, PMID 18835852.

O que foi mudado: as peças foram escolhidas, reduzidas a um orçamento de triângulos (meshoptimizer, MIT), quantizadas em 16 bits e registradas em cada
corpo (os órgãos também escalados à massa de referência da ICRP 89 para o sexo e a idade) pelas juntas e medidas do esqueleto do kit (`tools/anatomy-asset`, `src/mannequin/anatomy/register.ts`). A mesma atribuição aparece na sala do boneco
(métrica "Créditos da anatomia") e em `ANATOMY_CREDITS`.

Os órgãos selecionados vêm da árvore PART-OF 4.0 e da versão 3.0 (parede do coração, lobos pulmonares, fígado e baço). As peças da 3.0 usam o mesmo alinhamento pelos marcos ósseos do tronco. Os olhos são os globos articulados do próprio manequim.

A medula espinhal e as peças femininas de útero, ovários, tubas uterinas e vagina foram adaptadas da biblioteca de objetos de referência 3D do [Human Reference Atlas](https://humanatlas.io/3d-reference-library), publicada pelo HuBMAP sob CC BY 4.0 a partir do Visible Human Project da National Library of Medicine. As malhas foram selecionadas, alinhadas pelos marcos ósseos, simplificadas e quantizadas. Arquivos de referência usados: [medula masculina](https://ccf-ontology.hubmapconsortium.org/objects/v1.2/VH_M_Spinal_Cord.glb), [corpo masculino](https://ccf-ontology.hubmapconsortium.org/objects/v1.2/VH_M_United.glb) e [corpo feminino](https://ccf-ontology.hubmapconsortium.org/objects/v1.2/VH_F_United.glb).

O nível 3 combina órgãos e olhos com o esqueleto translúcido. Os corpos cavernoso e esponjoso e a glande usam as malhas IS-A 4.0 do BodyParts3D e aparecem na variante masculina adulta.

A bancada agora oferece um nível combinado de ossos, músculos e órgãos. Os ossos e músculos ficam translúcidos nesse nível, e o boneco completo fica no último nível.

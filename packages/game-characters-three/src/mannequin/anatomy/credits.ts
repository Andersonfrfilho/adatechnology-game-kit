/**
 * The credit the anatomy levels carry (CC BY 4.0 asks for it wherever the pieces are shown or passed on): the licensor's own wording
 * (https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html, section 3, License, 2025-02-25) and what was changed. Kept apart from the asset so the bench shows it
 * without loading the asset; tests/anatomy-credits.test.ts holds it to the asset's own and to CREDITS.md.
 */
export const ANATOMY_CREDITS = {
  attribution: 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  source: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html',
  changes: 'Pieces selected from release 4.0 (PART-OF tree, 99 % reduction), reduced to a triangle budget, quantized and registered on each body by its joints and measures.',
} as const

/** Shown when the organ level displays meshes derived from the Visible Human data. */
export const HRA_ANATOMY_CREDIT = 'Human Reference Atlas (HuBMAP), Visible Human Project (NLM), CC BY 4.0. Meshes adapted for the mannequin.'

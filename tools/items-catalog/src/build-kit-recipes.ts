import { readFileSync } from 'node:fs'

import { KIT_RECIPES_PATH } from './paths'
import type { Recipe } from './parse-recipe'

export type KitRecipe = { readonly name: string; readonly recipe: Recipe }

export const loadKitRecipes = (): readonly KitRecipe[] => (JSON.parse(readFileSync(KIT_RECIPES_PATH, 'utf8')) as { recipes: KitRecipe[] }).recipes

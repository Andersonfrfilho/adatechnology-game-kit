import type { InteractablesLocale, Strings } from './types'

/** Engine-level prompts and messages. Content packs add their own keys through `WorldOptions.strings`. */
export const locales: Record<InteractablesLocale, Strings> = {
  en: {
    'prompt.open': 'Open {name}',
    'prompt.close': 'Close {name}',
    'prompt.turn_on': 'Turn on {name}',
    'prompt.turn_off': 'Turn off {name}',
    'prompt.take': 'Take',
    'prompt.sit': 'Sit',
    'prompt.lie_down': 'Lie down',
    'prompt.get_up': 'Get up',
    'prompt.light': 'Light',
    'prompt.change_channel': 'Change channel',
    'prompt.read': 'Read',
    'prompt.breaker_on': 'Switch on {circuit}',
    'prompt.breaker_off': 'Switch off {circuit}',
    'prompt.main_on': 'Switch on the main breaker',
    'prompt.main_off': 'Switch off the main breaker',
    'prompt.open_valve': 'Open valve',
    'prompt.close_valve': 'Close valve',
    no_power: 'No power',
    no_gas: 'No gas',
    no_water: 'No water',
    locked: 'Locked',
    requires_open: 'Open it first',
    already_lit: 'Already lit',
    needs_ignition: 'Light it first',
    turn_on_first: 'Turn it on first',
    empty: 'Empty',
    full: 'Full',
    'use.put_in': 'Put {item} in {name}',
    'use.put_in.none': 'Put what you hold in {name}',
    'use.empty': 'Empty {name}',
    'use.fill': 'Fill the {bowl} bowl',
    'use.program.stop': 'Stop {name} ({left} left)',
    'use.relieve.urine': 'Pee',
    'use.relieve.feces': 'Poo',
    'bowl.food': 'food',
    'bowl.water': 'water',
    hand_empty: 'Your hand is empty',
    not_fit: '{item} does not fit in {name}',
    not_accepted: '{item} does not go in the {bowl} bowl',
    bowl_full: 'The {bowl} bowl is already full',
    needs_closed: 'Close it first',
    already_soiled: 'Flush first',
    done_put_in: '{item} went into {name}',
    done_empty: '{name} emptied ({n} things)',
    done_fill: 'The {bowl} bowl is full',
    done_program: '{name}: {program} started ({time})',
    done_program_end: '{name}: {program} finished',
    done_program_stop: '{name} stopped',
    done_relieve_urine: 'You peed in {name}',
    done_relieve_feces: 'You pooed in {name}',
    done_clean: '{name} flushed clean',
  },
  'pt-BR': {
    'prompt.open': 'Abrir {name}',
    'prompt.close': 'Fechar {name}',
    'prompt.turn_on': 'Ligar {name}',
    'prompt.turn_off': 'Desligar {name}',
    'prompt.take': 'Pegar',
    'prompt.sit': 'Sentar',
    'prompt.lie_down': 'Deitar',
    'prompt.get_up': 'Levantar',
    'prompt.light': 'Acender',
    'prompt.change_channel': 'Trocar de canal',
    'prompt.read': 'Ler',
    'prompt.breaker_on': 'Ligar {circuit}',
    'prompt.breaker_off': 'Desligar {circuit}',
    'prompt.main_on': 'Ligar o disjuntor geral',
    'prompt.main_off': 'Desligar o disjuntor geral',
    'prompt.open_valve': 'Abrir registro',
    'prompt.close_valve': 'Fechar registro',
    no_power: 'Sem energia',
    no_gas: 'Sem gás',
    no_water: 'Sem água',
    locked: 'Trancado',
    requires_open: 'Abra primeiro',
    already_lit: 'Já está aceso',
    needs_ignition: 'Acenda primeiro',
    turn_on_first: 'Ligue primeiro',
    empty: 'Vazio',
    full: 'Cheio',
    'use.put_in': 'Pôr {item} em {name}',
    'use.put_in.none': 'Pôr o que está na mão em {name}',
    'use.empty': 'Esvaziar {name}',
    'use.fill': 'Encher o pote de {bowl}',
    'use.program.stop': 'Parar {name} (faltam {left})',
    'use.relieve.urine': 'Fazer xixi (1)',
    'use.relieve.feces': 'Fazer cocô (2)',
    'bowl.food': 'ração',
    'bowl.water': 'água',
    hand_empty: 'A mão está vazia',
    not_fit: '{item} não cabe em {name}',
    not_accepted: '{item} não vai no pote de {bowl}',
    bowl_full: 'O pote de {bowl} já está cheio',
    needs_closed: 'Feche primeiro',
    already_soiled: 'Dê a descarga primeiro',
    done_put_in: '{item} foi para dentro de {name}',
    done_empty: '{name} esvaziado ({n} coisas)',
    done_fill: 'O pote de {bowl} está cheio',
    done_program: '{name}: {program} começou ({time})',
    done_program_end: '{name}: {program} terminou',
    done_program_stop: '{name} parou',
    done_relieve_urine: 'Você fez xixi em {name}',
    done_relieve_feces: 'Você fez cocô em {name}',
    done_clean: 'Descarga dada: {name} limpo',
  },
}

/** Pick a built-in locale for an arbitrary tag (`pt`, `pt-br`, `en-GB`...). Unknown tags give `en`. */
export function pickLocale(locale: string | undefined): InteractablesLocale {
  if (!locale) return 'en'
  const l = locale.toLowerCase()
  if (l === 'pt-br' || l === 'pt') return 'pt-BR'
  return 'en'
}

/**
 * Merged table for a locale: built-in `en`, then the built-in table of `locale`, then the extra strings for `en` and for `locale`.
 * Lookup therefore falls back to English, and the caller never gets undefined for engine keys.
 */
export function resolveStrings(locale?: string, extra?: Partial<Record<InteractablesLocale, Strings>>): Strings {
  const loc = pickLocale(locale)
  return { ...locales.en, ...locales[loc], ...(extra?.en ?? {}), ...(loc === 'en' ? {} : (extra?.[loc] ?? {})) }
}

/** Replace `{name}` placeholders. Unknown placeholders are left untouched. */
export function format(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

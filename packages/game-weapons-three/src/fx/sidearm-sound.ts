/**
 * What a handgun sounds like in the hands, each sound at the instant its part stops: ids of `WeaponAudio.cue` (`mag_seat`, `slide_release`...), `weapon_holster` of the catalogue of
 * game-audio, and what lands on the ground (`casing_lands`, `magazine_lands`), which the host gives to `casing` and `thud` with the floor it knows.
 */
export type SidearmSound = 'mag_release' | 'mag_out' | 'mag_insert' | 'mag_seat' | 'charging_handle_pull' | 'slide_release' | 'weapon_holster' | 'hammer_cock' | 'hammer_down' | 'attach' | 'light_click' | 'pistol_swing' | 'casing_lands' | 'magazine_lands' | 'cylinder_open' | 'cylinder_eject' | 'speedloader' | 'cylinder_close' | 'pump_back' | 'pump_forward' | 'shell_insert'
export type OnSidearmSound = (id: SidearmSound, detail: { /** The seconds until the part stops: a recording begins that much before its hit. */ readonly lead: number; /** Down speed of what lands, metres a second. */ readonly speed?: number }) => void

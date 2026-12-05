// Input bitmask shared by browser, replay and (later) server verification.
export const IN_LEFT = 1;
export const IN_RIGHT = 2;
export const IN_UP = 4;
export const IN_DOWN = 8;
export const IN_JUMP = 16;
export const IN_DASH = 32;
export const IN_BOMB = 64;
/** Blast attack (kills enemies and pops projectiles). */
export const IN_ATTACK = 128;
export const IN_MASK = 255;

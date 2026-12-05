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
// Quantized mouse aim; kept in the recorded input stream for deterministic replays.
export const IN_AIM_LEFT = 256;
export const IN_AIM_RIGHT = 512;
export const IN_AIM_UP = 1024;
export const IN_AIM_DOWN = 2048;
export const IN_AIM_MASK = IN_AIM_LEFT | IN_AIM_RIGHT | IN_AIM_UP | IN_AIM_DOWN;
export const IN_MASK = 4095;

import { afterEach, describe, expect, it } from 'vitest';
import { defaultControlSettings, loadControlSettings } from '../game/controls';
import { IN_ATTACK, IN_RANGED } from '../game/input';
import { InputRecorder, decodeRLE } from '../game/recorder';
import { TouchInputs } from '../game/touchControls';

afterEach(() => localStorage.clear());

describe('independent attack controls', () => {
  it('assigns melee/charge and ranged to separate keyboard, mouse and gamepad buttons', () => {
    const settings = defaultControlSettings();
    expect(settings.keys.attack).toEqual(['KeyE']);
    expect(settings.keys.ranged).toEqual(['KeyQ']);
    expect(settings.mouse.attack).toBe(0);
    expect(settings.mouse.ranged).toBe(2);
    expect(settings.gamepad.attack).toBe(2);
    expect(settings.gamepad.ranged).toBe(3);
  });
  it('adds ranged defaults without losing previous custom melee bindings', () => {
    localStorage.setItem('xdm-controls', JSON.stringify({ keys: { attack: ['KeyF'] }, mouse: { attack: 1 }, gamepad: { attack: 5 } }));
    const settings = loadControlSettings();
    expect(settings.keys.attack).toEqual(['KeyF']);
    expect(settings.mouse.attack).toBe(1);
    expect(settings.gamepad.attack).toBe(5);
    expect(settings.keys.ranged).toEqual(['KeyQ']);
    expect(settings.mouse.ranged).toBe(2);
  });
  it('releasing the ranged finger does not release the melee charging finger', () => {
    const inputs = new TouchInputs();
    inputs.set(1, IN_ATTACK); inputs.set(2, IN_RANGED);
    expect(inputs.consume()).toBe(192);
    inputs.release(2);
    expect(inputs.consume()).toBe(128);
    inputs.release(1);
    expect(inputs.consume()).toBe(0);
  });
  it('stores and decodes the ranged bit separately from the melee bit', () => {
    const recorder = new InputRecorder();
    for (const input of [64, 128, 192, 0]) recorder.push(input);
    expect(decodeRLE(recorder.encode())).toEqual([64, 128, 192, 0]);
  });
});
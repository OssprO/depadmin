import { describe, expect, it } from 'vitest';
import { applyPalette } from './palette';

describe('applyPalette', () => {
  it('sets the accents of a palette, light and dark, and takes them off', () => {
    const root = document.createElement('div');

    applyPalette('navidad', root);
    expect(root.dataset['palette']).toBe('navidad');
    expect(root.style.getPropertyValue('--palette-primary')).toBe('#9f1239');
    expect(root.style.getPropertyValue('--palette-primary-foreground-dark')).toBe('#4c0519');

    applyPalette(null, root);
    expect(root.dataset['palette']).toBeUndefined();
    expect(root.style.getPropertyValue('--palette-primary')).toBe('');
  });
});

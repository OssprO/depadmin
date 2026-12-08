import { describe, expect, it } from 'vitest';
import { ListedCommonPasswords } from './listed-common-passwords.js';

describe('ListedCommonPasswords (phase 43)', () => {
  const common = new ListedCommonPasswords();

  it.each(['1234567890', 'QwertyUiop', ' 1q2w3e4r5t ', 'contraseña123', 'correspondencia63'])(
    'knows %s',
    (password) => {
      expect(common.includes(password)).toBe(true);
    },
  );

  it('lets a password of its own through', () => {
    expect(common.includes('la casa del 401 tiene macetas')).toBe(false);
  });
});

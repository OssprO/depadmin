import { Injectable } from '@nestjs/common';
import { type CommonPasswords, normalizePasswordForCheck } from '../domain/index.js';
import { COMMON_PASSWORD_LIST } from './common-passwords.data.js';

/** The common passwords, from the list kept in the repository, in a set built once. */
@Injectable()
export class ListedCommonPasswords implements CommonPasswords {
  private readonly passwords = new Set(COMMON_PASSWORD_LIST.split('\n'));

  includes(password: string): boolean {
    return this.passwords.has(normalizePasswordForCheck(password));
  }
}

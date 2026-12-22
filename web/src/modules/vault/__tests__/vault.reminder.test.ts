// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadCatalog } from '@/core/i18n/catalogs';
import { setLang } from '@/core/i18n/lang';
import { db } from '@/core/db/db';
import source from '../notifications';
import { documentRepo } from '../repo';

const all = { from: 0, to: Number.MAX_SAFE_INTEGER };

describe('vault reminder text', () => {
  beforeEach(async () => {
    await db.table('vault_document').clear();
    await documentRepo.create({
      title: 'Ausweis',
      category: 'identity',
      endDate: '2027-03-04',
    } as never);
  });
  afterEach(() => setLang('de'));

  it('writes the date the way the language does', async () => {
    expect((await source(all)).map((n) => n.body)).toEqual(['Am 04.03.2027']);
    await loadCatalog('en');
    setLang('en');
    expect((await source(all)).map((n) => n.body)).toEqual(['On 04/03/2027']);
  });
});

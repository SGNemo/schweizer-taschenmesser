import { getLang } from '@/core/i18n/lang';

/** The user guides in `docs/user`, as the app links to them from its own help texts. */
const USER_DOCS = 'https://github.com/SGNemo/schweizer-taschenmesser/blob/main/docs/user';

export type UserDocPage = 'faq' | 'google' | 'passwords' | 'spotify';

/** Address of a user guide in the current language (German has `*.de.md`; every other language reads the English page). */
export function userDocUrl(page: UserDocPage): string {
  return `${USER_DOCS}/${page}${getLang() === 'de' ? '.de' : ''}.md`;
}

import type { Strings } from '@/strings';

export const errors: Strings['errors'] = {
  notFound: 'Page not found',
  notFoundHint: 'The address is wrong, or the page no longer exists.',
  notFoundHome: 'Go to the overview',
  moduleDisabled: (name: string) => `“${name}” is switched off.`,
  generic: 'Something went wrong.',
};

import type { Strings } from '@/strings';

export const errors: Strings['errors'] = {
  notFound: 'Page not found',
  moduleDisabled: (name: string) => `“${name}” is switched off.`,
  generic: 'Something went wrong.',
};

/** One German text per failure code, shared by the overlay and the popup. */
import { t } from '../strings';

export const failureText = (error: string): string => {
  switch (error) {
    case 'locked':
      return t.status.locked;
    case 'app-missing':
      return t.status.appMissing;
    case 'not-paired':
      return t.status.rejected;
    case 'origin-mismatch':
      return t.errors.mismatch;
    case 'page-changed':
      return t.errors.pageChanged;
    case 'unknown-entry':
      return t.errors.entryGone;
    case 'not-ready':
      return t.errors.notReady;
    case 'no-form':
      return t.errors.noForm;
    default:
      return t.errors.generic;
  }
};

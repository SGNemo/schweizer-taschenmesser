import { getPlatform } from '@/core/platform';
import { tHelp } from '@/strings.help';
import { Button } from '@/ui';
import { userDocUrl, type UserDocPage } from './userDocs';

/** A quiet "guide" button next to a help text; opens the page in the browser (the app has no pages of its own for the guides). */
export function UserDocLink({ page }: { page: UserDocPage }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      data-testid={`doc-link-${page}`}
      onClick={() => void getPlatform().app.openUrl(userDocUrl(page))}
    >
      {tHelp.guide}
    </Button>
  );
}

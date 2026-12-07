import { createContext } from 'react';

/**
 * Whether the overview is shown (false while the shell keeps it mounted but hidden behind an open module,
 * `layout/KeptOverview.tsx`). Its page heading is a heading only while it is shown: the module's `h1` is then the only
 * one in `main` (the "Woran war ich?" title, tests that look for `main h1`). Its page container is no `page` test id
 * while hidden either (`layout/PageContainer.tsx`).
 */
export const OverviewShownContext = createContext(true);

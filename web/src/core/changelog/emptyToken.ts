/** Stand-in for `virtual:changelog-token` in unit tests (see vitest.config.ts). */
import type { ChangelogTokenData } from './token';

const empty: ChangelogTokenData = { versions: [] };
export default empty;


import base from '/home/user/schweizer-taschenmesser/web/vitest.config';

export default ({
  ...base,
  root: '/home/user/schweizer-taschenmesser/web',
  test: {
    ...base.test,
    include: ['/home/user/schweizer-taschenmesser/.claude/handoff/browser/flood/*.flood.tsx'],
    dir: '/home/user/schweizer-taschenmesser/.claude/handoff/browser/flood',
    testTimeout: 120_000,
  },
});

// @ts-check
/**
 * Local ESLint rule `clock/no-wall-clock`: logic reads the time through `now()` / `today()` from
 * `@/core/time/now`, never from `Date.now()` or a bare `new Date()` (CLAUDE.md, Formats). The injectable clock
 * is what makes date-dependent code testable (`setNow`) and keeps dates local. `new Date(value)` with an
 * argument is fine: it converts, it does not read the clock.
 *
 * Where the real clock is right (animation timing, test fakes), `eslint.config.js` switches the rule off
 * per path (`WALL_CLOCK_IGNORES`), so every exception is visible in one place.
 */

/** Paths that may read the real clock: the clock itself, tests and their fakes, animation timing. */
export const WALL_CLOCK_IGNORES = [
  'src/**/*.test.*',
  'src/**/__tests__/**',
  'src/core/time/**',
  'src/core/platform/fake*.ts',
  'src/core/sync/testing.ts',
  'src/test-utils.ts',
  'src/ui/scene/**',
  'src/dev/**',
];

const noWallClock = {
  meta: {
    type: 'problem',
    docs: { description: 'Read the time through now() / today() from @/core/time/now.' },
    messages: {
      dateNow: 'No Date.now(): use now() from @/core/time/now (an injectable clock).',
      newDate:
        'No bare new Date(): use new Date(now()), or today() for the local date, from @/core/time/now.',
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const c = node.callee;
        if (
          c.type === 'MemberExpression' &&
          !c.computed &&
          c.object.type === 'Identifier' &&
          c.object.name === 'Date' &&
          c.property.type === 'Identifier' &&
          c.property.name === 'now'
        ) {
          context.report({ node, messageId: 'dateNow' });
        }
      },
      NewExpression(node) {
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'Date' &&
          node.arguments.length === 0
        ) {
          context.report({ node, messageId: 'newDate' });
        }
      },
    };
  },
};

export default { rules: { 'no-wall-clock': noWallClock } };

// @ts-check
/**
 * No colour literal painted on a canvas (`ctx.fillStyle = '#fff'`, `addColorStop(0, 'rgba(…)')`): a canvas does not
 * see CSS, so a literal there ignores the theme (CLAUDE.md, UI rules: tokens from `ui/tokens.css`, no hex). Read
 * the token with the module's `resolveColors` and add the alpha in code (`disk/logic/colors.ts`). A colour that is
 * content, not interface (the white under a JPG export), gets a `// eslint-disable-next-line` with its reason.
 *
 * Exported as plain config data (selectors for the core rule `no-restricted-syntax`) like `no-autofocus.js`:
 * ESLint replaces the options of a rule per file, so every block of `eslint.config.js` that sets it for `src/`
 * repeats these.
 */
const MESSAGE =
  'No colour literal on a canvas: resolve a token from ui/tokens.css (resolveColors) so the theme applies.';
const LITERAL = '/^\\s*(#|rgba?\\(|hsla?\\()/i';

/** Selectors for `no-restricted-syntax`: a colour string assigned to a canvas style or given to a gradient stop. */
export const canvasColorSelectors = [
  {
    selector: `AssignmentExpression[left.property.name=/^(fillStyle|strokeStyle|shadowColor)$/][right.value=${LITERAL}]`,
    message: MESSAGE,
  },
  {
    selector: `CallExpression[callee.property.name='addColorStop'] > Literal[value=${LITERAL}]`,
    message: MESSAGE,
  },
];

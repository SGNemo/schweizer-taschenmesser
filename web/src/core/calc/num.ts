import { CalcError, evaluate } from './expr';

/** "12,5" / "1.234,56" / "12.5" → number, undefined when it is not a number (expressions are fine). */
export function num(text: string): number | undefined {
  if (!text.trim()) return undefined;
  try {
    return evaluate(text);
  } catch (e) {
    if (e instanceof CalcError) return undefined;
    throw e;
  }
}

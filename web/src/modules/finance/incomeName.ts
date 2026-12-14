/**
 * `{income}` (COPY head): the main income's category name ("Rente"), default „Gehalt“ / "salary". Only strings that
 * need no article carry it; at the start of a sentence the first letter is capitalised ("Salary on 1 Dec …").
 */
import { t } from '@/strings';

export function incomeName(categoryName: string | undefined, start = false): string {
  const name = categoryName?.trim() || t.finance.free.defaultIncome;
  return start ? name.charAt(0).toLocaleUpperCase() + name.slice(1) : name;
}

/** The main income's category name from its category id and the categories, for `incomeName`. */
export const incomeCategoryName = (
  categoryId: string | undefined,
  categories: readonly { id: string; name: string }[],
): string | undefined =>
  categoryId ? categories.find((c) => c.id === categoryId)?.name : undefined;

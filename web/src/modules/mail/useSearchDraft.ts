import { useRef, useState } from 'react';
import { readSaved, readSearches } from './searchHistory';

/** The search field's text (it follows the address), the recent and the saved searches. */
export function useSearchDraft(query: string) {
  const [draft, setDraft] = useState(query);
  const [seenQuery, setSeenQuery] = useState(query);
  if (seenQuery !== query) {
    // the address changed (search ended, link followed): the field follows
    setSeenQuery(query);
    setDraft(query);
  }
  const [recent, setRecent] = useState<string[]>(readSearches);
  const [saved, setSaved] = useState<string[]>(readSaved);
  const searchForm = useRef<HTMLFormElement>(null);
  // The remembered entry that matches the running search (any case), in its stored spelling.
  const savedQuery = query
    ? saved.find((x) => x.toLowerCase() === query.trim().toLowerCase())
    : undefined;
  return { draft, setDraft, recent, setRecent, saved, setSaved, savedQuery, searchForm };
}

export type SearchDraft = ReturnType<typeof useSearchDraft>;

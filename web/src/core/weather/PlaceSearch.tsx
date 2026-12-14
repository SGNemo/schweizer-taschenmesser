import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { requireNotice } from '@/core/legal/notices';
import { tWeather } from '@/strings.weather';
import { Button, TextField } from '@/ui';
import { searchPlaces, type Place } from './api';
import styles from './PlaceSearch.module.css';

type Status = 'idle' | 'busy' | 'none' | 'down';

/**
 * The one place search of the weather (settings, the weather page without a place, "+ Ort" on the page): field and
 * "Suchen" on one line, the hint under them, one request per click after the one-time notice (the consent to send the
 * place name), and always an answer – results, "Keinen Ort gefunden" or "Gerade nicht erreichbar" (the request has a
 * time limit, QA round 7 W2). `onPick` returns a message when the place was not taken (e.g. already in the list).
 */
export function PlaceSearch({
  onPick,
  testId,
  inDialog,
  footer,
}: {
  onPick: (place: Place) => Promise<string | undefined | void>;
  /** `data-testid` of the result list. */
  testId: string;
  /** Inside a dialog: the field takes the focus when the dialog opens (`data-autofocus`). */
  inDialog?: boolean;
  /** Under the results (the attribution in the settings). */
  footer?: ReactNode;
}) {
  const tx = tWeather.use();
  const hintId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[] | undefined>();
  const [status, setStatus] = useState<Status>('idle');
  const [refused, setRefused] = useState('');

  async function search(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2 || status === 'busy') return;
    await requireNotice('weather');
    setStatus('busy');
    setRefused('');
    try {
      const found = await searchPlaces(query);
      setResults(found);
      setStatus(found.length === 0 ? 'none' : 'idle');
    } catch {
      setResults(undefined);
      setStatus('down');
    }
  }

  async function pick(place: Place) {
    const message = await onPick(place);
    if (message) {
      setRefused(message);
      return;
    }
    setResults(undefined);
    setQuery('');
    setStatus('idle');
    setRefused('');
  }

  const message =
    refused || (status === 'none' ? tx.noResults : status === 'down' ? tx.unavailable : '');

  return (
    <div className={styles.search}>
      <form onSubmit={(e) => void search(e)} className={styles.form}>
        <TextField
          label={tx.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-describedby={hintId}
          {...(inDialog ? { 'data-autofocus': true } : {})}
        />
        <Button type="submit" disabled={status === 'busy'}>
          {status === 'busy' ? tx.searching : tx.searchButton}
        </Button>
      </form>
      <p id={hintId} className={styles.hint}>
        {tx.searchHint}
      </p>
      {/* Always in the page, so a screen reader hears the answer of the search. */}
      <p role="status" className={styles.status} data-testid={`${testId}-status`}>
        {message}
      </p>
      {results && results.length > 0 ? (
        <ul aria-label={tx.search} data-testid={testId} className={styles.results}>
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <Button onClick={() => void pick(r)} aria-label={tx.pick(r.label)}>
                {r.label}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {footer}
    </div>
  );
}

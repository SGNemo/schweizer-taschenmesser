import type { MailAccountRef, MailLabel } from '@/core/mail/types';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { useUiStore } from '@/stores/ui';
import { Button, Chip, Chips, Icon, IconButton, SelectField, TextField } from '@/ui';
import type { WaitingRule } from '../queue';
import {
  FILTERS,
  forgetSearch,
  hasFilter,
  isSaved,
  rememberSearch,
  saveSearch,
  suggestionsFor,
  toggleFilter,
} from '../searchHistory';
import { labelName } from '../useMailAccounts';
import type { SearchDraft } from '../useSearchDraft';
import styles from './mail.module.css';

/** The list's toolbar (account, folder picker on a narrow page, search, save, refresh) and the quick filters. */
export function SearchToolbar({
  accounts,
  accountKey,
  first,
  wide,
  inQueue,
  query,
  labelId,
  labels,
  unreadOf,
  waitingRule,
  waitingCount,
  search,
  senders,
  loading,
  onReload,
  setQueueOpen,
  update,
}: {
  accounts: MailAccountRef[];
  accountKey: string;
  /** The toolbar is the page's first row: on the phone the page's "⋯" lies beside its first picker. */
  first: boolean;
  wide: boolean;
  inQueue: boolean;
  query: string;
  labelId: string;
  labels: MailLabel[];
  unreadOf: (l: MailLabel) => number | undefined;
  waitingRule: WaitingRule;
  waitingCount: number;
  search: SearchDraft;
  /** Senders of the listed mails: offered as search words. */
  senders: readonly string[];
  loading: boolean;
  onReload: () => void;
  setQueueOpen: (open: boolean) => void;
  update: (next: Record<string, string | null>) => void;
}) {
  const { draft, setDraft, recent, setRecent, saved, setSaved, savedQuery, searchForm } = search;
  const suggestions = suggestionsFor(draft, recent, senders);
  return (
    <>
      <form
        className={first ? `${styles.toolbar} ${styles.firstRow}` : styles.toolbar}
        ref={searchForm}
        onSubmit={(e) => {
          e.preventDefault();
          setRecent(rememberSearch(draft));
          if (draft.trim()) setQueueOpen(false);
          update({ q: draft.trim(), thread: null });
        }}
        role="search"
      >
        {accounts.length > 1 ? (
          <div className={styles.picker}>
            <SelectField
              label={t.mail.page.account}
              value={accountKey}
              onChange={(e) => update({ account: e.target.value, thread: null })}
            >
              {accounts.map((a, i) => (
                <option key={a.key} value={a.key}>
                  {a.email ?? t.mail.page.accountN(i + 1)}
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
        {wide ? null : (
          <div className={styles.picker}>
            <SelectField
              label={t.mail.page.label}
              value={inQueue ? 'view:waiting' : savedQuery ? `q:${savedQuery}` : labelId}
              disabled={query !== '' && !savedQuery}
              onChange={(e) => {
                const v = e.target.value;
                setQueueOpen(v === 'view:waiting');
                if (v === 'view:waiting') update({ q: null, thread: null });
                else if (v.startsWith('q:')) update({ q: v.slice(2), thread: null });
                else update({ label: v, q: null });
              }}
            >
              {waitingRule !== 'off' ? (
                <option value="view:waiting">
                  {tMail.queue.title}
                  {waitingCount ? ` (${waitingCount})` : ''}
                </option>
              ) : null}
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {labelName(l)}
                  {unreadOf(l) ? ` (${unreadOf(l)})` : ''}
                </option>
              ))}
              {saved.length > 0 ? (
                <optgroup label={tMail.find.saved}>
                  {saved.map((q) => (
                    <option key={q} value={`q:${q}`}>
                      {q}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </SelectField>
          </div>
        )}
        <div className={styles.search}>
          <TextField
            label={t.mail.page.searchLabel}
            labelHidden
            placeholder={t.mail.page.searchPlaceholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            list="mail-suggest"
            autoComplete="off"
          />
          <datalist id="mail-suggest">
            {suggestions.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </div>
        {/* The head's "Neue Mail" is the page's one filled button; the search's own is the magnifier, so the field keeps
            the room for its placeholder in the 20 rem list column. */}
        <IconButton type="submit" label={tMail.find.go}>
          <Icon name="search" />
        </IconButton>
        {query ? (
          <Button onClick={() => update({ q: null })}>{t.mail.page.searchEnd}</Button>
        ) : null}
        {query && !isSaved(saved, query) ? (
          <Button
            variant="ghost"
            onClick={() => {
              if (saved.length >= 10) return useUiStore.getState().toast(tMail.find.savedFull);
              setSaved(saveSearch(query));
              useUiStore.getState().toast(tMail.find.savedDone);
            }}
          >
            {tMail.find.save}
          </Button>
        ) : query ? (
          <Button
            variant="ghost"
            onClick={() => {
              setSaved(forgetSearch(query));
              useUiStore.getState().toast(tMail.find.forgotten);
            }}
          >
            {tMail.find.forgetThis}
          </Button>
        ) : null}
        <IconButton label={t.mail.page.refresh} onClick={onReload} disabled={loading}>
          <Icon name="sync" />
        </IconButton>
      </form>
      {/* Quick filters write Gmail operators into the search; shown once a search is typed or running. */}
      {draft.trim() || query ? (
        <div className={styles.row} role="group" aria-label={tMail.find.filters}>
          <Chips>
            {FILTERS.map((f) => (
              <Chip
                key={f}
                label={tMail.find.filter[f] ?? f}
                selected={hasFilter(draft, f)}
                onClick={() => {
                  const next = toggleFilter(draft, f);
                  setRecent(rememberSearch(next));
                  setDraft(next);
                  update({ q: next || null, thread: null });
                }}
              />
            ))}
          </Chips>
        </div>
      ) : null}
    </>
  );
}

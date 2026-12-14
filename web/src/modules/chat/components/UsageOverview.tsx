/**
 * „Cloud-Nutzung pro Monat“ on the chat's settings page (`ModuleSettings.extra`): answers, tokens and the estimated
 * cost of cloud answers, read from the usage log. Counts every cloud answer of the app (chat and assistant), as the
 * provider bills them; the exact amount is in the provider's console.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { loadUsageRows } from '@/core/ai/usage';
import { dateTimeFormat, numberFormat } from '@/core/i18n/format';
import { cloudByMonth } from '../usageMonths';
import styles from '../chat.module.css';
import { tChat } from '@/strings.chat';

export default function UsageOverview() {
  const rows = useLiveQuery(() => loadUsageRows(), []);
  const u = tChat.usageMonths;
  if (!rows) return null;
  const months = cloudByMonth(rows);
  const int = numberFormat({ maximumFractionDigits: 0 });
  const usd = numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const monthName = dateTimeFormat({ month: 'long', year: 'numeric' });
  return (
    <section
      className={styles.modules}
      aria-labelledby="chat-usage-months"
      data-testid="chat-usage-months"
    >
      <h3 id="chat-usage-months" className={styles.usageTitle}>
        {u.title}
      </h3>
      <p className={styles.usage}>{u.hint}</p>
      {months.length === 0 ? (
        <p>{u.none}</p>
      ) : (
        <table className={styles.usageTable}>
          <thead>
            <tr>
              <th scope="col">{u.month}</th>
              <th scope="col">{u.answers}</th>
              <th scope="col">{u.tokens}</th>
              <th scope="col">{u.cost}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => {
              const [y, mo] = m.month.split('-').map(Number);
              return (
                <tr key={m.month}>
                  <th scope="row">{monthName.format(new Date(y!, mo! - 1, 1))}</th>
                  <td>{int.format(m.answers)}</td>
                  <td>{u.inOut(int.format(m.inputTokens), int.format(m.outputTokens))}</td>
                  <td>{m.costUsd > 0 ? u.usd(usd.format(m.costUsd)) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, SectionTitle } from '@/ui';
import { passportText, type Fact } from '../system';
import styles from './Facts.module.css';
import { tDevice } from '@/strings.device';

/** Facts in groups of one term: a fact without a label joins the group of the labelled one before it. */
const groups = (facts: readonly Fact[]): Fact[][] =>
  facts.reduce<Fact[][]>((out, f) => {
    if (f.label || out.length === 0) out.push([f]);
    else out[out.length - 1]!.push(f);
    return out;
  }, []);

/** The hardware passport: facts as a list and one button that copies them as plain text (no secret, so a plain copy). */
export function PassportSection({ facts }: { facts: Fact[] }) {
  const p = tDevice.passport;
  const copy = () =>
    void getPlatform()
      .clipboard.writeText(passportText(p.textTitle, facts))
      .then(() => useUiStore.getState().toast(p.copied))
      .catch(() => undefined);
  return (
    <section
      className={styles.section}
      aria-labelledby="device-passport"
      data-testid="device-passport"
    >
      <div className={styles.head}>
        <SectionTitle id="device-passport">{p.title}</SectionTitle>
        <Button variant="secondary" onClick={copy} data-testid="device-passport-copy">
          <Icon name="copy" size={16} />
          {p.copy}
        </Button>
      </div>
      <div className={styles.card}>
        <dl className={styles.facts}>
          {groups(facts).map((g) => (
            <div key={g[0]!.id} className={styles.fact}>
              {/* A fact without a label (second graphics card, second screen) is another value of the term above. */}
              {g[0]!.label ? <dt>{g[0]!.label}</dt> : null}
              {g.map((f) => (
                <dd key={f.id}>{f.value}</dd>
              ))}
            </div>
          ))}
        </dl>
        <p className={styles.muted}>{p.hint}</p>
      </div>
    </section>
  );
}

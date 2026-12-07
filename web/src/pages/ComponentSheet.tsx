/** Dev-Preview / E2E only: every shared component on one page (axe audit and screenshot target). */
import { useState } from 'react';
import { t } from '@/strings';
import { tDev } from '@/strings.dev';
import { dateTimeFormat } from '@/core/i18n/format';
import { useUiStore } from '@/stores/ui';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Chip,
  Chips,
  DateField,
  DayDots,
  Dialog,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  LeadPlate,
  MetaChips,
  PageHeader,
  Progress,
  Segmented,
  SelectField,
  SelectionBar,
  SkeletonRows,
  StepDots,
  Switch,
  Tabs,
  TextArea,
  TextField,
  useDraft,
  useSelection,
} from '@/ui';
import { ChartSheet } from './ChartSheet';
import styles from './ComponentSheet.module.css';

const c = tDev.components;
const p = c.rowPieces;
/** Short day names of one fixed week (Monday 2026-12-07), from the app's format. */
const weekMarks = (): string[] => {
  const f = dateTimeFormat({ weekday: 'short' });
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(2026, 11, 7 + i)).replace('.', ''));
};
const ROWS = [
  { id: 'a', title: c.rowOne, meta: c.rowOneMeta },
  { id: 'b', title: c.rowTwo, meta: c.rowTwoMeta },
  { id: 'c', title: c.rowThree, meta: c.rowThreeMeta },
];

export default function ComponentSheet() {
  const toast = useUiStore((s) => s.toast);
  const [view, setView] = useState<'month' | 'week'>('month');
  const [chip, setChip] = useState('all');
  const [tab, setTab] = useState('a');
  const [on, setOn] = useState(true);
  const [open, setOpen] = useState(false);
  const [draft, setDraft, clearDraft] = useDraft('component-sheet', { name: '' });
  const selection = useSelection(ROWS.map((r) => r.id));

  return (
    <div className={styles.sheet}>
      <PageHeader title={c.title} />
      <p className={styles.intro}>{c.intro}</p>

      <section className={styles.section} aria-labelledby="cs-buttons">
        <h2 id="cs-buttons">{c.buttons}</h2>
        <div className={styles.cluster}>
          <Button variant="primary">{c.primary}</Button>
          <Button>{c.secondary}</Button>
          <Button variant="ghost">{c.quiet}</Button>
          <Button variant="danger">{c.danger}</Button>
          <Button variant="quietDanger">{c.quietDanger}</Button>
          <Button size="sm">{c.small}</Button>
          <Button disabled>{c.disabled}</Button>
          <IconButton label={c.iconButton}>
            <Icon name="edit" />
          </IconButton>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="cs-fields">
        <h2 id="cs-fields">{c.fields}</h2>
        <div className={styles.grid}>
          <TextField label={c.name} hint={c.nameHint} defaultValue="Anna" />
          <TextField label={c.name} error={c.nameError} defaultValue="" />
          <SelectField label={c.account} defaultValue="giro">
            <option value="giro">{c.accountOne}</option>
            <option value="spar">{c.accountTwo}</option>
          </SelectField>
          <DateField label={c.due} defaultValue="2026-10-05" />
          <TextArea label={c.note} />
          <div>
            <Checkbox label={c.checkbox} defaultChecked />
            <Switch label={c.switchLabel} checked={on} onChange={setOn} />
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="cs-choices">
        <h2 id="cs-choices">{c.choices}</h2>
        <div className={styles.cluster}>
          <Segmented
            label={c.view}
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: c.month },
              { value: 'week', label: c.week },
            ]}
          />
          <Chips label={c.choices}>
            {(
              [
                ['all', c.chipOne],
                ['open', c.chipTwo],
                ['paid', c.chipThree],
              ] as const
            ).map(([id, label]) => (
              <Chip key={id} label={label} selected={chip === id} onClick={() => setChip(id)} />
            ))}
          </Chips>
        </div>
        <h3>{c.tabs}</h3>
        <Tabs
          label={c.tabsLabel}
          onSelect={setTab}
          items={[
            { id: 'a', label: c.tabA, active: tab === 'a' },
            { id: 'b', label: c.tabB, active: tab === 'b' },
            { id: 'c', label: c.tabC, active: tab === 'c' },
          ]}
        />
      </section>

      <section className={styles.section} aria-labelledby="cs-cards">
        <h2 id="cs-cards">{c.cards}</h2>
        <Card title={c.cardTitle}>{c.cardBody}</Card>
      </section>

      <section className={styles.section} aria-labelledby="cs-rows">
        <h2 id="cs-rows">{c.rows}</h2>
        <SelectionBar count={selection.count} onCancel={selection.clear}>
          <Button size="sm">{c.selectionActions}</Button>
        </SelectionBar>
        <ItemList label={c.rowsLabel}>
          {ROWS.map((r, i) => (
            <ItemRow
              key={r.id}
              title={r.title}
              meta={r.meta}
              onOpen={() => undefined}
              end={<strong>{c.amount}</strong>}
              selectable
              selected={selection.isSelected(r.id)}
              onSelectChange={(_, extend) => selection.toggle(r.id, extend)}
              done={i === 2}
              onSwipeRight={() => toast(c.toastMessage)}
              swipeRightLabel={c.swipeDone}
              onSwipeLeft={() => toast(c.toastMessage)}
              swipeLeftLabel={c.swipeLater}
              actions={
                <IconButton label={c.delete}>
                  <Icon name="trash" />
                </IconButton>
              }
            />
          ))}
        </ItemList>
      </section>

      <section className={styles.section} aria-labelledby="cs-row-pieces" data-testid="row-pieces">
        <h2 id="cs-row-pieces">{p.title}</h2>
        <p className={styles.intro}>{p.hint}</p>
        <h3>{p.plates}</h3>
        <div className={styles.cluster}>
          <span className={styles.labelled}>
            <LeadPlate icon="repeat" hue="teal" />
            {p.plateIcon}
          </span>
          <span className={styles.labelled}>
            <LeadPlate name={p.rowTwo} hue="orchid" />
            {p.plateInitials}
          </span>
          <span className={styles.labelled}>
            <LeadPlate picture="/pwa-192.png" name="Nemo" hue="ocean" />
            {p.platePicture}
          </span>
          <span className={styles.labelled}>
            <LeadPlate icon="piggy" ring={64} hue="fern" label={p.plateRingLabel} />
            {p.plateRing}
          </span>
        </div>
        {/* A module page sets the hue; here the third row's dots take indigo like its plate. */}
        <div data-hue="indigo">
          <ItemList label={p.rowsLabel}>
            <ItemRow
              title={p.rowOne}
              lead={<LeadPlate icon="repeat" hue="teal" />}
              meta={
                <MetaChips
                  items={[
                    { icon: 'calendar', label: p.rowOneDate },
                    { icon: 'repeat', label: p.rowOneCycle },
                    { icon: 'wallet', label: p.rowOneAccount },
                    { icon: 'users', label: p.rowOneNote },
                  ]}
                  state={<Badge tone="warning">{p.rowOneState}</Badge>}
                />
              }
              end={<strong>{p.rowOneAmount}</strong>}
              onOpen={() => undefined}
            />
            <ItemRow
              title={p.rowTwo}
              lead={<LeadPlate name={p.rowTwo} hue="orchid" ring={80} />}
              meta={
                <MetaChips
                  items={[
                    { icon: 'cake', label: p.rowTwoDate },
                    { icon: 'gift', label: p.rowTwoGifts },
                  ]}
                />
              }
              onOpen={() => undefined}
            />
            <ItemRow
              title={p.rowThree}
              lead={<LeadPlate icon="sunrise" hue="indigo" />}
              meta={
                <span className={styles.labelled}>
                  <MetaChips items={[{ icon: 'sun', label: p.rowThreeTime }]} />
                  <StepDots steps={['done', 'done', 'part', 'open', 'open']} />
                </span>
              }
              onOpen={() => undefined}
            />
          </ItemList>
        </div>
        <h3>{p.steps}</h3>
        <div className={styles.cluster} data-hue="orchid">
          <StepDots steps={['done', 'part', 'open']} name={p.stepsName} />
          <StepDots steps={['done', 'done', 'rest', 'open']} />
        </div>
        <h3>{p.days}</h3>
        <div className={styles.cluster} data-hue="fern">
          <DayDots
            days={['done', 'done', 'part', 'rest', 'done', 'open', 'open']}
            marks={weekMarks()}
            name={p.daysName}
          />
          <DayDots days={['done', 'part', 'open', 'rest']} />
        </div>
        <p className={styles.intro}>{p.legend}</p>
      </section>

      <section className={styles.section} aria-labelledby="cs-badges">
        <h2 id="cs-badges">{c.badges}</h2>
        <div className={styles.cluster}>
          <Badge tone="accent">{c.badgeEvent}</Badge>
          <Badge>{c.badgeReminder}</Badge>
          <Badge tone="danger">{c.badgeOverdue}</Badge>
          <Badge tone="success">{c.badgePaid}</Badge>
          <Badge tone="warning">{c.badgeExpiring}</Badge>
          <Badge tone="info">{c.badgeInfo}</Badge>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="cs-states">
        <h2 id="cs-states">{c.states}</h2>
        <Progress value={64} max={100} label={c.progressLabel} />
        <SkeletonRows />
        <EmptyState title={c.empty}>
          <Button variant="primary">{c.emptyAction}</Button>
        </EmptyState>
        <ErrorState title={c.error} onRetry={() => undefined} />
      </section>

      <section className={styles.section} aria-labelledby="cs-feedback">
        <h2 id="cs-feedback">{c.feedback}</h2>
        <div className={styles.cluster}>
          <Button onClick={() => toast(c.toastMessage)}>{c.toast}</Button>
          <Button
            onClick={() =>
              toast(c.toastMessage, { label: t.ui.undo, run: () => toast(c.toastUndone) })
            }
          >
            {c.toastUndo}
          </Button>
          <Button onClick={() => setOpen(true)}>{c.openDialog}</Button>
        </div>
        <p className={styles.intro}>{c.dialogHint}</p>
      </section>

      <ChartSheet />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={c.dialogTitle}
        dirty={draft.name.length > 0}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t.actions.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                clearDraft();
                setDraft({ name: '' });
                setOpen(false);
              }}
            >
              {c.save}
            </Button>
          </>
        }
      >
        <TextField
          label={c.name}
          data-autofocus
          value={draft.name}
          onChange={(e) => setDraft({ name: e.target.value })}
        />
      </Dialog>
    </div>
  );
}

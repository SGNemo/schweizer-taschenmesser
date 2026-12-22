/** The page's head: its action and ⋯, and the figure – or the shown topic in its place. */
import { PageAction, PageHeader } from '@/ui';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import type { BoardRoom } from './useBoardRoom';

export function PlannerHead({ c }: { c: BoardRoom }) {
  const {
    head,
    pageMenuButton,
    phone,
    roomStart,
    showAll,
    startCapture,
    topicCount,
    topics,
    typing,
  } = c;
  return (
    <>
      <PageHeader title={tPlanner.title}>
        {/* While today's room offers „Anfangen“/„Los“, that is the view's one filled step and this steps back. */}
        <PageAction
          short={tPlanner.add.short}
          onClick={startCapture}
          variant={roomStart || typing ? 'secondary' : 'primary'}
          testId="planner-head-add"
        >
          {tPlanner.add.headAction}
        </PageAction>
        {phone ? null : pageMenuButton}
      </PageHeader>
      {/* U01: the figure has no caps label, the frame's placeholder for a `kennzahl` head has one. Until the board is
          read – and while no day holds a thing – the page holds the row itself, in the figure's own shape, unseen, so
          the head keeps its height. */}
      <HeroSlot area="figure">
        {topics.filter ? (
          // T4: the topic in place of the figure, how many of its things lie in the plan, „Alles zeigen“.
          // Its own block, not the figure: a topic name is cut after one line (the figure's number never is); the
          // full name stays its accessible name. On the phone „Alles zeigen“ stands on its own line under the head.
          <div className={styles.topicHead} data-testid="planner-topic-head">
            <span className={styles.topicHeadText}>
              <span
                className={styles.topicHeadName}
                data-testid="planner-head"
                title={tPlanner.topic.headTitle(topics.filter.title)}
              >
                {tPlanner.topic.headTitle(topics.filter.title)}
              </span>
              <span className={styles.topicHeadCount}>{tPlanner.topic.headCount(topicCount)}</span>
            </span>
            {phone ? null : showAll}
          </div>
        ) : head ? (
          <HeroFigure
            value={head.value}
            unit={head.unit}
            detail={head.detail}
            type="sans"
            testId="planner-head"
          />
        ) : (
          <div className={styles.headPending} aria-hidden="true" data-testid="planner-head-pending">
            <HeroFigure value={' '} detail={' '} type="sans" />
          </div>
        )}
      </HeroSlot>
    </>
  );
}

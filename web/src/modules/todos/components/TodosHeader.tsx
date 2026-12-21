import { tTodos } from '@/strings.todos';
import { Icon, PageAction, PageHeader, RowMenu, Tabs, type RowMenuItem } from '@/ui';
import { PAGE_VIEWS, type PageView } from '../pageViews';

interface Props {
  pageView: PageView;
  onView: (view: PageView) => void;
  /** While nothing is there the empty state owns the filled button of the view. */
  isEmpty: boolean;
  canAdd: boolean;
  onAdd: () => void;
  menu: RowMenuItem[];
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
}

/** The page head: the views as tabs, „Neue Aufgabe“ and the "⋯" menu. */
export function TodosHeader({
  pageView,
  onView,
  isEmpty,
  canAdd,
  onAdd,
  menu,
  menuOpen,
  onMenuOpenChange,
}: Props) {
  return (
    <PageHeader
      title={tTodos.title}
      views={
        <Tabs
          label={tTodos.views.label}
          value={pageView}
          options={PAGE_VIEWS.map((v) => ({
            value: v,
            label: v === 'list' ? tTodos.views.all : tTodos.views[v],
          }))}
          onChange={onView}
        />
      }
      besideContent
    >
      {/* While nothing is there the empty state owns the filled button of the view. */}
      <PageAction
        short={tTodos.addShort}
        variant={isEmpty ? 'secondary' : 'primary'}
        disabled={!canAdd}
        onClick={onAdd}
      >
        <Icon name="plus" size={18} />
        {tTodos.newTask}
      </PageAction>
      <RowMenu
        label={tTodos.moreOptions}
        open={menuOpen}
        onOpenChange={onMenuOpenChange}
        items={menu}
      />
    </PageHeader>
  );
}

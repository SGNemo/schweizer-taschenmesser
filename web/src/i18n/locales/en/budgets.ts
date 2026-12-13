import type { Strings } from '@/strings';
import type { BudgetsStrings } from '@/strings.budgets';

export const budgets: Strings['budgets'] & BudgetsStrings = {
  almostUsed: 'almost used up',
  ext: {
    period: {
      label: 'Period',
      month: 'Month',
      quarter: 'Quarter',
      year: 'Year',
      quarterLabel: (q: number, year: number) => `Q${q} ${year}`,
    },
    carry: {
      label: 'Carry the rest over to the next period',
      hint: 'What is left extends the next limit; what was overspent shrinks it (by one limit at most).',
      plus: (amount: string) => `incl. ${amount} carried over`,
      minus: (amount: string) => `less ${amount} carried over`,
    },
    warn: {
      label: 'Warn from (percent)',
      hint: 'Empty = default from the settings.',
      title: (name: string, percent: number) => `${name}: ${percent}% of the budget used`,
    },
    forecast: {
      over: (amount: string) => `At the pace so far: about ${amount} over the limit`,
    },
    history: {
      title: 'History',
      period: 'Period',
      spent: 'Spent',
      limit: 'Limit',
      bookings: 'View transactions',
    },
    head: {
      context: (over: number) => (over > 0 ? `Left · ${over} over` : 'Left · within limit'),
      ring: (n: number) => `Spending across ${n} budgets`,
    },
    goal: {
      rate: 'Planned rate per month',
      rateHint: 'Optional: with your rate you see when the goal is reached.',
      start: 'Saving since',
      startHint: 'Optional: with the start you see how much you put aside per month on average.',
      pace: (avg: string) => `So far you put aside ${avg} a month on average.`,
      paceReach: (date: string) => `At the pace so far you reach the goal in ${date}.`,
      plan: (rate: string, date: string) => `At ${rate} a month you reach the goal in ${date}.`,
      inTime: 'That fits the target date.',
      late: (months: number) =>
        months === 1
          ? 'That is 1 month after the target date.'
          : `That is ${months} months after the target date.`,
    },
    settings: {
      warnAtPercent: 'Warn from (percent of the limit)',
      warnAtPercentHelp:
        'From this share a limit shows “nearly used up”. Only what exceeds the limit turns red.',
      showForecast: 'Show the forecast to the end of the period',
      showForecastHelp:
        'One line per limit: where the spending ends up at the pace so far, including planned repeating bookings. From the 10th day on; before that the pace says nothing yet.',
      periodStart: 'Budget period',
      periodStartHelp:
        'From payday, limits, carry-over and forecast run from payday to payday – up to the same day as “Left to spend”. Without a monthly main income the calendar month applies.',
      periodStartMonth: 'Calendar month',
      periodStartPayday: 'From payday',
      range: (from: string, to: string) => `${from} to ${to}`,
    },
    charts: {
      more: 'Trend and breakdown',
      target: 'Limit',
      cardBar: (spent: string, limit: string, pct: number) => `${spent} of ${limit}, ${pct}%`,
      forecast: {
        line: (projected: string, limit: string) =>
          `Forecast for month end: ${projected} of ${limit}`,
        under: (amount: string) => `about ${amount} left over.`,
        over: (amount: string) => `about ${amount} over the monthly limit.`,
      },
      trend: 'The last 6 months',
      trendContext:
        'Spending in categories with a limit. Quarterly and yearly limits count pro rata per month.',
      spent: 'Spent',
      planned: 'Limit per month',
      donut: 'Where the money went',
      donutCentre: 'Spending',
      donutContext: (total: string, budgeted: string) =>
        `All spending this month: ${total} · ${budgeted} of it in categories with a limit`,
      donutEmpty: 'No spending this month yet.',
      uncategorised: 'No category',
      example: {
        title: 'Example: a month with three limits',
        caption:
          'This is what it looks like once there are limits: spent and planned per category.',
        food: 'Groceries',
        leisure: 'Leisure',
        transport: 'Getting around',
      },
      widgetTrend: 'Spending with a limit, last 6 months',
      settings: {
        showCharts: 'Show charts below the limits',
        showChartsHelp:
          'The last 6 months and where the money went. Off: the cards with their bars only.',
      },
    },
  },
  saving: {
    goal: {
      lies: (account: string) => `Kept in: ${account}`,
      liesCounting: (account: string) => `Kept in: ${account} (not counted as left to spend)`,
      whereAsk: 'Where is the money?',
      whereHint: 'Until then, Nemo sets nothing aside for it.',
      whereElsewhere: 'Somewhere else',
      whereField: 'Where is the money?',
      progress: (saved: string, target: string) => `${saved} of ${target}`,
      plan: (rate: string, month: string) => `${rate} a month · reached in ${month}`,
      planYear: (rate: string, month: string, year: string) =>
        `${rate} a month · reached in ${month} ${year}`,
      planThisMonth: (rate: string) => `${rate} a month · reached this month`,
      noRate: 'no fixed amount',
      withdraw: 'Take some out',
      withdrawn: 'Taken out of the pot',
      reached: (target: string, goal: string) => `Made it. ${target} for ${goal}.`,
      reachedGroup: 'Reached',
      empty: 'No savings goal yet. One is enough.',
      emptyAction: 'Add goal',
      more: (goal: string) => `${goal}: more actions`,
    },
    deposit: {
      open: 'Put some in',
      goal: 'Goal',
      transfer: (from: string, to: string) => `Also record as a transfer (${from} → ${to})`,
      transferSr: (from: string, to: string) => `Also record as a transfer, from ${from} to ${to}`,
      save: 'Put in',
      toast: (amount: string, goal: string) => `${amount} added to ${goal}`,
    },
    propose: {
      ask: (income: string, amount: string, goal: string) =>
        `${income} is in. Set aside ${amount} for ${goal}?`,
      attention: (income: string, goal: string) =>
        `${income} is in. Set something aside for ${goal}?`,
      askHidden: (income: string, goal: string) =>
        `${income} is in. Set something aside for ${goal}?`,
      yes: 'Set aside',
      other: 'Different amount',
      no: 'Not this month',
      done: (amount: string, goal: string) => `${amount} set aside for ${goal}.`,
    },
    rest: {
      ask: (amount: string) => `${amount} left since the last money came in. Put it in a goal?`,
      to: (goal: string) => `For ${goal}`,
      leave: 'Leave it',
    },
    settings: {
      propose: (income: string) => `Saving prompt when ${income} is in`,
      proposeHint: (income: string) =>
        `At most once a month, when ${income} is in, a suggestion for a goal. "Not this month" is answer enough.`,
      rest: "Offer what's left since the last money came in",
      restHint:
        "When the next money comes in, asks whether what's left should go into a goal. Only on the device that recorded it.",
    },
  },
  meta: {
    name: 'Budgets',
    description:
      'Spending limits per category (from Finances) and savings goals with deposits and progress.',
    route: 'Budgets',
    widget: 'Budgets',
    quickAdd: 'Savings goal',
  },
  title: 'Budgets',
  tabs: 'Section',
  tabBudgets: 'Limits',
  listBudgets: 'Limits',
  limitTooHigh: (max: string) => `The limit can be ${max} at most.`,
  tabGoals: 'Savings goals',
  addBudget: 'Add limit',
  editBudget: 'Edit limit',
  addGoal: 'Add savings goal',
  editGoal: 'Edit savings goal',
  category: 'Category',
  unknownCategory: 'Deleted category',
  limit: { month: 'Limit per month', quarter: 'Limit per quarter', year: 'Limit per year' },
  needFinance: 'Budgets need the “Finances” module.',
  needFinanceHint: 'Turn it on in the module library – the expenses per category come from there.',
  month: 'Month',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  emptyBudgets: 'No limits yet. Set how much you want to spend in a category.',
  emptyGoals: 'No savings goals yet.',
  emptyBudgetAction: 'Add your first limit',
  emptyGoalAction: 'Add your first savings goal',
  spentOf: (spent: string, limit: string) => `${spent} of ${limit}`,
  left: (amount: string) => `${amount} left`,
  over: (amount: string) => `${amount} over`,
  goalName: 'What are you saving for?',
  target: 'Target amount',
  deadline: 'By (optional)',
  until: (date: string) => `by ${date}`,
  remaining: 'Still to go',
  reached: 'Reached',
  perMonth: (amount: string) => `Until the deadline: put aside ${amount} per month`,
  deposit: 'Deposit',
  depositTitle: (name: string) => `Deposit: ${name}`,
  depositIn: 'Deposit',
  depositOut: 'Withdrawal',
  kind: 'Type',
  history: 'History',
  historyTitle: (name: string) => `History: ${name}`,
  noDeposits: 'No deposits yet.',
  widgetEmpty: 'Nothing to watch.',
};

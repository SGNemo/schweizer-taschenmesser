import type { Strings } from '@/strings';
import type { PeopleStrings } from '@/strings.people';

export const people: Strings['people'] & PeopleStrings = {
  turnsAge: (name: string, age: number) => `${name} turns ${age}`,
  birthdayOf: (name: string) => `Birthday: ${name}`,
  planTitle: (name: string) => `Gift for ${name}`,
  planAction: 'Go to person',
  meta: {
    name: 'People',
    description:
      'Never forget a birthday again and collect gifts per person: yearly in the calendar, with age, reminder and gift ideas with price, link and status.',
    route: 'People',
    widget: 'Upcoming birthdays',
    quickAdd: 'Person',
    settings: {
      remindDaysBefore: 'Reminder before the birthday (days)',
      remindDaysBeforeHelp: '0 = on the birthday itself',
      remindTime: 'Reminder time',
      remindTimeHelp: 'Format HH:mm',
      showInPlan: 'Show in the plan',
      showInPlanHelp:
        'Gifts with a date appear in the planner as “Gift for <name>” (20 min, by the occasion) – without saying what it is. Only with the planner on.',
    },
  },
  detailLabel: 'Person in detail',
  emptyAction: 'Add your first person',
  title: 'People',
  add: 'Add person',
  edit: 'Edit person',
  name: 'Name',
  hasBirthday: 'Add birthday',
  birthdayDate: 'Date of birth',
  yearUnknown: 'Year of birth unknown',
  noBirthday: 'No birthday',
  invalidDate: 'Please enter a valid date.',
  tags: 'Tags (comma-separated)',
  note: 'Note (optional)',
  turns: (age: number) => `turns ${age}`,
  headLabel: 'Next birthday',
  yearsUnit: (age: number) => (age === 1 ? 'year' : 'years'),
  daysUnit: (days: number) => (days === 1 ? 'day' : 'days'),
  today: 'Today',
  inDays: (n: number) => (n === 1 ? 'In 1 day' : `In ${n} days`),
  congratulate: (name: string) => `Wish ${name} happy birthday on WhatsApp`,
  wish: (name: string) => `Happy birthday, ${name}! 🎂`,
  invalidExtra: 'Please enter the budget as an amount and the lead time as whole days.',
  phone: 'Phone (optional)',
  email: 'Email (optional)',
  remindOwn: 'Reminder for this person (days before)',
  remindOwnHint: 'Leave empty to use the module setting.',
  budget: 'Gift budget (optional)',
  inbox: {
    title: 'Ideas from your bookmarks',
    hint: 'You marked these links as gift ideas. Choose who to take them for.',
    take: (name: string) => `Take for ${name}`,
    dismiss: 'Dismiss',
  },
  wishSubject: 'Happy birthday',
  budgetLine: (budget: string, amount: string, over: boolean) =>
    over ? `Budget ${budget}, ${amount} over` : `Budget ${budget}, ${amount} left`,
  congratsVia: { whatsapp: 'WhatsApp', tel: 'Call', mail: 'Email' } as Record<string, string>,
  search: 'Search people',
  empty:
    'Birthdays and gift ideas for the people who matter to you live here – add the first person.',
  emptyFiltered: 'Nothing found.',
  back: 'All people',
  deleted: 'Person deleted.',
  giftsHeading: 'Gifts',
  viewLabel: 'View',
  viewPeople: 'Birthdays',
  viewGifts: 'Open gifts',
  giftsNoneOpen: 'No open gift ideas. All given.',
  giftGiven: 'Marked as given.',
  giftBought: 'Marked as bought.',
  giftStepAria: (what: string, step: string) =>
    step === 'bought' ? `Mark “${what}” as bought` : `Mark “${what}” as given`,
  giftsNoOccasion: 'No occasion',
  giftsFor: (name: string) => `Gifts for ${name}`,
  budgetBarLabel: (name: string) => `Gift budget for ${name}`,
  reachLabel: (name: string) => `Reach ${name}`,
  tile: {
    giftState: (ideas: number, bought: number) =>
      [
        ideas > 0 ? (ideas === 1 ? '1 idea' : `${ideas} ideas`) : '',
        bought > 0 ? `${bought} bought` : '',
      ]
        .filter(Boolean)
        .join(' · '),
  },
  stage: {
    label: 'Birthdays through the year',
    week: (n: number) =>
      n === 0
        ? 'No birthdays this week'
        : n === 1
          ? '1 birthday this week'
          : `${n} birthdays this week`,
    soon: (n: number) => (n === 1 ? '1 in the next 30 days' : `${n} in the next 30 days`),
    month: (month: string, n: number) =>
      n === 0
        ? `${month}: no birthdays`
        : n === 1
          ? `${month}: 1 birthday`
          : `${month}: ${n} birthdays`,
  },
  giftsEmpty: 'No gift ideas for this person yet.',
  addGift: 'Add gift idea',
  editGift: 'Edit gift idea',
  gift: {
    what: 'Idea',
    occasion: 'Occasion (optional)',
    date: 'Date of the occasion (optional)',
    price: 'Price in € (optional)',
    badPrice: (sample: string) => `Please enter an amount like ${sample}.`,
    url: 'Link (optional)',
    note: 'Note (optional)',
    status: 'Status',
    statuses: { idea: 'Idea', bought: 'Bought', given: 'Given' } as Record<string, string>,
    openLink: 'Open link',
    total: (n: number, sum: string) =>
      n === 1 ? `1 gift bought or given for ${sum}` : `${n} gifts bought or given for ${sum}`,
  },
  calendarGift: (who: string, what: string) => `Gift for ${who}: ${what}`,
  widgetEmpty: 'No people yet.',
  widgetSummary: (n: number) => (n === 1 ? '1 gift open' : `${n} gifts open`),
  widgetSoon: (n: number) => (n === 1 ? '1 birthday in 30 days' : `${n} birthdays in 30 days`),
};

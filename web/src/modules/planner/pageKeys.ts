/**
 * The planner page's device-local `_meta` keys (never synced, never a planner table). Kept apart from the page so the
 * write spy (`__tests__/metaSpy.ts`) can name them without loading the page.
 */

/** The Monday of the week whose „Woche prüfen“ line was clicked away. */
export const WEEK_CHECK_KEY = 'planner.weekCheck.dismissed';

/**
 * No longer written (planner day room, package 1a: the overview's day is `&at=` in the URL); a value stored by an
 * older version is left alone and never read.
 */
export const DAY_KEY = 'planner.hub.day';

/** „Danach“ open or folded in the overview's day sheet, per form of the page (desktop / phone). */
export const THEN_WIDE_KEY = 'planner.hub.then.wide';
export const THEN_NARROW_KEY = 'planner.hub.then.narrow';

/** `?new=1` filled from outside (the clock's meeting planner): read from the URL, so every value is checked. */
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The filled parts of `?new=1`: a start and end time (`HH:mm`, the end after the start) and a title of ≤ 200 chars. */
export function newDraftParams(params: URLSearchParams): {
  startTime?: string;
  endTime?: string;
  title?: string;
} {
  const time = params.get('time') ?? '';
  const end = params.get('end') ?? '';
  const title = (params.get('title') ?? '').trim().slice(0, 200);
  if (!TIME_RE.test(time)) return title ? { title } : {};
  return {
    startTime: time,
    ...(TIME_RE.test(end) && end > time ? { endTime: end } : {}),
    ...(title ? { title } : {}),
  };
}

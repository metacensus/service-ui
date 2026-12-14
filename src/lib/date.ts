/** Every date the app shows: the browser's locale and local time zone. */
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const dayTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** An ISO timestamp as a date, e.g. "Dec 13, 2026". */
export const formatDate = (iso: string): string => day.format(new Date(iso));

/** An ISO timestamp as a date and time, e.g. "Dec 13, 2026, 9:35 PM". */
export const formatDateTime = (iso: string): string => dayTime.format(new Date(iso));

const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const dayTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export const formatDate = (iso: string): string => day.format(new Date(iso));

export const formatDateTime = (iso: string): string => dayTime.format(new Date(iso));

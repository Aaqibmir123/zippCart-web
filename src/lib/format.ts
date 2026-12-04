const currency = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const money = (amount: number) => `\u20b9${currency.format(amount)}`;

export function dateTime(value?: string | Date | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(+date) ? "Not recorded" : timestamp.format(date);
}

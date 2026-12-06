// All dates are 'YYYY-MM-DD' strings in the server's local time.
const pad = (n) => String(n).padStart(2, '0');
const toDateString = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s) => new Date(`${s}T00:00:00Z`);

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function addDays(date, days) {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateString(d);
}

function dateRange(from, to) {
  const dates = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  return dates;
}

const weekday = (date) => parse(date).getUTCDay(); // 0 = Sunday

module.exports = { today, addDays, dateRange, weekday };

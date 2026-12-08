export function kzDateKey(timestamp = Date.now()) {
  const date = new Date(timestamp + 5 * 60 * 60 * 1000);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const MONTHS_KK = ['қаңтар','ақпан','наурыз','сәуір','мамыр','маусым','шілде','тамыз','қыркүйек','қазан','қараша','желтоқсан'];

export function formatKzDateKey(key, { includeYear = false } = {}) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''));
  if (!match) return 'Күн көрсетілмеген';
  const [, year, month, day] = match;
  const valid = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (valid.toISOString().slice(0, 10) !== key) return 'Күн көрсетілмеген';
  return `${Number(day)} ${MONTHS_KK[Number(month) - 1]}${includeYear ? ` ${year}` : ''}`;
}

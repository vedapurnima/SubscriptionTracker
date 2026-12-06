export const categoryPalette = {
  Entertainment: '#ee9876',
  Music: '#9c83d6',
  Software: '#6f9d8a',
  Productivity: '#d1ae62',
  Storage: '#6a9fca',
  'Cloud Storage': '#6a9fca',
  'AI Tools': '#7d9bc2',
  Education: '#82aeb0',
  Other: '#9ca3a0',
};

export const supportedCurrencies = ['INR', 'USD'];

export const normalizeCurrency = (currency) => {
  const normalizedCurrency = String(currency || 'INR').toUpperCase();
  return supportedCurrencies.includes(normalizedCurrency) ? normalizedCurrency : 'INR';
};

export const money = (amount, currency = 'INR') => {
  const normalizedCurrency = normalizeCurrency(currency);
  return new Intl.NumberFormat(normalizedCurrency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency: normalizedCurrency,
    maximumFractionDigits: 2,
  }).format(amount || 0);
};

export const currencyTotals = (items, amountFor = (item) => item.amount) =>
  items.reduce((totals, item) => {
    const currency = normalizeCurrency(item.currency);
    totals[currency] = (totals[currency] || 0) + amountFor(item);
    return totals;
  }, {});

export const currenciesIn = (items) =>
  supportedCurrencies.filter((currency) =>
    items.some((item) => normalizeCurrency(item.currency) === currency),
  );

export const cycleMonths = {
  Monthly: 1,
  Quarterly: 3,
  'Half-yearly': 6,
  Yearly: 12,
};

export const isActive = (item) => item?.status === 'Active';

export const monthlyCost = (item) => {
  if (item.cycle === 'Weekly') return item.amount * (52 / 12);
  return item.amount / (cycleMonths[item.cycle] || 1);
};

export const annualCost = (item) => monthlyCost(item) * 12;

const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

export const addCycle = (startDate, cycle) => {
  const date = parseDate(startDate);
  if (!date) return '';
  if (cycle === 'Weekly') {
    date.setUTCDate(date.getUTCDate() + 7);
    return formatDate(date);
  }
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + (cycleMonths[cycle] || 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return formatDate(date);
};

export const nextRenewalDate = (item, today = new Date()) => {
  let date = parseDate(item.nextDate);
  if (!date) return '';
  const todayDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  while (date < todayDate) date = parseDate(addCycle(formatDate(date), item.cycle));
  return formatDate(date);
};

export const renewalDatesInMonth = (items, year, month) => {
  const events = [];
  items.filter(isActive).forEach((item) => {
    let date = parseDate(item.nextDate);
    if (!date) return;
    const end = new Date(Date.UTC(year, month + 1, 0));
    while (date <= end) {
      if (date.getUTCFullYear() === year && date.getUTCMonth() === month) {
        events.push({ ...item, renewalDate: formatDate(date), estimated: true });
      }
      date = parseDate(addCycle(formatDate(date), item.cycle));
    }
  });
  return events;
};

export const normalizedServiceName = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const duplicateGroups = (items) => {
  const groups = items.filter(isActive).reduce((result, item) => {
    const key = normalizedServiceName(item.name);
    if (key) (result[key] ||= []).push(item);
    return result;
  }, {});
  return Object.values(groups).filter((group) => group.length > 1);
};

export const reviewSuggestions = (items, today = new Date(), thresholdDays = 60) => {
  const todayDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return items.filter((item) => {
    if (!isActive(item)) return false;
    const reviewed = parseDate(item.lastReviewed);
    return !reviewed || (todayDate - reviewed.getTime()) / 86400000 > thresholdDays;
  });
};

export const daysUntil = (date) => {
  if (!date) return Number.POSITIVE_INFINITY;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${date}T00:00:00`);
  return Math.ceil((target - today) / 86400000);
};

export const dateLabel = (date) => {
  if (!date) return 'No date';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    new Date(`${date}T00:00:00`),
  );
};

export const addBillingCycle = (startDate, cycle) => {
  return addCycle(startDate, cycle);
};

const SUPPORTED_CURRENCIES = {
  INR: { code: 'INR', symbol: '₹', label: 'Indian Rupee (INR)', rateToInr: 1 },
  USD: { code: 'USD', symbol: '$', label: 'US Dollar (USD)', rateToInr: 84 },
  AED: { code: 'AED', symbol: 'AED ', label: 'UAE Dirham (AED)', rateToInr: 22.9 },
  EUR: { code: 'EUR', symbol: '€', label: 'Euro (EUR)', rateToInr: 91 },
};

const convertCurrency = (amount, from = 'INR', to = 'INR', customRateToInr = null) => {
  const num = Number(amount) || 0;
  const f = SUPPORTED_CURRENCIES[String(from).toUpperCase()] || SUPPORTED_CURRENCIES.INR;
  const t = SUPPORTED_CURRENCIES[String(to).toUpperCase()] || SUPPORTED_CURRENCIES.INR;
  const inr = from === 'INR' ? num : num * (Number(customRateToInr) > 0 ? Number(customRateToInr) : f.rateToInr);
  const converted = to === 'INR' ? inr : inr / t.rateToInr;
  return Math.round(converted * 100) / 100;
};

const formatCurrency = (amount, currency = 'INR') => {
  const meta = SUPPORTED_CURRENCIES[String(currency).toUpperCase()] || SUPPORTED_CURRENCIES.INR;
  const locale = meta.code === 'INR' ? 'en-IN' : 'en-US';
  return `${meta.symbol}${Number(amount || 0).toLocaleString(locale, { maximumFractionDigits: 2 })}`;
};

module.exports = { SUPPORTED_CURRENCIES, convertCurrency, formatCurrency };

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Download, Lightbulb, Sparkles, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  annualCost,
  categoryPalette,
  currenciesIn,
  currencyTotals,
  duplicateGroups,
  money,
  monthlyCost,
  normalizeCurrency,
  reviewSuggestions,
} from '../data';
import {
  CurrencyTotals,
  EmptyState,
  PageHeading,
  PanelHeading,
  ServiceMark,
} from '../components/ui';
import { activeOnly } from './shared';

export function AnalyticsPage({ subscriptions, spendingTrend }) {
  const active = activeOnly(subscriptions);
  const availableCurrencies = currenciesIn(subscriptions);
  const [selectedCurrency, setSelectedCurrency] = useState('INR');
  const chartCurrency = availableCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : availableCurrencies[0] || 'INR';
  const currencyActive = active.filter(
    (item) => normalizeCurrency(item.currency) === chartCurrency,
  );
  const monthlyTotals = currencyTotals(active, monthlyCost);
  const annualTotals = currencyTotals(active, annualCost);
  const monthly = monthlyTotals[chartCurrency] || 0;
  const reviews = reviewSuggestions(active);
  const potentialSavings = currencyTotals(reviews, annualCost);
  const categories = Object.entries(
    currencyActive.reduce((obj, item) => {
      obj[item.category] = (obj[item.category] || 0) + monthlyCost(item);
      return obj;
    }, {}),
  )
    .map(([name, value]) => ({ name, value, fill: categoryPalette[name] || categoryPalette.Other }))
    .sort((a, b) => b.value - a.value);
  const expensive = [...currencyActive].sort((a, b) => monthlyCost(b) - monthlyCost(a)).slice(0, 5);
  const topShare =
    categories[0]?.value && monthly ? Math.round((categories[0].value / monthly) * 100) : 0;
  const duplicates = duplicateGroups(active);
  return (
    <>
      <PageHeading
        eyebrow="YOUR MONEY, IN CONTEXT"
        title="Analytics"
        description="Understand where your recurring spend is heading."
        action={
          <button className="button button-secondary" onClick={() => window.print()}>
            <Download size={16} /> Export report
          </button>
        }
      />
      <div className="analytics-overview">
        <div>
          <span className="overview-label">Estimated yearly spend</span>
          <strong>
            <CurrencyTotals totals={annualTotals} className="stacked" />
          </strong>
          <small>Schedule estimate; not recorded payments</small>
        </div>
        <div>
          <span className="overview-label">Monthly average</span>
          <strong>
            <CurrencyTotals totals={monthlyTotals} className="stacked" />
          </strong>
          <small>
            {currencyActive.length} active {chartCurrency} plans included
          </small>
        </div>
        <div>
          <span className="overview-label">Largest category · {chartCurrency}</span>
          <strong>{categories[0]?.name || '—'}</strong>
          <small>{topShare}% of monthly spend</small>
        </div>
        <div className="analytics-mark">
          <TrendingUp size={21} />
          <span>
            Small recurring choices add up.
            <br />
            <b>Now you can see how.</b>
          </span>
        </div>
      </div>
      <div className="analytics-grid">
        <section className="panel trend-panel">
          <PanelHeading
            title="Spending trend"
            subtitle={`Monthly subscription spend · ${chartCurrency} · last 6 months`}
            action={
              availableCurrencies.length > 1 ? (
                <label className="currency-filter">
                  <span>Currency</span>
                  <select
                    value={chartCurrency}
                    onChange={(event) => setSelectedCurrency(event.target.value)}
                  >
                    {availableCurrencies.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="chart-unit">{chartCurrency} / month</span>
              )
            }
          />
          <div className="chart-wrap analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendingTrend} margin={{ left: -18, right: 8, top: 16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  tickFormatter={(value) => money(value, chartCurrency)}
                />
                <Tooltip
                  formatter={(value) => [money(value, chartCurrency), 'Spend']}
                  cursor={{ fill: 'var(--surface-soft)' }}
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    borderRadius: 12,
                    color: 'var(--text)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey={chartCurrency} radius={[5, 5, 0, 0]}>
                  {spendingTrend.map((row, i) => (
                    <Cell
                      key={row.month}
                      fill={i === spendingTrend.length - 1 ? '#648d79' : 'var(--chart-muted)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-summary">
            <span>
              <i className="legend-dot mint-dot" />
              This month
            </span>
            <b>
              {money(monthly, chartCurrency)} <small>from active plans</small>
            </b>
          </div>
        </section>
        <section className="panel analytics-category">
          <PanelHeading
            title="Category breakdown"
            subtitle={`Your monthly equivalent by category · ${chartCurrency}`}
          />
          {categories.length ? (
            <>
              <div className="analytics-donut">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categories}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="66%"
                      outerRadius="91%"
                      paddingAngle={4}
                      stroke="none"
                    >
                      {categories.map((item) => (
                        <Cell key={item.name} fill={item.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => money(value, chartCurrency)}
                      contentStyle={{
                        background: 'var(--surface)',
                        border: '1px solid var(--line)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <span>Total / month</span>
                  <strong>{money(monthly, chartCurrency)}</strong>
                </div>
              </div>
              <div className="analytics-category-list">
                {categories.map((item) => (
                  <div className="category-legend-row" key={item.name}>
                    <span>
                      <i style={{ background: item.fill }} />
                      {item.name}
                    </span>
                    <div>
                      <b>{money(item.value, chartCurrency)}</b>
                      <small>{monthly ? Math.round((item.value / monthly) * 100) : 0}%</small>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              title="Nothing to chart yet"
              description="Add active subscriptions to see your breakdown."
            />
          )}
        </section>
        <section className="panel expensive-panel">
          <PanelHeading
            title="Highest monthly impact"
            subtitle={`Ranked by monthly equivalent · ${chartCurrency}`}
          />
          <div className="impact-list">
            {expensive.map((item, index) => (
              <div className="impact-row" key={item.id}>
                <span className="impact-rank">0{index + 1}</span>
                <ServiceMark item={item} />
                <span className="impact-name">
                  <b>{item.name}</b>
                  <small>{item.category}</small>
                </span>
                <div className="impact-bar">
                  <i
                    style={{
                      width: `${Math.max(8, monthly ? (monthlyCost(item) / monthlyCost(expensive[0] || item)) * 100 : 0)}%`,
                      background: categoryPalette[item.category] || categoryPalette.Other,
                    }}
                  />
                </div>
                <strong>
                  {money(monthlyCost(item), item.currency)}
                  <small> / mo</small>
                </strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel savings-panel">
          <span className="savings-spark">
            <Sparkles size={18} />
          </span>
          <h2>Save with awareness</h2>
          <p>
            Your biggest category is <b>{categories[0]?.name || 'not set'}</b>, at{' '}
            <b>{topShare}%</b> of monthly recurring spend. Take a quick look for plans you no longer
            need.
          </p>
          <div className="savings-callout">
            <span>
              <Lightbulb size={15} />
              Potential annual savings
            </span>
            <b>
              <CurrencyTotals totals={potentialSavings} className="stacked" />
              <small> if every overdue plan is cancelled</small>
            </b>
          </div>
          <p className="muted-caption">
            {reviews.length} plan{reviews.length === 1 ? '' : 's'} need a review.{' '}
            {duplicates.length
              ? `${duplicates.length} possible duplicate service group${duplicates.length === 1 ? '' : 's'} found.`
              : 'No duplicate service names found.'}
          </p>
          <Link className="text-link" to="/subscriptions">
            Review subscriptions <ChevronRight size={15} />
          </Link>
          <p className="muted-caption">
            Estimate only; no payment records are created and review dates do not indicate actual
            usage.
          </p>
        </section>
      </div>
    </>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Lightbulb,
  MoreHorizontal,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
  categoryPalette,
  dateLabel,
  daysUntil,
  currenciesIn,
  currencyTotals,
  money,
  monthlyCost,
  normalizeCurrency,
  nextRenewalDate,
  reviewSuggestions,
} from '../data';
import {
  EmptyState,
  PageHeading,
  PanelHeading,
  ServiceMark,
  StatCard,
  CurrencyTotals,
  getFirstName,
} from '../components/ui';
import { activeOnly } from './shared';

export function DashboardPage({
  subscriptions,
  profile,
  spendingTrend,
  showAddSubscriptionPrompt,
  setShowAddSubscriptionPrompt,
}) {
  const navigate = useNavigate();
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
  const annualTotals = currencyTotals(active, (item) => monthlyCost(item) * 12);
  const monthly = monthlyTotals[chartCurrency] || 0;
  const renewals = active
    .map((item) => ({ ...item, nextDate: nextRenewalDate(item) }))
    .filter((s) => daysUntil(s.nextDate) <= 30)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const categories = Object.entries(
    currencyActive.reduce((obj, item) => {
      obj[item.category] = (obj[item.category] || 0) + monthlyCost(item);
      return obj;
    }, {}),
  ).map(([name, value]) => ({ name, value }));
  const reviewItems = reviewSuggestions(active);
  return (
    <>
      <PageHeading
        eyebrow={new Intl.DateTimeFormat('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
          .format(new Date())
          .toUpperCase()}
        title={`Good morning, ${getFirstName(profile.name)}.`}
        description="Here's what's happening with your recurring spend."
        action={
          <Link className="button button-primary" to="/subscriptions/new">
            <Plus size={17} /> Add subscription
          </Link>
        }
      />
      <div className="stat-grid">
        <StatCard
          label="Monthly spend"
          value={<CurrencyTotals totals={monthlyTotals} className="stacked" />}
          change="Live"
          trend="up"
          detail="from all active plans"
          icon={Wallet}
          tint="mint"
        />
        <StatCard
          label="Active subscriptions"
          value={active.length}
          change={`${subscriptions.length} total`}
          trend="up"
          detail="across your account"
          icon={CreditCard}
          tint="lavender"
        />
        <StatCard
          label="Annual projection"
          value={<CurrencyTotals totals={annualTotals} className="stacked" />}
          change="On track"
          trend="down"
          detail="based on active plans"
          icon={TrendingUp}
          tint="amber"
        />
        <StatCard
          label="Next renewal"
          value={renewals[0] ? dateLabel(renewals[0].nextDate) : '—'}
          change={renewals[0]?.name || 'No renewals'}
          trend="down"
          detail={renewals[0] ? `${daysUntil(renewals[0].nextDate)} days from now` : 'looking good'}
          icon={CalendarClock}
          tint="coral"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel spend-panel">
          <PanelHeading
            title="Spending overview"
            subtitle={`Your monthly subscription spend · ${chartCurrency}`}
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
                <button className="select-lite" onClick={() => navigate('/analytics')}>
                  Last 6 months <ChevronDown size={14} />
                </button>
              )
            }
          />
          <div className="spend-legend">
            <span>
              <i className="legend-dot mint-dot" /> Total spend
            </span>
            <span className="legend-insight">
              <ArrowUpRight size={13} /> Live monthly spend
            </span>
          </div>
          <div className="chart-wrap area-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spendingTrend} margin={{ left: -18, right: 10, top: 14, bottom: 0 }}>
                <defs>
                  <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#76aa92" stopOpacity={0.25} />
                    <stop offset="90%" stopColor="#76aa92" stopOpacity={0.015} />
                  </linearGradient>
                </defs>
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
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    borderRadius: 12,
                    color: 'var(--text)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={chartCurrency}
                  stroke="#628d79"
                  strokeWidth={2.5}
                  fill="url(#spendFill)"
                  activeDot={{ r: 5, fill: '#628d79', stroke: 'var(--surface)', strokeWidth: 3 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel category-panel">
          <PanelHeading
            title="By category"
            subtitle={`Monthly equivalent · ${chartCurrency}`}
            action={
              <button
                className="subtle-icon"
                aria-label="Category details"
                onClick={() => navigate('/analytics')}
              >
                <MoreHorizontal size={18} />
              </button>
            }
          />
          {categories.length ? (
            <>
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categories}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="68%"
                      outerRadius="92%"
                      paddingAngle={4}
                      stroke="none"
                    >
                      {categories.map((item) => (
                        <Cell
                          key={item.name}
                          fill={categoryPalette[item.name] || categoryPalette.Other}
                        />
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
                  <span>Monthly</span>
                  <strong>{money(monthly, chartCurrency)}</strong>
                </div>
              </div>
              <div className="category-legend">
                {categories.slice(0, 4).map((item) => (
                  <div className="category-legend-row" key={item.name}>
                    <span>
                      <i
                        style={{ background: categoryPalette[item.name] || categoryPalette.Other }}
                      />
                      {item.name}
                    </span>
                    <b>{money(item.value, chartCurrency)}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              title="No active plans"
              description="Add a subscription to see where your money goes."
            />
          )}
        </section>
        <section className="panel renewals-panel">
          <PanelHeading
            title="Coming up next"
            subtitle="Renewals in the next 30 days"
            action={
              <Link className="text-link" to="/calendar">
                View calendar <ChevronRight size={15} />
              </Link>
            }
          />
          {renewals.length ? (
            <div className="renewal-list">
              {renewals.slice(0, 4).map((item) => (
                <div className="renewal-row" key={item.id}>
                  <ServiceMark item={item} />
                  <div className="renewal-name">
                    <strong>{item.name}</strong>
                    <span>{item.category}</span>
                  </div>
                  <span className="renewal-date">
                    {daysUntil(item.nextDate) === 0 ? 'Today' : dateLabel(item.nextDate)}
                  </span>
                  <strong className="renewal-amount">{money(item.amount, item.currency)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No renewals coming up"
              description="You have a little breathing room this month."
            />
          )}
        </section>
        <section className="panel insights-panel">
          <PanelHeading title="A little nudge" subtitle="A smart check-in for your subscriptions" />
          <div className="insight-feature">
            <span className="insight-badge">
              <Sparkles size={16} />
            </span>
            <div>
              <strong>
                {reviewItems.length
                  ? `${reviewItems.length} subscription${reviewItems.length === 1 ? '' : 's'} could use a check-in`
                  : 'You’re up to date'}
              </strong>
              <p>
                {reviewItems.length
                  ? `${reviewItems
                      .slice(0, 2)
                      .map((item) => item.name)
                      .join(
                        ' and ',
                      )} ${reviewItems.length === 1 ? 'has' : 'have'} not been reviewed in over 60 days. Take a look to make sure ${reviewItems.length === 1 ? 'it still' : 'they still'} earns its place.`
                  : 'All your subscriptions have had a recent review. Nice work staying on top of things.'}
              </p>
              <Link to="/subscriptions" className="text-link">
                Review subscriptions <ChevronRight size={15} />
              </Link>
            </div>
          </div>
          <div className="insight-foot">
            <Lightbulb size={15} /> Based on your review dates, not usage tracking.
          </div>
        </section>
      </div>
      {showAddSubscriptionPrompt && (
        <div className="modal-backdrop" onClick={() => setShowAddSubscriptionPrompt(false)}>
          <div
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="first-subscription-title"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="confirm-icon">
              <CreditCard size={20} />
            </span>
            <h2 id="first-subscription-title">Add your first subscription</h2>
            <p>
              Your workspace is ready. Add a subscription to start tracking your recurring spend.
            </p>
            <div className="confirm-actions">
              <button
                className="button button-secondary"
                onClick={() => setShowAddSubscriptionPrompt(false)}
              >
                Maybe later
              </button>
              <Link
                className="button button-primary"
                to="/subscriptions/new"
                onClick={() => setShowAddSubscriptionPrompt(false)}
              >
                <Plus size={15} /> Add subscription
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

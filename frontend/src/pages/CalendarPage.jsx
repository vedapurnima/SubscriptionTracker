import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
} from 'lucide-react';
import { currencyTotals, money, renewalDatesInMonth } from '../data';
import {
  CurrencyTotals,
  EmptyState,
  PageHeading,
  PanelHeading,
  ServiceMark,
} from '../components/ui';
import { activeOnly } from './shared';

const dayKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function CalendarPage({ subscriptions }) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selected, setSelected] = useState(dayKey(new Date()));
  const active = activeOnly(subscriptions);
  const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - offset);
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(gridStart);
    day.setDate(gridStart.getDate() + i);
    return day;
  });
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    visibleMonth,
  );
  const visibleItems = renewalDatesInMonth(
    active,
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
  ).sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  const renewalMap = visibleItems.reduce((map, item) => {
    (map[item.renewalDate] ||= []).push(item);
    return map;
  }, {});
  const selectedItems = renewalMap[selected] || [];
  const visibleTotals = currencyTotals(visibleItems);
  const selectedTotals = currencyTotals(selectedItems);
  const moveMonth = (amount) =>
    setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1));
  const goToday = () => {
    const now = new Date();
    setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelected(dayKey(now));
  };
  return (
    <>
      <PageHeading
        eyebrow="STAY A STEP AHEAD"
        title="Renewal calendar"
        description="A clear view of what's coming up and when."
        action={
          <Link className="button button-primary" to="/subscriptions/new">
            <Plus size={17} /> Add subscription
          </Link>
        }
      />
      <div className="calendar-summary">
        <div className="calendar-summary-icon">
          <CalendarClock size={18} />
        </div>
        <span>
          <b>
            {visibleItems.length} estimated renewal{visibleItems.length === 1 ? '' : 's'}
          </b>{' '}
          this month
        </span>
        <span className="summary-amount">
          <CurrencyTotals totals={visibleTotals} />
          <small>scheduled</small>
        </span>
      </div>
      <div className="calendar-layout">
        <section className="panel month-panel">
          <div className="month-toolbar">
            <div>
              <h2>{monthName}</h2>
              <span>Renewals at a glance</span>
            </div>
            <div className="month-actions">
              <button className="button button-quiet today-button" onClick={goToday}>
                Today
              </button>
              <button
                className="icon-button"
                aria-label="Previous month"
                onClick={() => moveMonth(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button className="icon-button" aria-label="Next month" onClick={() => moveMonth(1)}>
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <div className="calendar-grid">
            <div className="weekday-row">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="calendar-cells">
              {cells.map((day) => {
                const key = dayKey(day);
                const items = renewalMap[key] || [];
                const inMonth = day.getMonth() === visibleMonth.getMonth();
                return (
                  <button
                    key={key}
                    className={`calendar-day ${inMonth ? '' : 'outside'} ${key === selected ? 'selected' : ''} ${key === dayKey(new Date()) ? 'today' : ''} ${items.length ? 'has-renewals' : ''}`}
                    onClick={() => setSelected(key)}
                    aria-label={`${new Intl.DateTimeFormat('en-US', { dateStyle: 'full' }).format(day)}${items.length ? `, ${items.length} renewal${items.length > 1 ? 's' : ''}` : ''}`}
                  >
                    <span className="day-number">{day.getDate()}</span>
                    {items.slice(0, 2).map((item) => (
                      <span
                        key={item.id}
                        className="calendar-event"
                        title={`${item.name} · ${money(item.amount, item.currency)}`}
                      >
                        <i style={{ background: item.color }} />
                        {item.name}
                      </span>
                    ))}
                    {items.length > 2 && (
                      <span className="more-events">+{items.length - 2} more</span>
                    )}
                    {items.length > 0 && <span className="mobile-event-dot" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="calendar-legend">
            <span>
              <i className="legend-dot mint-dot" /> Upcoming renewal
            </span>
            <span>
              <i className="legend-outline" /> Today
            </span>
            <span>Dates are based on the schedule you entered.</span>
          </div>
        </section>
        <aside className="panel day-detail-panel">
          <div className="detail-date">
            <span className="detail-date-kicker">SELECTED DATE</span>
            <strong>
              {new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(
                new Date(`${selected}T00:00:00`),
              )}
            </strong>
            <span>
              {new Intl.DateTimeFormat('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              }).format(new Date(`${selected}T00:00:00`))}
            </span>
          </div>
          <div className="detail-divider" />
          <div className="detail-list-heading">
            <b>
              {selectedItems.length
                ? `${selectedItems.length} renewal${selectedItems.length === 1 ? '' : 's'}`
                : 'No renewals'}
            </b>
            {selectedItems.length > 0 && (
              <span>
                <CurrencyTotals totals={selectedTotals} />
              </span>
            )}
          </div>
          {selectedItems.length ? (
            selectedItems.map((item) => (
              <div className="detail-service" key={`${item.id}-${item.renewalDate}`}>
                <ServiceMark item={item} />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {item.category} · {item.cycle.toLowerCase()} · estimated
                  </small>
                </span>
                <strong>{money(item.amount, item.currency)}</strong>
              </div>
            ))
          ) : (
            <div className="day-empty">
              <span>
                <CalendarDays size={20} />
              </span>
              <p>Nothing scheduled for this day.</p>
              <button className="text-link" onClick={() => moveMonth(1)}>
                Look at next month <ChevronRight size={14} />
              </button>
            </div>
          )}
          <div className="calendar-reminder">
            <span className="reminder-icon">
              <BellRing size={15} />
            </span>
            <p>
              <b>Heads up</b>
              <br />
              Renewal dates are reminders only. Payments are not processed by SubTrack.
            </p>
          </div>
          <Link className="text-link detail-link" to="/subscriptions">
            Manage subscriptions <ChevronRight size={15} />
          </Link>
        </aside>
      </div>
      <section className="panel upcoming-month-panel">
        <PanelHeading
          title="This month's renewals"
          subtitle="Active schedules, estimated from your next payment date"
          action={<span className="small-count">{visibleItems.length} upcoming</span>}
        />
        {visibleItems.length ? (
          <div className="upcoming-month-list">
            {visibleItems.map((item) => (
              <div className="upcoming-month-row" key={`${item.id}-${item.renewalDate}`}>
                <span className="upcoming-date-box">
                  <b>{new Date(`${item.renewalDate}T00:00:00`).getDate()}</b>
                  <small>
                    {new Intl.DateTimeFormat('en-US', { month: 'short' }).format(
                      new Date(`${item.renewalDate}T00:00:00`),
                    )}
                  </small>
                </span>
                <ServiceMark item={item} />
                <span className="upcoming-name">
                  <b>{item.name}</b>
                  <small>{item.category}</small>
                </span>
                <span className="upcoming-cycle">{item.cycle}</span>
                <b className="upcoming-price">{money(item.amount, item.currency)}</b>
                <Link
                  to={`/subscriptions/${item.id}/edit`}
                  className="subtle-icon"
                  aria-label={`Edit ${item.name}`}
                >
                  <Edit3 size={15} />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="A quiet month"
            description="No active renewals are scheduled for this month."
            action={
              <Link className="button button-secondary" to="/subscriptions/new">
                <Plus size={15} /> Add a subscription
              </Link>
            }
          />
        )}
      </section>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Clock3,
  CreditCard,
  Edit3,
  ListFilter,
  MoreHorizontal,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  categoryPalette,
  dateLabel,
  daysUntil,
  duplicateGroups,
  currencyTotals,
  money,
  monthlyCost,
  nextRenewalDate,
} from '../data';
import { CurrencyTotals, EmptyState, PageHeading, ServiceMark } from '../components/ui';
import { paymentsApi } from '../api';
import { SecondaryButton, activeOnly, dateInputValue, dayBefore } from './shared';

export function SubscriptionsPage({
  subscriptions,
  updateSubscription,
  removeSubscription,
  searchText,
  setNotice,
  loading,
  error,
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(searchText);
  const [category, setCategory] = useState('All categories');
  const [status, setStatus] = useState('All statuses');
  const [deleteItem, setDeleteItem] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const [paymentItem, setPaymentItem] = useState(null);
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [paymentWorking, setPaymentWorking] = useState(false);
  useEffect(() => setQuery(searchText), [searchText]);
  const monthlyTotals = currencyTotals(activeOnly(subscriptions), monthlyCost);
  const categories = [...new Set(subscriptions.map((s) => s.category))];
  const duplicates = duplicateGroups(subscriptions);
  const filtered = subscriptions.filter(
    (item) =>
      `${item.name} ${item.category}`.toLowerCase().includes(query.toLowerCase()) &&
      (category === 'All categories' || item.category === category) &&
      (status === 'All statuses' || item.status === status),
  );
  const updateStatus = async (item, nextStatus) => {
    setMenuFor(null);
    try {
      await updateSubscription(item.id, { ...item, status: nextStatus });
      setNotice(
        nextStatus === 'Cancelled'
          ? `${item.name} marked as cancelled.`
          : `${item.name} ${nextStatus === 'Paused' ? 'paused' : 'resumed'}.`,
      );
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setNotice(typeof detail === 'string' ? detail : 'Could not update this subscription.');
    }
  };
  const openPaymentForm = (item) => {
    const dueDate = nextRenewalDate(item);
    if (!dueDate) {
      setNotice('Add a valid next payment date before recording a payment.');
      setMenuFor(null);
      return;
    }
    const today = dateInputValue(new Date());
    setPaymentItem(item);
    setPaymentDate(today < dueDate ? today : dayBefore(dueDate));
    setPaymentError('');
    setMenuFor(null);
  };
  const submitPayment = async (event) => {
    event.preventDefault();
    const dueDate = paymentItem ? nextRenewalDate(paymentItem) : '';
    if (!paymentItem || !dueDate || !paymentDate || paymentDate >= dueDate) {
      setPaymentError('Choose a payment date before the next renewal date.');
      return;
    }
    setPaymentWorking(true);
    setPaymentError('');
    try {
      await paymentsApi.create({
        subscription_id: paymentItem.id,
        amount: paymentItem.amount,
        payment_date: paymentDate,
        status: 'Paid',
      });
      setNotice(
        `${paymentItem.name} payment recorded for ${dateLabel(paymentDate)}. The renewal date was not changed.`,
      );
      setPaymentItem(null);
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setPaymentError(
        typeof detail === 'string' ? detail : 'Could not record this payment. Please try again.',
      );
    } finally {
      setPaymentWorking(false);
    }
  };
  const remove = async () => {
    try {
      await removeSubscription(deleteItem.id);
      setNotice(`${deleteItem.name} removed from your subscriptions.`);
    } catch {
      setNotice('Could not remove this subscription.');
    }
    setDeleteItem(null);
  };
  return (
    <>
      <PageHeading
        eyebrow="YOUR RECURRING SPEND"
        title="Subscriptions"
        description="Keep track of the services you pay for, all in one place."
        action={
          <Link className="button button-primary" to="/subscriptions/new">
            <Plus size={17} /> Add subscription
          </Link>
        }
      />
      {loading && (
        <section className="panel">
          <div className="popover-empty">Loading subscriptions…</div>
        </section>
      )}
      {error && (
        <section className="panel">
          <div className="form-error" role="alert">
            {error}
          </div>
        </section>
      )}
      <div className="subscription-overview">
        <div>
          <span className="overview-label">Monthly equivalent</span>
          <strong>
            <CurrencyTotals totals={monthlyTotals} />
          </strong>
        </div>
        <div className="overview-divider" />
        <div>
          <span className="overview-label">Active</span>
          <strong>
            {activeOnly(subscriptions).length}
            <small> / {subscriptions.length} total</small>
          </strong>
        </div>
        <div className="overview-divider" />
        <div>
          <span className="overview-label">Paused</span>
          <strong>{subscriptions.filter((s) => s.status === 'Paused').length}</strong>
        </div>
        <div className="overview-note">
          <span className="mini-note-icon">
            <ShieldCheck size={16} />
          </span>
          <span>
            All your recurring plans,
            <br />
            <b>under control.</b>
          </span>
        </div>
      </div>
      {duplicates.length > 0 && (
        <section className="panel form-info">
          <strong>Possible duplicate services:</strong>{' '}
          {duplicates.map((group) => group.map((item) => item.name).join(' + ')).join('; ')}. Review
          before cancelling; SubTrack does not infer that they are the same plan.
        </section>
      )}
      <section className="panel subscription-panel">
        <div className="subscription-toolbar">
          <div>
            <h2>
              All subscriptions <span className="table-count">{filtered.length}</span>
            </h2>
            <p>Search by service or category and filter by lifecycle status.</p>
          </div>
          <div className="table-controls">
            <label className="table-search">
              <Search size={15} />
              <input
                placeholder="Search services..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchText(e.target.value);
                }}
              />
              <button
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  setSearchText('');
                }}
              >
                <X size={13} />
              </button>
            </label>
            <label className="select-wrap">
              <ListFilter size={14} />
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option>All categories</option>
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
            <label className="select-wrap status-select">
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option>All statuses</option>
                <option>Active</option>
                <option>Paused</option>
                <option>Cancelled</option>
              </select>
              <ChevronDown size={13} />
            </label>
          </div>
        </div>
        {filtered.length ? (
          <div className="table-scroll">
            <table className="subscriptions-table">
              <thead>
                <tr>
                  <th>SERVICE</th>
                  <th>CATEGORY</th>
                  <th>AMOUNT</th>
                  <th>BILLING</th>
                  <th>NEXT PAYMENT</th>
                  <th>STATUS</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="table-service">
                        <ServiceMark item={item} />
                        <span>
                          <strong>{item.name}</strong>
                          <small>Added {dateLabel(item.startDate)}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="category-pill">
                        <i
                          style={{
                            background: categoryPalette[item.category] || categoryPalette.Other,
                          }}
                        />
                        {item.category}
                      </span>
                    </td>
                    <td>
                      <strong className="table-amount">{money(item.amount, item.currency)}</strong>
                      <small className="amount-cycle">
                        per {item.cycle.toLowerCase().replace('ly', '')}
                      </small>
                    </td>
                    <td>{item.cycle}</td>
                    <td>
                      <span className="next-date">{dateLabel(item.nextDate)}</span>
                      <small className="days-label">
                        {daysUntil(item.nextDate) < 0
                          ? 'Date passed'
                          : daysUntil(item.nextDate) === 0
                            ? 'Due today'
                            : `${daysUntil(item.nextDate)} days`}
                      </small>
                    </td>
                    <td>
                      <span className={`status-pill ${item.status.toLowerCase()}`}>
                        <i />
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-action-wrap">
                        <button
                          className="subtle-icon row-menu-trigger"
                          aria-label={`Actions for ${item.name}`}
                          onClick={() => setMenuFor(menuFor === item.id ? null : item.id)}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                        {menuFor === item.id && (
                          <div className="row-menu">
                            <button
                              onClick={() => {
                                navigate(`/subscriptions/${item.id}/edit`);
                                setMenuFor(null);
                              }}
                            >
                              <Edit3 size={14} /> Edit plan
                            </button>
                            {item.status === 'Active' && (
                              <>
                                <button onClick={() => openPaymentForm(item)}>
                                  <CreditCard size={14} /> Record early payment
                                </button>
                                <button onClick={() => updateStatus(item, 'Paused')}>
                                  <Clock3 size={14} /> Pause plan
                                </button>
                              </>
                            )}
                            {item.status === 'Paused' && (
                              <button onClick={() => updateStatus(item, 'Active')}>
                                <Clock3 size={14} /> Resume plan
                              </button>
                            )}
                            {item.status !== 'Cancelled' && (
                              <button
                                className="danger-action"
                                onClick={() => updateStatus(item, 'Cancelled')}
                              >
                                <X size={14} /> Cancel plan
                              </button>
                            )}
                            <button
                              className="danger-action"
                              onClick={() => {
                                setDeleteItem(item);
                                setMenuFor(null);
                              }}
                            >
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Search}
            title="No subscriptions found"
            description={
              subscriptions.length
                ? 'Try adjusting your search or filters.'
                : 'Add your first subscription to start tracking recurring spend.'
            }
            action={
              subscriptions.length ? (
                <SecondaryButton
                  onClick={() => {
                    setQuery('');
                    setCategory('All categories');
                    setStatus('All statuses');
                  }}
                >
                  Clear filters
                </SecondaryButton>
              ) : (
                <Link className="button button-primary" to="/subscriptions/new">
                  <Plus size={16} /> Add subscription
                </Link>
              )
            }
          />
        )}
      </section>
      <div className="privacy-note">
        <ShieldCheck size={15} /> Subscription data is stored in Google Sheets. Payment amount and
        date may be recorded; SubTrack does not process payments or collect payment credentials.
      </div>
      {deleteItem && (
        <div className="modal-backdrop" onClick={() => setDeleteItem(null)}>
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()}>
            <span className="confirm-icon">
              <Trash2 size={20} />
            </span>
            <h2>Remove {deleteItem.name}?</h2>
            <p>This removes the subscription from Google Sheets.</p>
            <div className="confirm-actions">
              <SecondaryButton onClick={() => setDeleteItem(null)}>
                Keep subscription
              </SecondaryButton>
              <button className="button button-danger" onClick={remove}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
      {paymentItem && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!paymentWorking) setPaymentItem(null);
          }}
        >
          <div className="confirm-modal" onClick={(event) => event.stopPropagation()}>
            <span className="confirm-icon">
              <CreditCard size={20} />
            </span>
            <h2>Record an early payment</h2>
            <p>
              For <b>{paymentItem.name}</b>, next renewal {dateLabel(nextRenewalDate(paymentItem))}.
              This only logs the payment; it does not charge you or change the renewal date.
            </p>
            <form className="auth-form" onSubmit={submitPayment}>
              <label className="field-label">
                Amount
                <input
                  className="text-input"
                  value={money(paymentItem.amount, paymentItem.currency)}
                  readOnly
                />
              </label>
              <label className="field-label">
                Payment date
                <input
                  className="text-input"
                  type="date"
                  value={paymentDate}
                  max={dayBefore(nextRenewalDate(paymentItem))}
                  onChange={(event) => setPaymentDate(event.target.value)}
                  required
                />
              </label>
              {paymentError && (
                <div className="form-error" role="alert">
                  {paymentError}
                </div>
              )}
              <div className="confirm-actions">
                <SecondaryButton
                  type="button"
                  onClick={() => setPaymentItem(null)}
                  disabled={paymentWorking}
                >
                  Cancel
                </SecondaryButton>
                <button className="button button-primary" type="submit" disabled={paymentWorking}>
                  {paymentWorking ? 'Recording…' : 'Record payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

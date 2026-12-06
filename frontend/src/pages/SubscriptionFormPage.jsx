import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Check, Gauge, Lightbulb, ShieldCheck, X } from 'lucide-react';
import { addBillingCycle } from '../data';
import { EmptyState, PageHeading } from '../components/ui';

const serviceOptions = [
  'Netflix',
  'Amazon Prime',
  'Prime Video',
  'Disney+ Hotstar',
  'YouTube Premium',
  'Spotify',
  'Apple Music',
  'JioHotstar',
  'SonyLIV',
  'ZEE5',
  'Microsoft 365',
  'Adobe Creative Cloud',
  'Google One',
  'iCloud+',
  'Dropbox',
  'ChatGPT Plus',
];

export function SubscriptionFormPage({
  subscriptions,
  createSubscription,
  updateSubscription,
  setNotice,
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const existing = subscriptions.find((item) => item.id === id);
  const [selectedService, setSelectedService] = useState(() =>
    existing ? (serviceOptions.includes(existing.name) ? existing.name : 'Other') : '',
  );
  const todayDate = new Date();
  const today = [
    todayDate.getFullYear(),
    String(todayDate.getMonth() + 1).padStart(2, '0'),
    String(todayDate.getDate()).padStart(2, '0'),
  ].join('-');
  const [form, setForm] = useState(
    existing || {
      name: '',
      category: 'Entertainment',
      amount: '',
      currency: 'INR',
      cycle: 'Monthly',
      startDate: today,
      nextDate: addBillingCycle(today, 'Monthly'),
      status: 'Active',
      lastReviewed: today,
    },
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const update = (field, value) =>
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'startDate') next.nextDate = addBillingCycle(value, current.cycle);
      if (field === 'cycle') next.nextDate = addBillingCycle(current.startDate, value);
      return next;
    });
  const save = (event) => {
    event.preventDefault();
    setError('');
    if (Number(form.amount) <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (form.nextDate < form.startDate) {
      setError('Next payment must be on or after the start date.');
      return;
    }
    setSaving(true);
    const item = {
      ...form,
      amount: Number(form.amount),
      id: existing?.id,
      color: existing?.color || '#608872',
      initials: existing?.initials || form.name.trim().slice(0, 1).toUpperCase(),
    };
    (async () => {
      try {
        if (existing) await updateSubscription(id, item);
        else await createSubscription(item);
        setNotice(`${item.name} ${existing ? 'updated' : 'added'} successfully.`);
        navigate('/subscriptions');
      } catch (requestError) {
        const detail = requestError.response?.data?.detail;
        setError(typeof detail === 'string' ? detail : 'Could not save this subscription.');
        setSaving(false);
      }
    })();
  };
  if (id && !existing)
    return (
      <>
        <PageHeading
          eyebrow="SUBSCRIPTIONS"
          title="Plan not found"
          description="This item may have been removed or belongs to another account."
          action={
            <Link to="/subscriptions" className="button button-secondary">
              Back to subscriptions
            </Link>
          }
        />
        <section className="panel form-panel">
          <EmptyState
            title="We couldn't find that plan"
            description="Return to your subscriptions to choose another item."
            action={
              <Link to="/subscriptions" className="button button-primary">
                View subscriptions
              </Link>
            }
          />
        </section>
      </>
    );
  return (
    <>
      <PageHeading
        eyebrow="SUBSCRIPTIONS / DETAILS"
        title={existing ? 'Edit subscription' : 'Add a subscription'}
        description={
          existing
            ? `Update the details for ${existing.name}.`
            : 'Add a recurring expense to your workspace.'
        }
        action={
          <Link to="/subscriptions" className="button button-quiet">
            <X size={16} /> Cancel
          </Link>
        }
      />
      <div className="form-layout">
        <form className="panel subscription-form" onSubmit={save}>
          <div className="form-section">
            <div className="form-section-heading">
              <span className="step-number">01</span>
              <div>
                <h2>Service details</h2>
                <p>Tell us what you're subscribed to.</p>
              </div>
            </div>
            <div className="form-grid">
              <div className="service-name-fields span-two">
                <label className="field-label">
                  <span className="field-label-title">
                    Subscription name <span className="required-mark">*</span>
                  </span>
                  <select
                    className="text-input"
                    value={selectedService}
                    required
                    onChange={(event) => {
                      const service = event.target.value;
                      setSelectedService(service);
                      update(
                        'name',
                        service === 'Other'
                          ? selectedService === 'Other'
                            ? form.name
                            : ''
                          : service,
                      );
                    }}
                  >
                    <option value="" disabled>
                      Choose a service
                    </option>
                    {serviceOptions.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </label>
                {selectedService === 'Other' && (
                  <label className="field-label">
                    <span className="field-label-title">
                      Other service name <span className="required-mark">*</span>
                    </span>
                    <input
                      className="text-input"
                      required
                      maxLength={70}
                      placeholder="Enter the service name"
                      value={form.name}
                      onChange={(event) => update('name', event.target.value)}
                    />
                  </label>
                )}
              </div>
              <label className="field-label">
                Category
                <select
                  className="text-input"
                  value={form.category}
                  onChange={(e) => update('category', e.target.value)}
                >
                  {[
                    'Entertainment',
                    'Music',
                    'Software',
                    'Productivity',
                    'Storage',
                    'Utilities',
                    'Health & fitness',
                    'Other',
                  ].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field-label">
                Status
                <select
                  className="text-input"
                  value={form.status}
                  onChange={(e) => update('status', e.target.value)}
                >
                  <option>Active</option>
                  <option>Paused</option>
                  <option>Cancelled</option>
                </select>
              </label>
            </div>
          </div>
          <div className="form-section">
            <div className="form-section-heading">
              <span className="step-number">02</span>
              <div>
                <h2>Billing details</h2>
                <p>Set the amount and billing frequency.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field-label">
                <span className="field-label-title">
                  Price <span className="required-mark">*</span>
                </span>
                <div className="price-field">
                  <span className="currency-symbol">{form.currency === 'USD' ? '$' : '₹'}</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    className="price-input"
                    placeholder="0.00"
                    value={form.amount}
                    onChange={(e) => update('amount', e.target.value)}
                  />
                  <select
                    className="currency-select"
                    aria-label="Currency"
                    value={form.currency}
                    onChange={(event) => update('currency', event.target.value)}
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </label>
              <label className="field-label">
                Billing cycle
                <select
                  className="text-input"
                  value={form.cycle}
                  onChange={(e) => update('cycle', e.target.value)}
                >
                  {['Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="form-section last-section">
            <div className="form-section-heading">
              <span className="step-number">03</span>
              <div>
                <h2>Dates & reminders</h2>
                <p>Keep your next renewal on your radar.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field-label">
                Start date
                <input
                  type="date"
                  className="text-input"
                  value={form.startDate}
                  onChange={(e) => update('startDate', e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                Next payment date
                <input
                  type="date"
                  className="text-input"
                  value={form.nextDate}
                  onChange={(e) => update('nextDate', e.target.value)}
                  required
                />
              </label>
              <label className="field-label span-two">
                <span className="field-label-title">
                  Last reviewed <span className="optional-mark">Optional</span>
                </span>
                <input
                  type="date"
                  className="text-input"
                  value={form.lastReviewed}
                  onChange={(e) => update('lastReviewed', e.target.value)}
                />
                <span className="field-hint">
                  A reminder to check that the plan is still useful to you.
                </span>
              </label>
            </div>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <div className="form-footer">
            <span>
              <ShieldCheck size={15} /> Saved to Google Sheets.
            </span>
            <div>
              <Link to="/subscriptions" className="button button-quiet">
                Cancel
              </Link>
              <button className="button button-primary" disabled={saving}>
                {saving ? (
                  'Saving…'
                ) : (
                  <>
                    <Check size={16} /> {existing ? 'Save changes' : 'Add subscription'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
        <aside className="form-aside">
          <div className="form-tip">
            <span className="form-aside-icon">
              <Lightbulb size={18} />
            </span>
            <div className="form-aside-copy">
              <h3>Keep the small things visible.</h3>
              <p>
                Seeing all your plans together can help you spot duplicates and make calmer spending
                decisions.
              </p>
            </div>
          </div>
          <div className="form-aside-line">
            <span className="form-aside-icon">
              <CalendarDays size={18} />
            </span>
            <span>
              <b>Never miss a renewal</b>
              <small>Your upcoming payments show up on the renewal calendar.</small>
            </span>
          </div>
          <div className="form-aside-line">
            <span className="form-aside-icon">
              <Gauge size={18} />
            </span>
            <span>
              <b>Understand your spend</b>
              <small>We'll translate yearly prices to a monthly equivalent.</small>
            </span>
          </div>
        </aside>
      </div>
    </>
  );
}

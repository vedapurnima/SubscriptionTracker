import { useState } from 'react';
import { Activity, BellRing, Check } from 'lucide-react';
import { PageHeading } from '../components/ui';
import { usersApi } from '../api';

const defaultPreferences = { renewalReminders: true, monthlySummary: true, reviewNudges: false };

export function SettingsPage({ profile, setProfile, setNotice }) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [preferences, setPreferences] = useState(() => {
    try {
      return {
        ...defaultPreferences,
        ...JSON.parse(localStorage.getItem('subtrack.preferences') || '{}'),
      };
    } catch {
      return defaultPreferences;
    }
  });
  const [saved, setSaved] = useState(false);
  const saveProfile = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      const meResponse = await usersApi.me();
      const user = meResponse.data?.[0];
      if (!user?.user_id) throw new Error('Could not identify the current user.');
      const updateResponse = await usersApi.update(user.user_id, { name: name.trim() });
      setProfile({ name: updateResponse.data.name, email: updateResponse.data.email });
      setEmail(updateResponse.data.email);
      setSaved(true);
      setNotice('Settings saved.');
      window.setTimeout(() => setSaved(false), 2200);
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setNotice(typeof detail === 'string' ? detail : 'Could not save your profile.');
    }
  };
  const updatePreference = (key) => {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    localStorage.setItem('subtrack.preferences', JSON.stringify(next));
    setNotice('Notification preferences updated.');
  };
  return (
    <>
      <PageHeading
        eyebrow="MAKE IT YOURS"
        title="Settings"
        description="Manage your workspace preferences and account."
      />
      <div className="settings-layout">
        <nav className="settings-nav">
          <a href="#account" className="active">
            <Activity size={16} /> Account
          </a>
          <a href="#notifications">
            <BellRing size={16} /> Notifications
          </a>
        </nav>
        <div className="settings-content">
          <section id="account" className="panel settings-section">
            <div className="settings-section-title">
              <div>
                <h2>Profile information</h2>
                <p>Update how your account appears in SubTrack.</p>
              </div>
              <span className="settings-section-icon">
                <Activity size={17} />
              </span>
            </div>
            <form className="settings-form" onSubmit={saveProfile}>
              <label className="field-label">
                Full name
                <input
                  className="text-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                Email address
                <input className="text-input" type="email" value={email} readOnly />
              </label>
              <div className="settings-submit">
                <span>
                  {saved && (
                    <>
                      <Check size={14} /> Saved just now
                    </>
                  )}
                </span>
                <button className="button button-primary">Save changes</button>
              </div>
            </form>
          </section>
          <section id="notifications" className="panel settings-section">
            <div className="settings-section-title">
              <div>
                <h2>Notifications</h2>
                <p>Choose which reminders you'd like to see.</p>
              </div>
              <span className="settings-section-icon">
                <BellRing size={17} />
              </span>
            </div>
            <div className="preference-list">
              {[
                [
                  'renewalReminders',
                  'Renewal reminders',
                  'A heads-up before a subscription renews.',
                ],
                [
                  'monthlySummary',
                  'Monthly spending summary',
                  'A quick recap of your recurring spend.',
                ],
                [
                  'reviewNudges',
                  'Review nudges',
                  'A reminder when a plan has not been reviewed recently.',
                ],
              ].map(([key, title, hint]) => (
                <div className="preference-row" key={key}>
                  <span>
                    <b>{title}</b>
                    <small>{hint}</small>
                  </span>
                  <button
                    type="button"
                    className={`switch ${preferences[key] ? 'on' : ''}`}
                    aria-label={`${preferences[key] ? 'Disable' : 'Enable'} ${title}`}
                    role="switch"
                    aria-checked={preferences[key]}
                    onClick={() => updatePreference(key)}
                  >
                    <i />
                  </button>
                </div>
              ))}
            </div>
            <p className="settings-hint">Preferences are stored on this device.</p>
          </section>
        </div>
      </div>
    </>
  );
}

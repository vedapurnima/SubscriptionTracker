import { useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useOutletContext } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import {
  AnalyticsPage,
  AuthPage,
  CalendarPage,
  DashboardPage,
  SettingsPage,
  SubscriptionFormPage,
  SubscriptionsPage,
} from './pages/index';
import { analyticsApi, authApi, subscriptionsApi } from './api';
import { normalizeCurrency } from './data';
import './styles.css';

const readStore = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const parseAmount = (value) => {
  const number = Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(number) ? number : 0;
};

export const mapSubscription = (record) => ({
  id: record.subscription_id,
  name: record.name,
  category: record.category,
  amount: parseAmount(record.amount),
  currency: normalizeCurrency(record.currency),
  cycle: record.billing_cycle || 'Monthly',
  startDate: record.start_date || '',
  nextDate: record.next_payment_date || '',
  status: record.status || 'Active',
  lastReviewed: record.last_reviewed_date || '',
  color: record.color || '#608872',
  initials: record.initials || record.name?.trim().slice(0, 1).toUpperCase() || '?',
});

const subscriptionPayload = (item) => ({
  name: item.name,
  category: item.category,
  amount: item.amount,
  currency: item.currency,
  billing_cycle: item.cycle,
  start_date: item.startDate,
  next_payment_date: item.nextDate,
  status: item.status,
  last_reviewed_date: item.lastReviewed,
});

function ProtectedRoute({ signedIn, loading, children }) {
  if (loading)
    return (
      <div className="loading-page">
        <span className="spin">Loading</span>
      </div>
    );
  return signedIn ? children : <Navigate to="/login" replace />;
}

function RoutedApp() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [spendingTrend, setSpendingTrend] = useState([]);
  const [theme, setTheme] = useState(() => readStore('subtrack.theme', 'light'));
  const [profile, setProfile] = useState({ name: '', email: '' });
  const [notice, setNotice] = useState('');
  const [searchText, setSearchText] = useState('');
  const [showAddSubscriptionPrompt, setShowAddSubscriptionPrompt] = useState(false);
  const [signedIn, setSignedIn] = useState(Boolean(localStorage.getItem('subtrack.access_token')));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('subtrack.access_token')));
  const [error, setError] = useState('');

  const refreshSubscriptions = async () => {
    setError('');
    try {
      const [subscriptionsResponse, analyticsResponse] = await Promise.all([
        subscriptionsApi.list(),
        analyticsApi.get(),
      ]);
      setSubscriptions((subscriptionsResponse.data || []).map(mapSubscription));
      const history =
        analyticsResponse.data.monthly_spend_history_by_currency ||
        (analyticsResponse.data.monthly_spend_history || []).map((month) => ({
          month: month.month,
          INR: month.amount,
          USD: 0,
        }));
      setSpendingTrend(
        history.map((month) => ({
          ...month,
          INR: Number(month.INR || 0),
          USD: Number(month.USD || 0),
        })),
      );
    } catch (requestError) {
      setSubscriptions([]);
      setSpendingTrend([]);
      setError(requestError.response?.data?.detail || 'Could not load your subscriptions.');
    }
  };

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      const token = localStorage.getItem('subtrack.access_token');
      if (!token) {
        setLoading(false);
        setSignedIn(false);
        return;
      }
      try {
        const response = await authApi.me();
        if (!active) return;
        setProfile({ name: response.data.name, email: response.data.email });
        setSignedIn(true);
        await refreshSubscriptions();
      } catch {
        if (!active) return;
        localStorage.removeItem('subtrack.access_token');
        setSignedIn(false);
        setSubscriptions([]);
        setSpendingTrend([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    initialize();
    return () => {
      active = false;
    };
  }, []);

  const createSubscription = async (item) => {
    const response = await subscriptionsApi.create(subscriptionPayload(item));
    const created = mapSubscription(response.data);
    setSubscriptions((current) => [...current, created]);
    await refreshSubscriptions();
    return created;
  };
  const updateSubscription = async (id, item) => {
    const response = await subscriptionsApi.update(id, subscriptionPayload(item));
    const updated = mapSubscription(response.data);
    setSubscriptions((current) =>
      current.map((subscription) => (subscription.id === id ? updated : subscription)),
    );
    await refreshSubscriptions();
  };
  const removeSubscription = async (id) => {
    await subscriptionsApi.remove(id);
    setSubscriptions((current) => current.filter((item) => item.id !== id));
  };
  const setColorMode = (mode) => {
    setTheme(mode);
    localStorage.setItem('subtrack.theme', JSON.stringify(mode));
  };
  const updateProfile = (next) => setProfile(next);
  const dismissNotice = () => setNotice('');
  const context = useMemo(
    () => ({
      subscriptions,
      setSubscriptions,
      spendingTrend,
      refreshSubscriptions,
      showAddSubscriptionPrompt,
      setShowAddSubscriptionPrompt,
      createSubscription,
      updateSubscription,
      removeSubscription,
      loading,
      error,
      theme,
      setTheme: setColorMode,
      profile,
      setProfile: updateProfile,
      notice,
      setNotice,
      dismissNotice,
      searchText,
      setSearchText,
      signedIn,
      setSignedIn,
    }),
    [
      subscriptions,
      spendingTrend,
      showAddSubscriptionPrompt,
      theme,
      profile,
      notice,
      searchText,
      signedIn,
      loading,
      error,
    ],
  );

  return (
    <div className={`app-root theme-${theme}`}>
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" {...context} />} />
        <Route path="/register" element={<AuthPage mode="register" {...context} />} />
        <Route
          element={
            <ProtectedRoute signedIn={signedIn} loading={loading}>
              <AppShell {...context} />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage {...context} />} />
          <Route path="subscriptions" element={<SubscriptionsPage {...context} />} />
          <Route path="subscriptions/new" element={<SubscriptionFormPage {...context} />} />
          <Route path="subscriptions/:id/edit" element={<SubscriptionFormPage {...context} />} />
          <Route path="analytics" element={<AnalyticsPage {...context} />} />
          <Route path="calendar" element={<CalendarPage {...context} />} />
          <Route path="settings" element={<SettingsPage {...context} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </div>
  );
}

export function useSubTrack() {
  return useOutletContext();
}

export default function App() {
  return <RoutedApp />;
}

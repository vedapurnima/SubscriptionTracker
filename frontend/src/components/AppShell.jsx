import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, BarChart3, Bell, CalendarDays, Check, ChevronDown, CircleHelp, Command, LayoutDashboard, LogOut, Menu, Moon, Search, Settings, Sun, X, CreditCard } from 'lucide-react';
import { dateLabel, daysUntil } from '../data';

const navGroups = [
  { label: 'WORKSPACE', items: [{ to: '/', label: 'Overview', icon: LayoutDashboard }, { to: '/subscriptions', label: 'Subscriptions', icon: CreditCard }, { to: '/analytics', label: 'Analytics', icon: BarChart3 }, { to: '/calendar', label: 'Renewal calendar', icon: CalendarDays }] },
  { label: 'PREFERENCES', items: [{ to: '/settings', label: 'Settings', icon: Settings }] },
];

const titles = { '/': 'Overview', '/subscriptions': 'Subscriptions', '/analytics': 'Analytics', '/calendar': 'Renewal calendar', '/settings': 'Settings', '/subscriptions/new': 'Add subscription' };

export function AppShell(props) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { subscriptions, theme, setTheme, profile, searchText, setSearchText, setSignedIn, notice, dismissNotice } = props;
  const due = subscriptions.filter((s) => s.status === 'Active' && daysUntil(s.nextDate) >= 0 && daysUntil(s.nextDate) <= 30).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const pageTitle = pathname.includes('/edit') ? 'Edit subscription' : titles[pathname] || 'SubTrack';
  const profileName = profile.name?.trim() || 'My workspace';
  const profileInitial = profileName.slice(0, 1).toUpperCase();

  useEffect(() => {
    if (!noticeOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('.notification-button, .notification-popover')
      ) {
        setNoticeOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [noticeOpen]);

  const signOut = () => { setSignedIn(false); localStorage.removeItem('subtrack.access_token'); navigate('/login'); };
  const openSearch = (event) => {
    setSearchText(event.target.value);
    if (event.target.value && pathname !== '/subscriptions') navigate('/subscriptions');
  };

  return (
    <div className="workspace">
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Link to="/" className="brand-mark"><span className="mark-icon"><Activity size={18} strokeWidth={2.6} /></span><span>subtrack</span></Link><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button></div>
        <div className="workspace-switch"><div className="workspace-avatar">{profileInitial}</div><div className="workspace-copy"><strong>{profileName}'s workspace</strong><span>Personal plan</span></div><ChevronDown size={15} /></div>
        <nav className="side-nav" aria-label="Main navigation">
          {navGroups.map((group) => <div className="nav-group" key={group.label}><p className="nav-label">{group.label}</p>{group.items.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'Subscriptions' && <span className="nav-count">{subscriptions.length}</span>}</NavLink>)}</div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="upgrade-card"><div className="upgrade-icon"><Command size={16} /></div><strong>Make room to grow</strong><p>Track all your recurring expenses in one place.</p><button onClick={() => navigate('/settings')}>Explore settings <span>↗</span></button></div>
          <button className="help-link" onClick={() => window.alert('Use Settings to manage your account and preferences.')}><CircleHelp size={17} /> Help & support</button>
          <div className="sidebar-foot">SUBTRACK <span>v0.2.0</span></div>
        </div>
      </aside>
      <section className="main-column">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button menu-trigger" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button><span className="breadcrumbs">Workspace <span>/</span> <b>{pageTitle}</b></span></div>
          <div className="topbar-right">
            <label className="global-search"><Search size={16} /><input value={searchText} onChange={openSearch} placeholder="Search subscriptions" aria-label="Search subscriptions" /><kbd>⌘ K</kbd></label>
            <button className="icon-button theme-toggle" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
            <div className="popover-anchor"><button className={`icon-button notification-button ${noticeOpen ? 'selected' : ''}`} aria-label={`Renewal notifications, ${due.length} upcoming`} onClick={() => { setNoticeOpen(!noticeOpen); setProfileOpen(false); }}><Bell size={18} />{due.length > 0 && <i />}</button>{noticeOpen && <div className="popover notification-popover"><div className="popover-head"><strong>Upcoming renewals</strong><span>{due.length} in 30 days</span></div>{due.length ? due.slice(0, 4).map((item) => <button key={item.id} className="notice-row" onClick={() => { navigate('/calendar'); setNoticeOpen(false); }}><span className="service-avatar small" style={{ '--service-color': item.color }}>{item.initials}</span><span><b>{item.name}</b><small>{dateLabel(item.nextDate)} · {daysUntil(item.nextDate) === 0 ? 'Today' : `${daysUntil(item.nextDate)} days`}</small></span></button>) : <p className="popover-empty">You're all caught up.</p>}<button className="popover-link" onClick={() => { navigate('/calendar'); setNoticeOpen(false); }}>View renewal calendar <span>→</span></button></div>}</div>
            <div className="popover-anchor"><button className="user-menu" onClick={() => { setProfileOpen(!profileOpen); setNoticeOpen(false); }} aria-label="Open profile menu"><span className="user-avatar">{(profile.name || 'A').slice(0, 1).toUpperCase()}</span><ChevronDown size={14} /></button>{profileOpen && <div className="popover profile-popover"><div className="profile-summary"><b>{profile.name}</b><span>{profile.email}</span></div><button onClick={() => { navigate('/settings'); setProfileOpen(false); }}><Settings size={15} /> Settings</button><button onClick={signOut}><LogOut size={15} /> Sign out</button></div>}</div>
          </div>
        </header>
        <main className="page-content"><Outlet context={props} /></main>
        {notice && <button className="toast" role="status" onClick={dismissNotice}><span><Check size={14} /></span>{notice}<X size={15} /></button>}
        <footer className="main-footer"><span>© 2026 SubTrack</span><span>Live workspace · Google Sheets</span></footer>
      </section>
    </div>
  );
}

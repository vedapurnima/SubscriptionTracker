import { ArrowDownRight, ArrowUpRight, ChevronRight, CircleAlert } from 'lucide-react';
import { money, supportedCurrencies } from '../data';

export function PageHeading({ eyebrow, title, description, action, className = '' }) {
  return <div className={`page-heading ${className}`}><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="page-description">{description}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

export function StatCard({ label, value, change, trend = 'up', icon: Icon, tint = 'mint', detail }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tint}`}><Icon size={17} strokeWidth={1.8} /></span></div><strong className="stat-value">{value}</strong><div className="stat-foot"><span className={`trend ${trend}`}>{trend === 'down' ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}{change}</span><span>{detail}</span></div></article>;
}

export function ServiceMark({ item, size = 'normal' }) {
  return <span className={`service-avatar ${size}`} style={{ '--service-color': item.color || '#769487' }}>{item.initials || item.name?.slice(0, 1) || '?'}<span className="service-dot" /></span>;
}

export function EmptyState({ title, description, action, icon: Icon = CircleAlert }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong><p>{description}</p>{action}</div>;
}

export function PanelHeading({ title, subtitle, action }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="panel-action">{action}</div>}</div>;
}

export function InlineLink({ children, onClick }) { return <button className="text-link" onClick={onClick}>{children}<ChevronRight size={15} /></button>; }

export function getFirstName(name = '') { return name.trim().split(/\s+/)[0] || 'there'; }

export function CurrencyTotals({ totals, className = '' }) {
  const currencies = supportedCurrencies.filter((currency) => currency in totals);
  const visibleCurrencies = currencies.length ? currencies : ['INR'];
  return (
    <span className={`currency-totals ${className}`}>
      {visibleCurrencies.map((currency) => (
        <span key={currency}>{money(totals[currency] || 0, currency)}</span>
      ))}
    </span>
  );
}

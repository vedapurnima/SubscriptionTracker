import { isActive } from '../data';

export const SecondaryButton = ({ children, className = '', ...props }) => (
  <button className={`button button-secondary ${className}`} {...props}>
    {children}
  </button>
);

export const activeOnly = (items) => items.filter(isActive);

export const dateInputValue = (date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

export const dayBefore = (value) => {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() - 1);
  return dateInputValue(date);
};

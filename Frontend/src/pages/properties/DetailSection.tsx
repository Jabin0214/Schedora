import React from 'react';

interface DetailSectionProps {
  title: string;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
}

export const DetailSection: React.FC<DetailSectionProps> = ({ title, count, action, children }) => (
  <section className="tasks-block" aria-label={title}>
    <div className="tasks-block-head">
      <h2>{title}</h2>
      {count ? <span className="tasks-count">{count}</span> : null}
      {action && <span className="detail-action">{action}</span>}
    </div>
    {children}
  </section>
);

/** Label and value lines; lines without a value are left out. */
export const Facts: React.FC<{ items: [label: string, value: React.ReactNode][] }> = ({ items }) => {
  const filled = items.filter(([, value]) => value !== null && value !== undefined && value !== '');
  if (filled.length === 0) return <div className="tasks-empty">Not recorded</div>;
  return (
    <dl className="facts">
      {filled.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
};

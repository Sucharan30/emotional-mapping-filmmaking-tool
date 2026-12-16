import React from 'react';
import { SectionLabel } from './SectionLabel.jsx';

export function InsightCard({ eyebrow, title, children, className = '' }) {
  return (
    <section className={`em-insight-card ${className}`.trim()}>
      {eyebrow && <SectionLabel>{eyebrow}</SectionLabel>}
      {title && <h4 className="em-insight-title">{title}</h4>}
      <div className="em-insight-body">{children}</div>
    </section>
  );
}

export function Timeline({ items = [], emptyLabel = 'No sequential observations available.' }) {
  if (!items || items.length === 0) {
    return <p className="em-muted-copy">{emptyLabel}</p>;
  }
  return (
    <ol className="em-timeline">
      {items.map((item, idx) => (
        <li key={idx} className="em-timeline-item">
          <div className="em-timeline-marker">
            <span>{String(idx + 1).padStart(2, '0')}</span>
          </div>
          <div className="em-timeline-content">
            {item.label && <span className="em-timeline-label">{item.label}</span>}
            <p className="em-timeline-text">{item.text || item}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ChartContainer({ eyebrow, title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`em-chart-container ${className}`.trim()}>
      <div className="em-chart-header">
        <div>
          {eyebrow && <SectionLabel>{eyebrow}</SectionLabel>}
          {title && <h4 className="em-chart-title">{title}</h4>}
          {subtitle && <p className="em-chart-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="em-chart-actions">{actions}</div>}
      </div>
      <div className="em-chart-body">{children}</div>
    </section>
  );
}

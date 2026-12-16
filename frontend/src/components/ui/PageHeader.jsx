import React from 'react';
import { SectionLabel } from './SectionLabel.jsx';

export function PageHeader({ eyebrow, title, subtitle, actions, className = '' }) {
  return (
    <header className={`em-page-header ${className}`.trim()}>
      <div className="em-page-header-copy">
        {eyebrow && <SectionLabel>{eyebrow}</SectionLabel>}
        <h1 className="em-page-title">{title}</h1>
        {subtitle && <p className="em-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="em-page-header-actions">{actions}</div>}
    </header>
  );
}

export default PageHeader;

/**
 * components/common/EmptyState.jsx — Empty State Cards and CTAs.
 */

import React from 'react';

export default function EmptyState({ eyebrow = 'STUDIO NOTICE', icon, title, subtitle, actionLabel, onAction }) {
  return (
    <div className="empty-state-card">
      {eyebrow && <span className="em-section-label">{eyebrow}</span>}
      {icon && <div className="empty-icon" aria-hidden="true">{icon}</div>}
      <h3 className="empty-title">{title}</h3>
      {subtitle && <p className="empty-subtitle">{subtitle}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn-primary cta-btn" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

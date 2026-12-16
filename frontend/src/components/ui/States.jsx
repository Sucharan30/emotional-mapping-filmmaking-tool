import React from 'react';

export function LoadingState({ message = 'Loading studio archives...', size = 'medium' }) {
  return (
    <div className={`em-loading-state loading-${size}`} role="status" aria-live="polite">
      <div className="em-reel-loader" aria-hidden="true">
        <span className="em-reel-ring" />
        <span className="em-reel-core" />
      </div>
      {message && <p className="em-state-message">{message}</p>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to Load Data',
  message,
  onRetry,
  retryLabel = 'Try Again',
  secondaryAction,
}) {
  return (
    <div className="em-error-state" role="alert">
      <div className="em-state-badge em-state-badge-danger">ERROR</div>
      <h3 className="em-state-title">{title}</h3>
      {message && <p className="em-state-subtitle">{message}</p>}
      <div className="em-state-actions">
        {onRetry && (
          <button type="button" className="btn-secondary" onClick={onRetry}>
            {retryLabel}
          </button>
        )}
        {secondaryAction}
      </div>
    </div>
  );
}

export function EmptyStateCard({
  eyebrow = 'EMPTY',
  title,
  subtitle,
  actionLabel,
  onAction,
  secondaryAction,
}) {
  return (
    <div className="em-empty-card">
      {eyebrow && <span className="em-section-label">{eyebrow}</span>}
      <h3 className="em-state-title">{title}</h3>
      {subtitle && <p className="em-state-subtitle">{subtitle}</p>}
      {(actionLabel || secondaryAction) && (
        <div className="em-state-actions">
          {actionLabel && onAction && (
            <button type="button" className="btn-primary" onClick={onAction}>
              {actionLabel}
            </button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

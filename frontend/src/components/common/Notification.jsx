/**
 * components/common/Notification.jsx — Toast Notifications.
 */

import React from 'react';

export default function Notification({ notification, onDismiss }) {
  if (!notification) return null;

  const { type = 'info', message, details } = notification;

  return (
    <div className={`toast-notification toast-${type}`}>
      <div className="toast-icon">
        {type === 'success' && '✅'}
        {type === 'error' && '⚠️'}
        {type === 'info' && 'ℹ️'}
      </div>
      <div className="toast-content">
        <div className="toast-message">{message}</div>
        {details && <div className="toast-details">{details}</div>}
      </div>
      <button className="toast-close" onClick={onDismiss}>
        ✕
      </button>
    </div>
  );
}

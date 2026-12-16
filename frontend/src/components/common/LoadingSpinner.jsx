/**
 * components/common/LoadingSpinner.jsx — Editorial Film Reel Loading Indicator.
 */

import React from 'react';

export default function LoadingSpinner({ message = 'Analyzing cinematic parameters...', size = 'medium' }) {
  return (
    <div className={`loading-container loading-${size}`} role="status" aria-live="polite">
      <div className="film-reel-spinner" aria-hidden="true">
        <div className="reel-circle">
          <div className="reel-hole h1" />
          <div className="reel-hole h2" />
          <div className="reel-hole h3" />
          <div className="reel-hole h4" />
        </div>
      </div>
      {message && <p className="loading-message">{message}</p>}
    </div>
  );
}

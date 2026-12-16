import React, { useState, useEffect } from 'react';

/**
 * Displays a local or remote cinematic still with an atmospheric
 * SVG/gradient fallback frame if an image fails to load.
 */
export function CinematicMedia({ src, alt, badge, className = '', aspect = '16/10' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div
      className={`em-media-frame ${className}`.trim()}
      style={{ aspectRatio: aspect }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          className="em-media-img"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="em-media-fallback" aria-label={alt}>
          <div className="em-media-fallback-rings" />
          <span className="em-media-fallback-label">{alt || 'CINEMATIC FRAME'}</span>
        </div>
      )}
      <div className="em-media-scrim" />
      {badge && <div className="em-media-badge">{badge}</div>}
    </div>
  );
}

export function CinematicCard({
  children,
  selected = false,
  interactive = false,
  className = '',
  ...props
}) {
  return (
    <div
      className={`em-cinematic-card ${interactive ? 'is-interactive' : ''} ${
        selected ? 'is-selected' : ''
      } ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export default CinematicCard;

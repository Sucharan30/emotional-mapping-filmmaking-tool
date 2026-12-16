import React from 'react';
import { CinematicCard, CinematicMedia } from './CinematicCard.jsx';

export function EmotionCard({
  emotionKey,
  title,
  subtitle,
  image,
  selected = false,
  onSelect,
}) {
  return (
    <CinematicCard
      selected={selected}
      interactive
      className="em-emotion-card"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => onSelect && onSelect(emotionKey)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onSelect) onSelect(emotionKey);
        }
      }}
    >
      <CinematicMedia
        src={image}
        alt={title}
        badge={selected ? 'SELECTED TARGET' : null}
        aspect="16/10"
      />
      <div className="em-emotion-card-body">
        <div className="em-emotion-title-row">
          <h3 className="em-emotion-title">{title}</h3>
          <span className={`em-select-indicator ${selected ? 'is-active' : ''}`} aria-hidden="true">
            {selected ? '✓' : '○'}
          </span>
        </div>
        <p className="em-emotion-subtitle">{subtitle}</p>
      </div>
    </CinematicCard>
  );
}

export default EmotionCard;

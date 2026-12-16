import React from 'react';
import { CinematicCard } from './CinematicCard.jsx';

export function PersonaCard({ persona, selected = false, onToggle }) {
  const familiarity = persona.film_familiarity || 'Regular';
  return (
    <CinematicCard
      selected={selected}
      interactive
      className="em-persona-card"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => onToggle && onToggle(persona.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onToggle) onToggle(persona.id);
        }
      }}
    >
      <div className="em-persona-top">
        <div className="em-persona-identity">
          <span className={`em-select-indicator ${selected ? 'is-active' : ''}`} aria-hidden="true">
            {selected ? '✓' : '○'}
          </span>
          <div>
            <h4 className="em-persona-name">{persona.name}</h4>
            <span className="em-persona-meta-line">
              {persona.age_range || 'Adult'} • {persona.region || 'Global'} • {persona.language || 'English'}
            </span>
          </div>
        </div>
        <span className={`badge-familiarity fam-${familiarity.toLowerCase()}`}>
          {familiarity}
        </span>
      </div>

      {persona.cultural_context && (
        <p className="em-persona-culture">{persona.cultural_context}</p>
      )}
      {persona.description && (
        <p className="em-persona-desc">{persona.description}</p>
      )}
    </CinematicCard>
  );
}

export default PersonaCard;

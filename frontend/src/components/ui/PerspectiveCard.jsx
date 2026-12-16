import React from 'react';
import { CinematicCard, CinematicMedia } from './CinematicCard.jsx';

function formatBudgetFit(level) {
  switch (level) {
    case 'good_fit':
      return { label: 'Budget Fit', cls: 'fit-good' };
    case 'stretch':
      return { label: 'Budget Stretch', cls: 'fit-stretch' };
    case 'beyond_budget':
      return { label: 'Exceeds Budget', cls: 'fit-beyond' };
    default:
      return { label: level || 'Balanced', cls: '' };
  }
}

export function PerspectiveCard({
  recommendation,
  rank,
  image,
  categoryLabel = 'CINEMATOGRAPHY SETUP',
  kbTechniques = [],
  compared = false,
  selected = false,
  onToggleCompare,
  onSelectGuide,
}) {
  const budget = formatBudgetFit(recommendation.budget_fit);
  const complexity = recommendation.production_complexity_level || 'Medium';

  return (
    <CinematicCard
      selected={selected}
      interactive
      className="em-perspective-card"
    >
      <CinematicMedia
        src={image}
        alt={recommendation.perspective_name}
        badge={`RANK #${String(rank).padStart(2, '0')}`}
        aspect="16/10"
      />

      <div className="em-perspective-body">
        <div className="em-perspective-meta">
          <span className="em-section-label">{categoryLabel}</span>
          <div className="em-perspective-badges">
            <span className={`badge-complexity comp-${complexity.toLowerCase()}`}>
              {complexity} Complexity
            </span>
            <span className={`badge-fit ${budget.cls}`}>{budget.label}</span>
          </div>
        </div>

        <h3 className="em-perspective-title">{recommendation.perspective_name}</h3>

        <p className="em-perspective-reasoning">{recommendation.reasoning}</p>

        {kbTechniques.length > 0 && (
          <div className="em-kb-inline-tags">
            {kbTechniques.slice(0, 3).map((tech) => (
              <span key={tech.id} className="em-kb-pill">
                {tech.technique_name}
              </span>
            ))}
          </div>
        )}

        <div className="em-perspective-actions">
          {onToggleCompare && (
            <label className="em-compare-toggle">
              <input
                type="checkbox"
                checked={compared}
                onChange={() => onToggleCompare(recommendation)}
              />
              <span>Compare</span>
            </label>
          )}
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => onSelectGuide && onSelectGuide(recommendation)}
          >
            Visual Guide →
          </button>
        </div>
      </div>
    </CinematicCard>
  );
}

export default PerspectiveCard;

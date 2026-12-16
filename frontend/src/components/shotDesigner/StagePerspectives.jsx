import React from 'react';
import { getPerspectiveImage } from '../../assets/cinematic/index.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { PerspectiveCard } from '../ui/PerspectiveCard.jsx';
import { EmptyStateCard } from '../ui/States.jsx';

export default function StagePerspectives({
  recommendations = [],
  kbMap = {},
  modelUsed,
  targetEmotion,
  compareIds = [],
  showComparison,
  regenerating,
  onToggleCompare,
  onToggleShowComparison,
  onSelectGuide,
  onBackToScene,
  onRegenerate,
  onOpenKB,
}) {
  const comparedItems = recommendations.filter((rec, idx) =>
    compareIds.includes(rec.id || idx + 1)
  );

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 03 • CINEMATOGRAPHIC OPTIONS"
        title={
          <>
            Different perspectives, <em>different emotions</em>.
          </>
        }
        subtitle={`AI-synthesized framing and blocking approaches ranked for "${targetEmotion || 'target emotion'}" and grounded in your Cinematography Knowledge Base.`}
        actions={
          <div className="em-header-btn-group">
            <button
              type="button"
              className={`btn-secondary ${showComparison ? 'is-active' : ''}`}
              onClick={onToggleShowComparison}
              disabled={recommendations.length < 2}
            >
              {showComparison
                ? 'Hide Comparison'
                : `Compare Perspectives (${compareIds.length}/2)`}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onRegenerate}
              disabled={regenerating}
            >
              {regenerating ? 'Regenerating...' : '↻ Regenerate Setups'}
            </button>
            <button type="button" className="btn-secondary" onClick={onBackToScene}>
              ← Edit Scene
            </button>
          </div>
        }
      />

      {modelUsed?.toLowerCase().includes('mock') && (
        <div className="mock-provider-callout">
          ⚠️ Development preview output from <code>MockLLMProvider</code> (<code>LLM_PROVIDER=mock</code>). Set <code>LLM_PROVIDER=gemini</code> in root <code>.env</code> for live Gemini recommendations.
        </div>
      )}

      {recommendations.length === 0 ? (
        <EmptyStateCard
          eyebrow="NO PERSPECTIVES GENERATED"
          title="No Camera Perspectives Available Yet"
          subtitle="Generate shot setups from your scene description to receive ranked cinematographic perspectives."
          actionLabel="Generate Perspectives →"
          onAction={onRegenerate}
        />
      ) : (
        <>
          <div className="em-recs-meta-strip">
            <span className="em-muted-copy">
              Showing <strong>{recommendations.length}</strong> persisted camera setups
              {modelUsed ? ` • Model: ${modelUsed}` : ''}
            </span>
            <button type="button" className="btn-link-subtle" onClick={onOpenKB}>
              Inspect Grounded Knowledge Base →
            </button>
          </div>

          {showComparison && comparedItems.length >= 2 && (
            <div className="em-compare-drawer">
              <div className="em-compare-header">
                <div>
                  <SectionLabel>SIDE-BY-SIDE PERSPECTIVE COMPARISON</SectionLabel>
                  <h3 className="em-compare-title">Evaluating Selected Setups</h3>
                </div>
                <button type="button" className="btn-link-subtle" onClick={onToggleShowComparison}>
                  Close Comparison ✕
                </button>
              </div>

              <div className="em-compare-grid">
                {comparedItems.slice(0, 2).map((rec, i) => {
                  const kbNames = (rec.knowledge_base_ids || [])
                    .map((id) => kbMap[String(id)]?.technique_name || `KB #${id}`)
                    .join(', ');
                  return (
                    <div key={rec.id || i} className="em-compare-col">
                      <SectionLabel>RANK #{rec.rank || i + 1}</SectionLabel>
                      <h4 className="em-compare-col-title">{rec.perspective_name}</h4>
                      <dl className="em-compare-specs">
                        <div>
                          <dt>Emotional &amp; Visual Logic</dt>
                          <dd>{rec.reasoning}</dd>
                        </div>
                        <div>
                          <dt>Production Complexity</dt>
                          <dd>
                            <strong>{rec.production_complexity_level}</strong> —{' '}
                            {rec.production_complexity_reason}
                          </dd>
                        </div>
                        <div>
                          <dt>Budget Alignment</dt>
                          <dd>
                            <strong>{rec.budget_fit}</strong> — {rec.budget_fit_reason}
                          </dd>
                        </div>
                        <div>
                          <dt>Context Caveat</dt>
                          <dd>{rec.context_caveat || 'No specific caveat noted.'}</dd>
                        </div>
                        <div>
                          <dt>Grounded KB Techniques</dt>
                          <dd>{kbNames || 'General cinematography grammar'}</dd>
                        </div>
                      </dl>
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => onSelectGuide(rec)}
                      >
                        Open Visual Guide →
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showComparison && comparedItems.length < 2 && (
            <div className="warning-banner-callout" style={{ marginBottom: '1.25rem' }}>
              Select the <strong>Compare</strong> checkbox on any two perspective cards below to inspect them side-by-side.
            </div>
          )}

          <div className="em-perspectives-grid">
            {recommendations.map((rec, idx) => {
              const rank = rec.rank || idx + 1;
              const recKey = rec.id || rank;
              const kbTechniques = (rec.knowledge_base_ids || [])
                .map((id) => kbMap[String(id)])
                .filter(Boolean);

              return (
                <PerspectiveCard
                  key={recKey}
                  recommendation={rec}
                  rank={rank}
                  image={getPerspectiveImage(rec, rank)}
                  categoryLabel={
                    kbTechniques[0]?.category
                      ? `${kbTechniques[0].category.replace('_', ' ').toUpperCase()} SETUP`
                      : `PERSPECTIVE #${rank}`
                  }
                  kbTechniques={kbTechniques}
                  compared={compareIds.includes(recKey)}
                  onToggleCompare={() => onToggleCompare(recKey)}
                  onSelectGuide={() => onSelectGuide(rec)}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

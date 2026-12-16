import React, { useState, useEffect } from 'react';
import { getPerspectiveImage } from '../../assets/cinematic/index.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard, CinematicMedia } from '../ui/CinematicCard.jsx';
import { InsightCard } from '../ui/InsightCard.jsx';

export default function StageVisualGuide({
  recommendation,
  scene,
  project,
  kbMap = {},
  saving = false,
  savedAt = null,
  onSaveToProject,
  onBackToPerspectives,
  onOpenAudienceLens,
  onOpenKB,
}) {
  const [checkedSteps, setCheckedSteps] = useState({});

  useEffect(() => {
    setCheckedSteps({});
  }, [recommendation?.id, recommendation?.perspective_name]);

  if (!recommendation) return null;

  const rank = recommendation.rank || 1;
  const coverImg = getPerspectiveImage(recommendation, rank);
  const linkedKbItems = (recommendation.knowledge_base_ids || [])
    .map((id) => kbMap[String(id)])
    .filter(Boolean);

  const primaryKb = linkedKbItems[0];
  const focusMap = {
    character_a: 'Character A (Protagonist Subject)',
    character_b: 'Character B (Counterpart Focus)',
    neutral_observer: 'Neutral Observer (Third-Party Distance)',
  };

  const toggleChecklistItem = (index) => {
    setCheckedSteps((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  return (
    <div className="em-stage-section em-visual-guide-page">
      <PageHeader
        eyebrow={`STEP 04 • VISUAL EXECUTION GUIDE • RANK #${String(rank).padStart(2, '0')}`}
        title={recommendation.perspective_name}
        subtitle={`Cinematographic blueprint crafted for Scene #${scene?.id || '—'} in "${
          project?.name || 'Project'
        }" targeting ${(scene?.target_emotion || 'emotional').toUpperCase()}.`}
        actions={
          <div className="em-header-btn-group">
            <button type="button" className="btn-secondary" onClick={onBackToPerspectives}>
              ← Back to Perspectives
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={onSaveToProject}
              disabled={saving}
            >
              {saving ? 'Verifying Persistence...' : savedAt ? '✓ Saved to Project' : 'Save to Project'}
            </button>
          </div>
        }
      />

      {savedAt && (
        <div className="em-saved-confirm-banner">
          <span>
            ✓ Persisted in backend under <strong>{project?.name}</strong> (Scene #{scene?.id}). Last verified {savedAt}.
          </span>
          {onOpenAudienceLens && (
            <button
              type="button"
              className="btn-link-subtle"
              onClick={() => onOpenAudienceLens(scene?.id)}
            >
              Test Cut in Audience Lens →
            </button>
          )}
        </div>
      )}

      {/* Large Hero Frame */}
      <CinematicCard className="em-guide-hero-card">
        <CinematicMedia
          src={coverImg}
          alt={recommendation.perspective_name}
          badge={`${recommendation.production_complexity_level || 'Medium'} Complexity • ${
            recommendation.budget_fit === 'good_fit'
              ? 'Budget Fit'
              : recommendation.budget_fit || 'Standard'
          }`}
          aspect="21/9"
        />
      </CinematicCard>

      {/* Editorial Narrative & 3 Optical Coordinates */}
      <div className="em-guide-grid">
        <InsightCard eyebrow="DIRECTOR'S RATIONALE" title="Why this perspective works" className="em-guide-wide">
          <p className="em-editorial-lead">{recommendation.reasoning}</p>
        </InsightCard>

        <InsightCard eyebrow="CAMERA & STAGING" title="Viewer position">
          <p className="em-insight-copy">
            {primaryKb?.visual_characteristic ||
              `Framing anchors spatial placement using the ${recommendation.perspective_name} grammar described above.`}
          </p>
        </InsightCard>

        <InsightCard eyebrow="SUBJECT HIERARCHY" title="Character power & focus">
          <p className="em-insight-copy">
            <strong>Focus:</strong> {focusMap[scene?.character_focus] || scene?.character_focus || 'Balanced framing'}
          </p>
          {primaryKb?.context_note && (
            <p className="em-insight-subcopy">{primaryKb.context_note}</p>
          )}
        </InsightCard>

        <InsightCard eyebrow="PSYCHOLOGICAL TARGET" title="Emotional attention">
          <p className="em-insight-copy">
            <strong>Intended Feel:</strong>{' '}
            <span style={{ textTransform: 'capitalize' }}>
              {scene?.target_emotion || 'Emotional'}
            </span>
          </p>
          <p className="em-insight-subcopy">
            {linkedKbItems.length > 0
              ? `Draws upon ${linkedKbItems.map((k) => k.technique_name).join(', ')} (${
                  primaryKb?.potential_emotions?.join(', ') || 'expressive alignment'
                }).`
              : 'Sustains audience gaze alignment cleanly with your narrative conflict.'}
          </p>
        </InsightCard>
      </div>

      {/* Checklist + Execution Notes */}
      <div className="em-two-col-workflow" style={{ marginTop: '1.5rem' }}>
        <CinematicCard className="em-form-panel">
          <SectionLabel>SET PREPARATION</SectionLabel>
          <h3 className="em-card-heading">Visual Execution Checklist</h3>
          <p className="em-muted-copy" style={{ marginBottom: '1rem' }}>
            Check off lighting, framing, and blocking deliverables during camera prep.
          </p>

          <ul className="em-visual-checklist">
            {(recommendation.visual_checklist || []).map((step, idx) => {
              const checked = Boolean(checkedSteps[idx]);
              return (
                <li
                  key={idx}
                  className={`em-checklist-row ${checked ? 'is-checked' : ''}`}
                  onClick={() => toggleChecklistItem(idx)}
                >
                  <span className="em-check-box" aria-hidden="true">
                    {checked ? '✓' : String(idx + 1)}
                  </span>
                  <span className="em-check-text">{step}</span>
                </li>
              );
            })}
          </ul>
        </CinematicCard>

        <div className="em-workflow-side-col">
          <CinematicCard className="em-form-panel">
            <SectionLabel>SHOT EXECUTION GUIDANCE</SectionLabel>
            <h3 className="em-card-heading">Production &amp; Logistics</h3>

            <dl className="em-summary-specs">
              <div>
                <dt>Complexity Notes</dt>
                <dd>
                  <strong>{recommendation.production_complexity_level}</strong>:{' '}
                  {recommendation.production_complexity_reason}
                </dd>
              </div>
              <div>
                <dt>Budget Alignment</dt>
                <dd>{recommendation.budget_fit_reason || recommendation.budget_fit}</dd>
              </div>
              {recommendation.context_caveat && (
                <div>
                  <dt>Director Caveat</dt>
                  <dd className="text-warning">{recommendation.context_caveat}</dd>
                </div>
              )}
              {primaryKb?.equipment_needs && (
                <div>
                  <dt>Recommended Equipment</dt>
                  <dd>{primaryKb.equipment_needs}</dd>
                </div>
              )}
            </dl>

            {linkedKbItems.length > 0 && (
              <div className="em-grounded-kb-box">
                <SectionLabel>GROUNDED KB REFERENCES</SectionLabel>
                <div className="em-kb-chips-wrap">
                  {linkedKbItems.map((kb) => (
                    <button
                      key={kb.id}
                      type="button"
                      className="kb-ref-chip"
                      onClick={onOpenKB}
                      title={kb.visual_characteristic}
                    >
                      {kb.technique_name} ({kb.category})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="em-guide-footer-ctas">
              <button
                type="button"
                className="btn-primary em-full-width"
                onClick={onSaveToProject}
                disabled={saving}
              >
                {saving ? 'Verifying Saved Record...' : 'Save to Project'}
              </button>
              {onOpenAudienceLens && (
                <button
                  type="button"
                  className="btn-secondary em-full-width"
                  onClick={() => onOpenAudienceLens(scene?.id)}
                >
                  Evaluate Filmed Cut in Audience Lens →
                </button>
              )}
            </div>
          </CinematicCard>
        </div>
      </div>
    </div>
  );
}

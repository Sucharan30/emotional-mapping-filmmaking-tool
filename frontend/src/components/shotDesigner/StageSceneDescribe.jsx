import React, { useRef, useState } from 'react';
import { getEmotionMeta } from '../../assets/cinematic/index.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard, CinematicMedia } from '../ui/CinematicCard.jsx';

const FOCUS_OPTIONS = [
  {
    id: 'character_a',
    title: 'Character A',
    hint: 'Anchor identification around the primary protagonist or initiating perspective.',
  },
  {
    id: 'character_b',
    title: 'Character B',
    hint: 'Center perception on the counterpart, respondent, or antagonist figure.',
  },
  {
    id: 'neutral_observer',
    title: 'Neutral Observer',
    hint: 'Maintain third-party observational distance without taking an emotional side.',
  },
];

const BUDGET_OPTIONS = [
  { id: 'low', label: 'Low Budget', hint: 'Minimal grip, practical lights, prime lens' },
  { id: 'medium', label: 'Medium Budget', hint: 'Standard indie package, dolly & controlled tungsten' },
  { id: 'high', label: 'High Budget', hint: 'Full studio grip, crane/Steadicam & specialized optics' },
];

export default function StageSceneDescribe({
  currentProject,
  projects,
  selectedEmotion,
  description,
  characterFocus,
  productionBudget,
  budgetNotes,
  submitting,
  isEditingExistingScene,
  onSelectProject,
  onOpenNewProject,
  onChangeDescription,
  onChangeFocus,
  onChangeBudget,
  onChangeBudgetNotes,
  onBackToEmotion,
  onGeneratePerspectives,
}) {
  const [referencePreviewUrl, setReferencePreviewUrl] = useState(null);
  const [referenceFileName, setReferenceFileName] = useState('');
  const refInput = useRef(null);

  const emotionMeta = getEmotionMeta(selectedEmotion);
  const trimmedLen = (description || '').trim().length;
  const isValidDesc = trimmedLen >= 10 && trimmedLen <= 2000;

  const handleRefChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
    setReferencePreviewUrl(URL.createObjectURL(file));
    setReferenceFileName(file.name);
  };

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 02 • DRAMATIC CONTEXT"
        title={
          <>
            Tell us about the <em>scene</em>.
          </>
        }
        subtitle="Describe what unfolds physically between characters so Shot Designer can ground camera placement in emotional intent."
        actions={
          <button type="button" className="btn-secondary" onClick={onBackToEmotion} disabled={submitting}>
            ← Change Emotion
          </button>
        }
      />

      <div className="em-two-col-workflow">
        {/* Left: Scene Input Form */}
        <div className="em-workflow-main-col">
          <CinematicCard className="em-form-panel">
            {!currentProject && (
              <div className="warning-banner-callout" style={{ marginBottom: '1.25rem' }}>
                <div>
                  <strong>No Project Selected:</strong> Select an existing project or create one to save your scene.
                </div>
                <button type="button" className="btn-primary btn-sm" onClick={onOpenNewProject}>
                  + New Project
                </button>
              </div>
            )}

            {projects?.length > 0 && (
              <div className="form-group">
                <div className="em-inline-label-row">
                  <label htmlFor="sd-project-select">Destination Film Project</label>
                  <button type="button" className="btn-link-subtle" onClick={onOpenNewProject}>
                    + Create Project
                  </button>
                </div>
                <select
                  id="sd-project-select"
                  className="input-select"
                  value={currentProject?.id || ''}
                  onChange={(e) => onSelectProject && onSelectProject(e.target.value)}
                  disabled={submitting}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <div className="em-inline-label-row">
                <label htmlFor="sd-scene-desc">Scene Narrative &amp; Spatial Action *</label>
                <span className={`em-char-counter ${trimmedLen < 10 ? 'is-short' : 'is-valid'}`}>
                  {trimmedLen} / 2000 chars {trimmedLen < 10 ? '(min 10)' : ''}
                </span>
              </div>
              <textarea
                id="sd-scene-desc"
                className="input-textarea em-scene-textarea"
                rows="5"
                placeholder="Detective Miller places an unopened envelope between them across the scarred steel table. Character B stares at her trembling hands without answering..."
                value={description}
                onChange={(e) => onChangeDescription(e.target.value)}
                maxLength={2000}
                disabled={submitting}
              />
              <span className="field-hint">
                Include spatial distance, posture, eye-line, and the shift in dramatic power.
              </span>
            </div>

            <div className="form-group">
              <label>Character Alignment &amp; Focal Subject</label>
              <div className="em-focus-cards-row">
                {FOCUS_OPTIONS.map((opt) => {
                  const isActive = characterFocus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`em-choice-tile ${isActive ? 'is-selected' : ''}`}
                      onClick={() => onChangeFocus(opt.id)}
                      disabled={submitting}
                    >
                      <span className="em-choice-title">{opt.title}</span>
                      <span className="em-choice-hint">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="sd-budget-tier">Production Budget Tier</label>
                <select
                  id="sd-budget-tier"
                  className="input-select"
                  value={productionBudget}
                  onChange={(e) => onChangeBudget(e.target.value)}
                  disabled={submitting}
                >
                  {BUDGET_OPTIONS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} — {b.hint}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="sd-budget-notes">Camera / Gear Constraints (Optional)</label>
                <input
                  id="sd-budget-notes"
                  type="text"
                  className="input-text"
                  maxLength={300}
                  placeholder="e.g. Handheld cinema body, 35mm prime, practical window light"
                  value={budgetNotes}
                  onChange={(e) => onChangeBudgetNotes(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            {/* Optional Local Visual Reference Preview */}
            <div className="form-group">
              <label>Visual Moodboard / Storyboard Frame (Optional Local Reference)</label>
              <div className="em-ref-upload-row">
                <input
                  ref={refInput}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleRefChange}
                />
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => refInput.current?.click()}
                  disabled={submitting}
                >
                  {referencePreviewUrl ? 'Replace Visual Reference' : '+ Attach Reference Still'}
                </button>
                {referenceFileName && (
                  <span className="em-muted-copy">{referenceFileName} (local preview)</span>
                )}
                {referencePreviewUrl && (
                  <button
                    type="button"
                    className="btn-link-danger"
                    onClick={() => {
                      URL.revokeObjectURL(referencePreviewUrl);
                      setReferencePreviewUrl(null);
                      setReferenceFileName('');
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              {referencePreviewUrl && (
                <div className="em-ref-preview-box">
                  <img src={referencePreviewUrl} alt="Visual storyboard reference" />
                </div>
              )}
              <span className="field-hint">
                Moodboard frames stay locally in your studio browser session as visual reference; AI shot generation grounds strictly on scene text, emotion, budget, and the backend Knowledge Base.
              </span>
            </div>
          </CinematicCard>
        </div>

        {/* Right: Emotional Goal Summary Panel */}
        <aside className="em-workflow-side-col">
          <CinematicCard className="em-goal-summary-card">
            <SectionLabel>EMOTIONAL GOAL SUMMARY</SectionLabel>
            <div className="em-summary-media-wrap">
              <CinematicMedia
                src={emotionMeta.image}
                alt={emotionMeta.title}
                badge={emotionMeta.title.toUpperCase()}
                aspect="16/10"
              />
            </div>

            <h3 className="em-goal-title">{emotionMeta.title}</h3>
            <p className="em-goal-sub">{emotionMeta.subtitle}</p>

            <dl className="em-summary-specs">
              <div>
                <dt>Project</dt>
                <dd>{currentProject?.name || 'None selected'}</dd>
              </div>
              <div>
                <dt>Character Focus</dt>
                <dd>
                  {FOCUS_OPTIONS.find((f) => f.id === characterFocus)?.title || characterFocus}
                </dd>
              </div>
              <div>
                <dt>Production Tier</dt>
                <dd style={{ textTransform: 'capitalize' }}>{productionBudget}</dd>
              </div>
              <div>
                <dt>Persistence Mode</dt>
                <dd>{isEditingExistingScene ? 'Update & Synthesize Setups' : 'Save Scene & Synthesize'}</dd>
              </div>
            </dl>

            <button
              type="button"
              className="btn-primary btn-lg em-full-width"
              onClick={onGeneratePerspectives}
              disabled={submitting || !currentProject || !isValidDesc}
            >
              {submitting ? 'Synthesizing Perspectives...' : 'Generate Perspectives →'}
            </button>

            {!isValidDesc && (
              <p className="em-validation-note">
                Write at least 10 characters describing the scene action to enable generation.
              </p>
            )}
          </CinematicCard>
        </aside>
      </div>
    </div>
  );
}

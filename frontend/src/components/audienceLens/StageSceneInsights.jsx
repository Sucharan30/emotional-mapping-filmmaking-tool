import React, { useMemo } from 'react';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { InsightCard, Timeline } from '../ui/InsightCard.jsx';
import LikertScale from '../common/LikertScale.jsx';
import { EmptyStateCard } from '../ui/States.jsx';

function buildDerivedSuggestions(scene, videoAnalysis, feedbackResults) {
  const suggestions = [];
  if (!feedbackResults || feedbackResults.length === 0) {
    if (videoAnalysis?.limitations) {
      suggestions.push({
        title: 'Clarify Visual Signal Under Ambiguity',
        detail: videoAnalysis.limitations,
      });
    }
    return suggestions;
  }

  const avg = (key) => {
    const vals = feedbackResults
      .map((f) => Number.parseFloat(f[key]))
      .filter((v) => Number.isFinite(v));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };

  const empathyAvg = avg('empathy_score');
  const powerAvg = avg('perceived_power_score');
  const blameAvg = avg('blame_score');
  const intensityAvg = avg('emotional_intensity_score');

  const spread = (key) => {
    const vals = feedbackResults
      .map((f) => Number.parseFloat(f[key]))
      .filter((v) => Number.isFinite(v));
    if (vals.length < 2) return 0;
    return Math.max(...vals) - Math.min(...vals);
  };

  if (scene?.target_emotion === 'empathy' && empathyAvg !== null && empathyAvg < 4.5) {
    suggestions.push({
      title: 'Strengthen Subjective Identification',
      detail: `Simulated empathy averaged ${empathyAvg.toFixed(1)}/7.0 for an Empathy-targeted scene. Consider tighter eye-level close-ups or lingering reaction beats in Shot Designer.`,
    });
  }

  if (empathyAvg !== null && blameAvg !== null && blameAvg > empathyAvg) {
    suggestions.push({
      title: 'Balance Moral Blame vs. Sympathy',
      detail: `Simulated blame attribution (${blameAvg.toFixed(1)}) exceeded empathy (${empathyAvg.toFixed(1)}). Shifting framing closer to ${
        scene?.character_focus || 'your focal character'
      }’s reaction can soften harsh culpability.`,
    });
  }

  if (powerAvg !== null && intensityAvg !== null && intensityAvg < 4.5) {
    suggestions.push({
      title: 'Amplify Dynamic Tension',
      detail: `Emotional intensity averaged ${intensityAvg.toFixed(1)}/7.0 while perceived power registered ${powerAvg.toFixed(1)}/7.0. Tighter lens compression or slower push-in pacing may raise stakes.`,
    });
  }

  const maxSpread = Math.max(
    spread('empathy_score'),
    spread('blame_score'),
    spread('perceived_power_score')
  );
  if (maxSpread >= 1.5) {
    suggestions.push({
      title: 'Cross-Cultural Divergence Detected',
      detail: `Selected audience personas diverged by up to ${maxSpread.toFixed(1)} Likert points. Run an empirical A/B survey across real human viewers in Module 3 before picture lock.`,
    });
  }

  if (videoAnalysis?.limitations) {
    suggestions.push({
      title: 'Multimodal Observation Caveat',
      detail: videoAnalysis.limitations,
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      title: 'Validate Emotional Consistency with Empirical Testing',
      detail: `Simulated cohorts aligned consistently (Empathy ${empathyAvg?.toFixed(1) ?? '—'}, Intensity ${intensityAvg?.toFixed(1) ?? '—'}). Create an A/B psychology experiment to test whether live viewers agree.`,
    });
  }

  return suggestions;
}

export default function StageSceneInsights({
  scene,
  videoAnalysis,
  feedbackResults = [],
  summary,
  modelUsed,
  onBackToAnalysis,
  onRefineShotDesigner,
  onNavigateToExperiments,
}) {
  const timelineItems = useMemo(() => {
    const cues = [];
    (videoAnalysis?.cinematography_observations || []).forEach((obs, i) => {
      cues.push({
        label: `CINEMATOGRAPHY BEAT ${String(i + 1).padStart(2, '0')}`,
        text: obs,
      });
    });
    (videoAnalysis?.character_dynamics || []).forEach((dyn, i) => {
      cues.push({
        label: `CHARACTER INTERACTION ${String(i + 1).padStart(2, '0')}`,
        text: dyn,
      });
    });
    return cues;
  }, [videoAnalysis]);

  const actionableSuggestions = useMemo(
    () => buildDerivedSuggestions(scene, videoAnalysis, feedbackResults),
    [scene, videoAnalysis, feedbackResults]
  );

  if (!videoAnalysis && feedbackResults.length === 0) {
    return (
      <div className="em-stage-section">
        <PageHeader
          eyebrow="STEP 04 • SCENE INSIGHTS"
          title={
            <>
              Scene <em>insights</em> &amp; synthesis
            </>
          }
          subtitle="Complete video analysis and audience simulation first to unlock full scene insights."
        />
        <EmptyStateCard
          eyebrow="INSIGHTS UNAVAILABLE"
          title="No Stored Analysis or Feedback Yet"
          subtitle="Upload a video clip and execute Gemini visual analysis + audience simulation to inspect insights."
          actionLabel="← Back to Analysis"
          onAction={onBackToAnalysis}
        />
      </div>
    );
  }

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 04 • COMPREHENSIVE SCENE INSIGHTS"
        title={
          <>
            Scene <em>insights</em> &amp; directorial recommendations
          </>
        }
        subtitle={`Grounded visual observations and persona-by-persona emotional appraisal for Scene #${
          scene?.id || '—'
        }.`}
        actions={
          <div className="em-header-btn-group">
            <button type="button" className="btn-secondary" onClick={onBackToAnalysis}>
              ← Back to Analysis
            </button>
            {onRefineShotDesigner && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onRefineShotDesigner(scene?.id)}
              >
                Refine in Shot Designer
              </button>
            )}
            {onNavigateToExperiments && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => onNavigateToExperiments(scene?.id)}
              >
                Test with Real Humans →
              </button>
            )}
          </div>
        }
      />

      {/* Epistemic reminder */}
      <div className="em-distinction-callout">
        <span className="em-distinction-badge">AI SYNTHESIS</span>
        <p>
          Insights combine multimodal scene observations with AI persona feedback (
          <strong>{modelUsed || 'Backend LLM'}</strong>). Validate hypotheses empirically in Psychology Experiments.
        </p>
      </div>

      {/* Main Emotional Interpretation & Visual Factors */}
      <div className="em-insights-top-grid">
        <InsightCard
          eyebrow="CORE INTERPRETATION"
          title="Main emotional interpretation"
          className="em-insight-featured"
        >
          <p className="em-editorial-lead">
            {summary || videoAnalysis?.visual_summary || 'No summary generated.'}
          </p>
          {videoAnalysis && (
            <dl className="em-summary-specs" style={{ marginTop: '1.1rem' }}>
              <div>
                <dt>Visual Summary</dt>
                <dd>{videoAnalysis.visual_summary}</dd>
              </div>
              <div>
                <dt>Dominant Atmosphere</dt>
                <dd>{videoAnalysis.dominant_atmosphere}</dd>
              </div>
              <div>
                <dt>Perceived Valence</dt>
                <dd className="text-gold">{videoAnalysis.emotional_valence}</dd>
              </div>
            </dl>
          )}
        </InsightCard>

        <InsightCard eyebrow="FRAME CUES" title="Important visual factors">
          {videoAnalysis?.cinematography_observations?.length > 0 ? (
            <ul className="em-bullet-list">
              {videoAnalysis.cinematography_observations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          ) : (
            <p className="em-muted-copy">No camera framing cues extracted.</p>
          )}

          {videoAnalysis?.character_dynamics?.length > 0 && (
            <div style={{ marginTop: '1.25rem' }}>
              <SectionLabel>CHARACTER DYNAMICS</SectionLabel>
              <ul className="em-bullet-list" style={{ marginTop: '0.5rem' }}>
                {videoAnalysis.character_dynamics.map((dyn, idx) => (
                  <li key={idx}>{dyn}</li>
                ))}
              </ul>
            </div>
          )}
        </InsightCard>
      </div>

      {/* Ordered Visual / Emotional Progression Timeline */}
      <CinematicCard className="em-form-panel" style={{ marginTop: '1.5rem' }}>
        <div className="em-section-head" style={{ marginBottom: '1rem' }}>
          <div>
            <SectionLabel>OBSERVABLE PROGRESSION</SectionLabel>
            <h3 className="em-card-heading">Visual &amp; Emotional Beat Sequence</h3>
          </div>
          <span className="em-muted-copy">
            Ordered visual cues extracted from uploaded clip (explicit second timestamps depend on scene phrasing)
          </span>
        </div>
        <Timeline
          items={timelineItems}
          emptyLabel="Run video multimodal analysis to populate sequential visual beats."
        />
      </CinematicCard>

      {/* Audience Feedback Grouped by Persona */}
      <section className="em-persona-breakdown-block">
        <div className="em-section-head">
          <div>
            <SectionLabel>SEGMENTED COHORT REACTIONS</SectionLabel>
            <h3 className="em-section-heading">
              Audience feedback grouped by <em>persona</em>
            </h3>
          </div>
        </div>

        {feedbackResults.length === 0 ? (
          <CinematicCard className="em-form-panel">
            <p className="em-muted-copy">
              No persona appraisals saved for this scene yet. Return to Step 2 to simulate audience reactions.
            </p>
          </CinematicCard>
        ) : (
          <div className="feedback-cards-grid">
            {feedbackResults.map((fb) => (
              <CinematicCard key={fb.id || fb.persona_id} className="feedback-card">
                <div className="feedback-card-top">
                  <div>
                    <span className="em-section-label">SIMULATED PERSONA</span>
                    <h4 className="p-title">{fb.persona?.name || `Persona #${fb.persona_id}`}</h4>
                    <span className="p-subtitle">
                      {[fb.persona?.age_range, fb.persona?.region, fb.persona?.language]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </div>
                  {fb.persona?.film_familiarity && (
                    <span className="badge-familiarity">{fb.persona.film_familiarity}</span>
                  )}
                </div>

                <div className="feedback-scales-box">
                  <LikertScale metricKey="empathy" label="Empathy" value={fb.empathy_score} />
                  <LikertScale
                    metricKey="power"
                    label="Perceived Power"
                    value={fb.perceived_power_score}
                  />
                  <LikertScale
                    metricKey="blame"
                    label="Blame Attribution"
                    value={fb.blame_score}
                  />
                  <LikertScale
                    metricKey="intensity"
                    label="Emotional Intensity"
                    value={fb.emotional_intensity_score}
                  />
                </div>

                <div className="feedback-quote-box">
                  <span className="quote-label">Overall Interpretation</span>
                  <blockquote className="quote-text">"{fb.overall_interpretation}"</blockquote>
                </div>

                <div className="feedback-reasoning-box">
                  <span className="reasoning-label">Why this persona responded this way</span>
                  <p>{fb.reasoning}</p>
                </div>
              </CinematicCard>
            ))}
          </div>
        )}
      </section>

      {/* Actionable Filmmaking Suggestions */}
      <CinematicCard className="em-form-panel" style={{ marginTop: '1.75rem' }}>
        <div className="em-section-head" style={{ marginBottom: '1rem' }}>
          <div>
            <SectionLabel>NEXT EDITORIAL MOVES</SectionLabel>
            <h3 className="em-card-heading">Actionable Filmmaking Suggestions</h3>
          </div>
        </div>

        <div className="em-suggestions-grid">
          {actionableSuggestions.map((sug, i) => (
            <div key={i} className="em-suggestion-item">
              <span className="em-suggestion-num">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h4 className="em-suggestion-title">{sug.title}</h4>
                <p className="em-suggestion-detail">{sug.detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="em-stage-footer-bar" style={{ marginTop: '1.5rem' }}>
          {onRefineShotDesigner && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onRefineShotDesigner(scene?.id)}
            >
              ← Revisit Framing in Shot Designer
            </button>
          )}
          {onNavigateToExperiments && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onNavigateToExperiments(scene?.id)}
            >
              Validate Cut in Psychology Experiments →
            </button>
          )}
        </div>
      </CinematicCard>
    </div>
  );
}

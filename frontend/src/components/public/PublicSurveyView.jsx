/**
 * components/public/PublicSurveyView.jsx — Unauthenticated Human Perception Survey Page.
 */

import React, { useState, useEffect } from 'react';
import { getPublicSurvey, submitPublicSurvey } from '../../api/publicSurveys.js';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { ErrorState, LoadingState } from '../ui/States.jsx';
import LikertScale from '../common/LikertScale.jsx';

export default function PublicSurveyView({ experimentCode }) {
  const [surveyInfo, setSurveyInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [ratings, setRatings] = useState({});
  const [participantCode, setParticipantCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [videoRefreshAttempted, setVideoRefreshAttempted] = useState({});
  const [videoErrorScenes, setVideoErrorScenes] = useState({});

  useEffect(() => {
    async function loadSurvey() {
      try {
        setLoading(true);
        setError(null);
        const data = await getPublicSurvey(experimentCode);
        setSurveyInfo(data);

        const initial = {};
        (data.variants || []).forEach((v) => {
          initial[v.scene_id] = {
            scene_id: v.scene_id,
            empathy_rating: 4.0,
            perceived_power_rating: 4.0,
            blame_rating: 4.0,
            emotional_intensity_rating: 4.0,
            notes: '',
          };
        });
        setRatings(initial);
      } catch (err) {
        setError(err.message || 'Survey is unavailable or currently inactive.');
      } finally {
        setLoading(false);
      }
    }
    loadSurvey();
  }, [experimentCode]);

  const handleVideoError = async (sceneId) => {
    if (!videoRefreshAttempted[sceneId]) {
      setVideoRefreshAttempted((prev) => ({ ...prev, [sceneId]: true }));
      try {
        const refreshed = await getPublicSurvey(experimentCode);
        setSurveyInfo(refreshed);
        return;
      } catch {
        // Fall through to error notice
      }
    }
    setVideoErrorScenes((prev) => ({ ...prev, [sceneId]: true }));
  };

  const handleRatingChange = (sceneId, metricKey, value) => {
    setRatings((prev) => ({
      ...prev,
      [sceneId]: {
        ...prev[sceneId],
        [metricKey]: value,
      },
    }));
  };

  const handleNotesChange = (sceneId, notes) => {
    setRatings((prev) => ({
      ...prev,
      [sceneId]: {
        ...prev[sceneId],
        notes,
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);

      const ratingsPayload = Object.values(ratings);
      const res = await submitPublicSurvey(experimentCode, {
        participant_code: participantCode.trim() || undefined,
        ratings: ratingsPayload,
      });

      setSubmitResult(res);
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Failed to record survey submission.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="survey-container">
        <LoadingState size="large" message="Opening cinematic audience perception study..." />
      </div>
    );
  }

  if (error && !surveyInfo) {
    return (
      <div className="survey-container">
        <ErrorState
          title="Study Unavailable"
          message={error}
          secondaryAction={
            <a href="#/" className="btn-secondary">
              Return to Studio
            </a>
          }
        />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="survey-container">
        <CinematicCard className="survey-success-card">
          <SectionLabel>SUBMISSION RECORDED</SectionLabel>
          <h2 className="survey-title" style={{ marginTop: '0.5rem' }}>
            Thank you for <em>participating</em>.
          </h2>
          <p className="em-muted-copy" style={{ marginTop: '0.75rem' }}>
            {submitResult?.message || 'Your ratings have been persisted cleanly to the research dataset.'}
          </p>
          <div className="participant-code-confirm">
            <span>Anonymous Participant Identifier</span>
            <strong>{submitResult?.participant_code}</strong>
          </div>
          <p className="privacy-note">
            Your responses are confidential and help empirically evaluate cinematographic emotional framing.
          </p>
        </CinematicCard>
      </div>
    );
  }

  return (
    <div className="survey-container">
      <header className="survey-header-card">
        <SectionLabel>CINEMATIC AUDIENCE PERCEPTION STUDY • {surveyInfo.public_code}</SectionLabel>
        <h1 className="survey-title">{surveyInfo.experiment_title}</h1>
        {surveyInfo.experiment_description && (
          <p className="survey-desc">{surveyInfo.experiment_description}</p>
        )}
        <div className="survey-instructions">
          <strong>Participant Guidelines</strong>
          <p>
            Watch each presented scene cut carefully and rate your genuine emotional and moral perception
            on the 1–7 discrete scales. There are no right or wrong interpretations.
          </p>
        </div>
      </header>

      {error && <div className="error-banner-alert">⚠️ {error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="survey-variants-list">
          {(!surveyInfo.variants || surveyInfo.variants.length === 0) && (
            <CinematicCard className="em-form-panel">
              <h3>No Scene Variants Linked Yet</h3>
              <p className="em-muted-copy">
                This experiment is active, but no film clips or narrative conditions have been attached yet.
              </p>
            </CinematicCard>
          )}

          {(surveyInfo.variants || []).map((v, idx) => {
            const vRating = ratings[v.scene_id] || {};
            return (
              <CinematicCard key={v.scene_id} className="survey-variant-card">
                <div className="svariant-header">
                  <span className="svariant-badge">
                    CONDITION {String(idx + 1).padStart(2, '0')} • VARIANT {v.variant_label}
                  </span>
                </div>

                <div className="svariant-content">
                  <p className="svariant-narrative">{v.description}</p>

                  {v.video_url && !videoErrorScenes[v.scene_id] ? (
                    <div className="svariant-video-box">
                      <video
                        src={v.video_url}
                        controls
                        preload="metadata"
                        className="svariant-video"
                        onError={() => handleVideoError(v.scene_id)}
                      />
                    </div>
                  ) : (
                    <div className="svariant-no-video">
                      <span>
                        {videoErrorScenes[v.scene_id]
                          ? '⚠️ Signed video URL expired or unavailable in private storage.'
                          : 'Narrative Evaluation Condition (No video file attached)'}
                      </span>
                    </div>
                  )}

                  <div className="svariant-scales-box">
                    <SectionLabel>YOUR RATINGS (1–7 SCALE)</SectionLabel>

                    <LikertScale
                      metricKey="empathy"
                      label="1. How much empathy did you feel toward the focal character?"
                      value={vRating.empathy_rating}
                      interactive
                      onChange={(val) => handleRatingChange(v.scene_id, 'empathy_rating', val)}
                    />

                    <LikertScale
                      metricKey="power"
                      label="2. What was the character’s perceived authority / dominance?"
                      value={vRating.perceived_power_rating}
                      interactive
                      onChange={(val) =>
                        handleRatingChange(v.scene_id, 'perceived_power_rating', val)
                      }
                    />

                    <LikertScale
                      metricKey="blame"
                      label="3. To what degree do you attribute moral blame / culpability?"
                      value={vRating.blame_rating}
                      interactive
                      onChange={(val) => handleRatingChange(v.scene_id, 'blame_rating', val)}
                    />

                    <LikertScale
                      metricKey="intensity"
                      label="4. How emotionally intense was this scene for you?"
                      value={vRating.emotional_intensity_rating}
                      interactive
                      onChange={(val) =>
                        handleRatingChange(v.scene_id, 'emotional_intensity_rating', val)
                      }
                    />

                    <div className="form-group notes-group">
                      <label>Qualitative Notes / Visual Moment (Optional)</label>
                      <input
                        type="text"
                        className="input-text"
                        placeholder="What camera framing, lens, lighting, or gesture shaped your response?"
                        value={vRating.notes || ''}
                        onChange={(e) => handleNotesChange(v.scene_id, e.target.value)}
                        maxLength={1000}
                      />
                    </div>
                  </div>
                </div>
              </CinematicCard>
            );
          })}
        </div>

        <CinematicCard className="survey-submit-bar">
          <div className="pcode-input-group">
            <label htmlFor="pub-participant-code">Participant Identifier (Optional)</label>
            <input
              id="pub-participant-code"
              type="text"
              className="input-text"
              placeholder="Leave blank to auto-generate anonymous participant code"
              value={participantCode}
              onChange={(e) => setParticipantCode(e.target.value)}
              disabled={submitting}
            />
          </div>

          <button
            type="submit"
            className="btn-primary btn-lg"
            disabled={submitting || !surveyInfo.variants || surveyInfo.variants.length === 0}
          >
            {submitting ? 'Submitting Responses...' : 'Submit Survey Responses →'}
          </button>
        </CinematicCard>
      </form>
    </div>
  );
}

/**
 * components/experiments/ExperimentsWorkspace.jsx — Module 3 Main Workspace.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useProject } from '../../context/ProjectContext.jsx';
import { listExperiments, updateExperiment, unlinkSceneVariant } from '../../api/experiments.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { ConfirmationModal } from '../ui/ConfirmationModal.jsx';
import { EmptyStateCard, LoadingState } from '../ui/States.jsx';
import ExperimentManagerModal from './ExperimentManagerModal.jsx';
import VariantLinkerModal from './VariantLinkerModal.jsx';
import ExperimentResultsDashboard from './ExperimentResultsDashboard.jsx';

export default function ExperimentsWorkspace() {
  const { currentProject } = useProject();
  const [experiments, setExperiments] = useState([]);
  const [activeExp, setActiveExp] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copySuccess, setCopySuccess] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingExp, setEditingExp] = useState(null);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [variantToUnlink, setVariantToUnlink] = useState(null);
  const [unlinking, setUnlinking] = useState(false);

  const fetchExperiments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await listExperiments(100, 0);
      const allItems = res.items || [];
      const items = currentProject
        ? allItems.filter((e) => e.project_id === currentProject.id)
        : allItems;
      setExperiments(items);
      setActiveExp((prev) => {
        if (!prev && items.length > 0) return items[0];
        const match = items.find((e) => e.id === prev?.id);
        return match || items[0] || null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load experiments.');
    } finally {
      setLoading(false);
    }
  }, [currentProject?.id]);

  useEffect(() => {
    fetchExperiments();
  }, [fetchExperiments]);

  const handleStatusChange = async (newStatus) => {
    if (!activeExp) return;
    try {
      setError(null);
      const updated = await updateExperiment(activeExp.id, { status: newStatus });
      setActiveExp(updated);
      await fetchExperiments();
    } catch (err) {
      setError(`Could not update experiment status: ${err.message}`);
    }
  };

  const handleConfirmUnlinkVariant = async () => {
    if (!activeExp || !variantToUnlink) return;
    try {
      setUnlinking(true);
      setError(null);
      await unlinkSceneVariant(activeExp.id, variantToUnlink.scene_id);
      setVariantToUnlink(null);
      await fetchExperiments();
    } catch (err) {
      setError(`Failed to unlink variant: ${err.message}`);
    } finally {
      setUnlinking(false);
    }
  };

  const getSurveyUrl = () => {
    if (!activeExp) return '';
    return `${window.location.origin}${window.location.pathname}#/public/experiments/${activeExp.public_code}`;
  };

  const handleCopySurveyUrl = () => {
    const url = getSurveyUrl();
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2500);
  };

  return (
    <div className="em-page-container em-workflow-shell">
      <PageHeader
        eyebrow="MODULE 03 • EMPIRICAL PSYCHOLOGY VALIDATION"
        title={
          <>
            Experiments &amp; <em>empirical</em> analysis
          </>
        }
        subtitle="Compare simulated AI persona appraisals against real human ratings using blind A/B scene variants, anonymous surveys, and Welch’s t-test."
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditingExp(null);
              setShowCreateModal(true);
            }}
            disabled={!currentProject}
          >
            + New Experiment
          </button>
        }
      />

      {error && <div className="error-banner-alert">⚠️ {error}</div>}

      <div className="em-experiments-layout">
        {/* Left Rail: Studies Archive */}
        <aside className="em-studies-rail">
          <CinematicCard className="em-form-panel">
            <div className="em-inline-label-row" style={{ marginBottom: '0.85rem' }}>
              <div>
                <SectionLabel>STUDIES IN PROJECT</SectionLabel>
                <h3 className="em-card-heading">{currentProject?.name || 'All Projects'}</h3>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setEditingExp(null);
                  setShowCreateModal(true);
                }}
                disabled={!currentProject}
              >
                + Add
              </button>
            </div>

            {loading && experiments.length === 0 ? (
              <LoadingState size="small" message="Loading studies..." />
            ) : experiments.length === 0 ? (
              <div className="em-rail-empty">
                <p className="em-muted-copy">
                  {currentProject
                    ? 'No experiments yet — Create your first experiment.'
                    : 'Select or create a film project first.'}
                </p>
                {currentProject && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm em-full-width"
                    onClick={() => setShowCreateModal(true)}
                  >
                    + Design Study
                  </button>
                )}
              </div>
            ) : (
              <div className="em-studies-list">
                {experiments.map((exp) => (
                  <button
                    key={exp.id}
                    type="button"
                    className={`em-study-list-item ${activeExp?.id === exp.id ? 'active' : ''}`}
                    onClick={() => setActiveExp(exp)}
                  >
                    <div className="exp-code-row">
                      <span className="exp-code">{exp.public_code}</span>
                      <span className={`badge-exp-status status-${exp.status}`}>{exp.status}</span>
                    </div>
                    <div className="em-study-item-title">{exp.title}</div>
                    <div className="em-study-item-meta">
                      <span>{exp.experiment_scenes?.length || 0} Variants</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CinematicCard>
        </aside>

        {/* Main Panel: Study Configuration, Variants, and Results */}
        <main className="em-studies-main">
          {!activeExp ? (
            <EmptyStateCard
              eyebrow="EMPIRICAL WORKSPACE"
              title={currentProject ? 'No Study Selected' : 'Select a Film Project First'}
              subtitle={
                currentProject
                  ? 'Create a psychology study to attach A/B scene cuts, open an unauthenticated public survey link, and analyze empirical divergence.'
                  : 'Create or select a film project in Shot Designer or Projects before starting an experiment.'
              }
              actionLabel={currentProject ? '+ Design New Study' : undefined}
              onAction={currentProject ? () => setShowCreateModal(true) : undefined}
            />
          ) : (
            <div className="em-study-content-stack">
              {/* Active Experiment Control Card */}
              <CinematicCard className="em-form-panel">
                <div className="em-study-header-top">
                  <div>
                    <div className="exp-header-kicker">
                      <SectionLabel>EMPIRICAL STUDY • {activeExp.public_code}</SectionLabel>
                      <span className={`badge-exp-status status-${activeExp.status}`}>
                        {activeExp.status.toUpperCase()}
                      </span>
                    </div>
                    <h2 className="em-study-title">{activeExp.title}</h2>
                    {activeExp.description && (
                      <p className="em-muted-copy" style={{ marginTop: '0.45rem' }}>
                        {activeExp.description}
                      </p>
                    )}
                  </div>

                  <div className="em-study-controls">
                    <div className="em-status-control">
                      <label htmlFor="exp-status-select">Status</label>
                      <select
                        id="exp-status-select"
                        className="input-select select-compact"
                        value={activeExp.status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                      >
                        <option value="draft">Draft (Configuring)</option>
                        <option value="active">Active (Live Survey)</option>
                        <option value="closed">Closed (Finalized)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setEditingExp(activeExp);
                        setShowCreateModal(true);
                      }}
                    >
                      Edit Study
                    </button>
                  </div>
                </div>

                {/* Public Survey Link Card */}
                <div className="em-survey-share-strip">
                  <div className="em-survey-share-url">
                    <SectionLabel>PUBLIC SURVEY ENDPOINT (UNAUTHENTICATED)</SectionLabel>
                    <code className="link-url-display">{getSurveyUrl()}</code>
                    <span className="em-muted-copy">
                      {activeExp.status === 'active'
                        ? 'Live — Accepting anonymous 1–7 ratings across Empathy, Power, Blame, and Emotional Intensity.'
                        : `Survey is currently ${activeExp.status}. Switch Status to "Active" above to collect responses.`}
                    </span>
                  </div>

                  <div className="em-header-btn-group">
                    <button
                      type="button"
                      className={`btn-secondary btn-sm ${copySuccess ? 'copied' : ''}`}
                      onClick={handleCopySurveyUrl}
                    >
                      {copySuccess ? '✓ Copied URL' : 'Copy Link'}
                    </button>
                    <a
                      href={`#/public/experiments/${activeExp.public_code}`}
                      className="btn-primary btn-sm"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Survey ↗
                    </a>
                  </div>
                </div>
              </CinematicCard>

              {/* Linked A/B Variants Card */}
              <CinematicCard className="em-form-panel">
                <div className="em-inline-label-row" style={{ marginBottom: '1rem' }}>
                  <div>
                    <SectionLabel>EXPERIMENTAL CONDITIONS</SectionLabel>
                    <h3 className="em-card-heading">
                      Linked Scene Variants ({activeExp.experiment_scenes?.length || 0})
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => setShowLinkModal(true)}
                    disabled={activeExp.status === 'closed'}
                  >
                    + Link Scene Variant
                  </button>
                </div>

                {!activeExp.experiment_scenes || activeExp.experiment_scenes.length === 0 ? (
                  <p className="em-muted-copy">
                    No scene variants linked yet. Attach Variant A and Variant B cuts to enable empirical A/B hypothesis testing.
                  </p>
                ) : (
                  <div className="em-variants-grid">
                    {activeExp.experiment_scenes.map((es) => (
                      <div key={es.id} className="em-variant-tile">
                        <div className="lvariant-top">
                          <span className="lvariant-tag">VARIANT {es.variant_label}</span>
                          {activeExp.status !== 'closed' && (
                            <button
                              type="button"
                              className="btn-link-danger"
                              onClick={() => setVariantToUnlink(es)}
                            >
                              Unlink
                            </button>
                          )}
                        </div>
                        <h4 className="em-variant-desc">
                          {es.scene?.description || `Scene #${es.scene_id}`}
                        </h4>
                        {es.notes && <p className="em-muted-copy">{es.notes}</p>}
                        <span className="em-variant-status">
                          {es.scene?.video_processing_status === 'completed'
                            ? 'Video Analyzed'
                            : es.scene?.video_storage_path
                            ? 'Video Uploaded'
                            : 'Text / Narrative Prompt'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CinematicCard>

              {/* Empirical Statistics & Charts Dashboard */}
              <ExperimentResultsDashboard experimentId={activeExp.id} />
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <ExperimentManagerModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingExp(null);
        }}
        initialExperiment={editingExp}
        onCreated={(savedExp) => {
          fetchExperiments();
          setActiveExp(savedExp);
        }}
      />

      {activeExp && (
        <VariantLinkerModal
          isOpen={showLinkModal}
          onClose={() => setShowLinkModal(false)}
          experimentId={activeExp.id}
          experimentProjectId={activeExp.project_id}
          onLinked={fetchExperiments}
        />
      )}

      <ConfirmationModal
        isOpen={Boolean(variantToUnlink)}
        onClose={() => setVariantToUnlink(null)}
        onConfirm={handleConfirmUnlinkVariant}
        title="Unlink Scene Variant"
        message={
          variantToUnlink
            ? `Remove Variant ${variantToUnlink.variant_label} from this experiment study?`
            : ''
        }
        confirmLabel="Unlink Variant"
        destructive
        loading={unlinking}
      />
    </div>
  );
}

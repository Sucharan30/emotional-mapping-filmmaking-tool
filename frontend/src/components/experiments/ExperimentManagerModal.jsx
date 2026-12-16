/**
 * components/experiments/ExperimentManagerModal.jsx — Create or Edit Psychology Study.
 */

import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import { createExperiment, updateExperiment } from '../../api/experiments.js';
import { useProject } from '../../context/ProjectContext.jsx';

const RATING_DIMENSIONS = [
  { key: 'empathy', label: 'Empathy (1–7)' },
  { key: 'perceived_power', label: 'Perceived Character Power (1–7)' },
  { key: 'blame', label: 'Moral Blame Attribution (1–7)' },
  { key: 'emotional_intensity', label: 'Emotional Intensity (1–7)' },
];

export default function ExperimentManagerModal({
  isOpen,
  onClose,
  onCreated,
  initialExperiment = null,
}) {
  const { currentProject } = useProject();
  const isEditing = Boolean(initialExperiment);

  const [title, setTitle] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialExperiment) {
      setTitle(initialExperiment.title || '');
      setHypothesis(initialExperiment.hypothesis || '');
      setDescription(initialExperiment.description || '');
    } else {
      setTitle('');
      setHypothesis('');
      setDescription('');
    }
  }, [isOpen, initialExperiment]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEditing && !currentProject?.id) {
      setError('Select or create a film project first before designing an experiment.');
      return;
    }
    if (!title.trim()) {
      setError('Experiment title is required.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const res = isEditing
        ? await updateExperiment(initialExperiment.id, {
            title: title.trim(),
            hypothesis: hypothesis.trim() || null,
            description: description.trim() || null,
          })
        : await createExperiment({
            project_id: currentProject.id,
            title: title.trim(),
            hypothesis: hypothesis.trim() || undefined,
            description: description.trim() || undefined,
          });
      onClose();
      if (onCreated) onCreated(res);
    } catch (err) {
      setError(
        err.message || (isEditing ? 'Failed to update experiment' : 'Failed to create experiment')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Psychology Experiment' : 'Design Psychology Experiment'}
      maxWidth="620px"
    >
      <form onSubmit={handleSubmit} className="form-layout">
        {error && <div className="form-error-alert">⚠️ {error}</div>}

        <div className="form-group">
          <label>Experiment Title *</label>
          <input
            type="text"
            className="input-text"
            placeholder="e.g. Eyeline Dominance vs. Blame Attribution Study"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
            required
          />
        </div>

        <div className="form-group">
          <label>Formal Research Hypothesis</label>
          <textarea
            className="input-textarea"
            rows="3"
            placeholder="e.g. Low-angle framing on Character A will increase perceived power and lower blame relative to the high-angle variant."
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-group">
          <label>Study Description &amp; Participant Instructions</label>
          <textarea
            className="input-textarea"
            rows="2"
            placeholder="Background context shown to anonymous participants on the public survey page..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-group">
          <label>Evaluated Psychological Scales (Fixed Backend Protocol)</label>
          <div className="em-dimensions-chip-row">
            {RATING_DIMENSIONS.map((d) => (
              <span key={d.key} className="em-kb-pill">
                ✓ {d.label}
              </span>
            ))}
          </div>
          <span className="field-hint">
            All four Likert dimensions are required by the statistical analysis and anonymous submission schema.
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting
              ? isEditing
                ? 'Saving Changes...'
                : 'Creating Experiment...'
              : isEditing
              ? 'Save Experiment'
              : 'Create Experiment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

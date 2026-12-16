/**
 * components/experiments/VariantLinkerModal.jsx — Link Scene to Experiment Variant (A vs B).
 */

import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import { linkSceneVariant } from '../../api/experiments.js';
import { listScenes } from '../../api/projects.js';
import { useProject } from '../../context/ProjectContext.jsx';

export default function VariantLinkerModal({
  isOpen,
  onClose,
  experimentId,
  experimentProjectId,
  onLinked,
}) {
  const { scenes: contextScenes } = useProject();
  const [availableScenes, setAvailableScenes] = useState([]);
  const [loadingScenes, setLoadingScenes] = useState(false);
  const [selectedSceneId, setSelectedSceneId] = useState('');
  const [variantLabel, setVariantLabel] = useState('A');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!experimentProjectId) {
      setAvailableScenes(contextScenes || []);
      return;
    }
    let active = true;
    async function loadProjectScenes() {
      try {
        setLoadingScenes(true);
        setError(null);
        const res = await listScenes(experimentProjectId, 100, 0);
        if (active) setAvailableScenes(res.items || []);
      } catch (err) {
        if (active) {
          setError(err.message || 'Failed to load scenes for this experiment project.');
          setAvailableScenes(contextScenes || []);
        }
      } finally {
        if (active) setLoadingScenes(false);
      }
    }
    loadProjectScenes();
    return () => {
      active = false;
    };
  }, [isOpen, experimentProjectId, contextScenes]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSceneId) {
      setError('Please select a scene unit to link.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await linkSceneVariant(experimentId, {
        scene_id: parseInt(selectedSceneId, 10),
        variant_label: variantLabel,
        notes: notes.trim() || undefined,
      });
      setSelectedSceneId('');
      setNotes('');
      onClose();
      if (onLinked) onLinked();
    } catch (err) {
      setError(err.message || 'Failed to link scene variant');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Link Scene Variant (A/B Testing)" maxWidth="550px">
      <form onSubmit={handleSubmit} className="form-layout">
        {error && <div className="form-error-alert">{error}</div>}

        <div className="form-group">
          <label>Assign to Variant</label>
          <div className="variant-radio-group">
            {['A', 'B', 'C'].map((lbl) => (
              <label key={lbl} className={`variant-radio-label ${variantLabel === lbl ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="variantLabel"
                  value={lbl}
                  checked={variantLabel === lbl}
                  onChange={(e) => setVariantLabel(e.target.value)}
                />
                Variant {lbl}
              </label>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label>Select Scene Unit *</label>
          <select
            className="input-select"
            value={selectedSceneId}
            onChange={(e) => setSelectedSceneId(e.target.value)}
            disabled={submitting || loadingScenes}
            required
          >
            <option value="">
              {loadingScenes ? 'Loading scenes...' : '-- Choose Scene --'}
            </option>
            {availableScenes.map((s, idx) => (
              <option key={s.id} value={s.id}>
                Scene {idx + 1}: {s.description.slice(0, 60)}... ({s.target_emotion || 'neutral'})
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>Variant Condition Notes (Optional)</label>
          <input
            type="text"
            className="input-text"
            placeholder="e.g. Dutch angle 20deg cant, low key lighting"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Linking...' : 'Link as Variant'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

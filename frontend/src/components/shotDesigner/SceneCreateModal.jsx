/**
 * components/shotDesigner/SceneCreateModal.jsx — Create or Edit Scene Unit.
 */

import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import { createScene, updateScene } from '../../api/projects.js';
import { useProject } from '../../context/ProjectContext.jsx';

const EMOTIONS = [
  'empathy',
  'power',
  'vulnerability',
  'tension',
  'isolation',
  'intimacy',
  'detachment',
  'blame',
];

export default function SceneCreateModal({ isOpen, onClose, initialScene = null }) {
  const { currentProject, refreshScenes, setCurrentScene } = useProject();
  const isEditing = Boolean(initialScene);

  const [description, setDescription] = useState('');
  const [targetEmotion, setTargetEmotion] = useState('tension');
  const [characterFocus, setCharacterFocus] = useState('character_a');
  const [productionBudget, setProductionBudget] = useState('medium');
  const [budgetNotes, setBudgetNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialScene) {
      setDescription(initialScene.description || '');
      setTargetEmotion(initialScene.target_emotion || 'tension');
      setCharacterFocus(initialScene.character_focus || 'character_a');
      setProductionBudget(initialScene.production_budget || 'medium');
      setBudgetNotes(initialScene.budget_notes || '');
    } else {
      setDescription('');
      setTargetEmotion('tension');
      setCharacterFocus('character_a');
      setProductionBudget('medium');
      setBudgetNotes('');
    }
  }, [isOpen, initialScene]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEditing && !currentProject?.id) {
      setError('Please select or create a film project first.');
      return;
    }
    if (!description.trim() || description.trim().length < 10) {
      setError('Please provide a richer scene description (at least 10 characters).');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const payload = {
        description: description.trim(),
        target_emotion: targetEmotion,
        character_focus: characterFocus,
        production_budget: productionBudget,
        budget_notes: budgetNotes.trim() || null,
      };
      const savedScene = isEditing
        ? await updateScene(initialScene.id, payload)
        : await createScene(currentProject.id, {
            ...payload,
            budget_notes: budgetNotes.trim() || undefined,
          });
      await refreshScenes();
      setCurrentScene(savedScene);
      onClose();
    } catch (err) {
      setError(err.message || (isEditing ? 'Failed to update scene' : 'Failed to create scene'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Scene Unit' : 'Add Scene Unit'}
      maxWidth="600px"
    >
      <form onSubmit={handleSubmit} className="form-layout">
        {error && <div className="form-error-alert">⚠️ {error}</div>}

        <div className="form-group">
          <label>Scene Action & Narrative Context *</label>
          <textarea
            className="input-textarea"
            rows="4"
            placeholder="Detective Miller slides a manila folder across the cold metal table. Suspect Vance keeps his eyes fixed forward without flinching..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
            required
          />
          <span className="field-hint">
            Detail the dramatic interaction, character spatial relationship, and emotional conflict.
          </span>
        </div>

        <div className="form-row-2">
          <div className="form-group">
            <label>Target Emotion</label>
            <select
              className="input-select"
              value={targetEmotion}
              onChange={(e) => setTargetEmotion(e.target.value)}
              disabled={submitting}
            >
              {EMOTIONS.map((em) => (
                <option key={em} value={em}>
                  {em.charAt(0).toUpperCase() + em.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Character Focus</label>
            <select
              className="input-select"
              value={characterFocus}
              onChange={(e) => setCharacterFocus(e.target.value)}
              disabled={submitting}
            >
              <option value="character_a">Character A (Protagonist)</option>
              <option value="character_b">Character B (Antagonist/Counterpart)</option>
              <option value="neutral_observer">Neutral Observer / Third Party</option>
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-group">
            <label>Production Budget Tier</label>
            <select
              className="input-select"
              value={productionBudget}
              onChange={(e) => setProductionBudget(e.target.value)}
              disabled={submitting}
            >
              <option value="low">Low (Indie / Minimal Crew & Equipment)</option>
              <option value="medium">Medium (Standard Indie / Prime Lenses & Dolly)</option>
              <option value="high">High (Studio / Techno-crane, Steadicam & Full Grip)</option>
            </select>
          </div>

          <div className="form-group">
            <label>Budget Equipment Notes (Optional)</label>
            <input
              type="text"
              className="input-text"
              placeholder="e.g. Single 35mm prime, two tungsten practicals"
              value={budgetNotes}
              onChange={(e) => setBudgetNotes(e.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting
              ? isEditing
                ? 'Saving Scene...'
                : 'Creating Scene...'
              : isEditing
              ? 'Save Scene'
              : 'Add Scene'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

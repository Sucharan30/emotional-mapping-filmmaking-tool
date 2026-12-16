/**
 * components/shotDesigner/ProjectManagerModal.jsx — Create, Edit, and Delete Film Projects.
 */

import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import { createProject, updateProject, deleteProject } from '../../api/projects.js';
import { useProject } from '../../context/ProjectContext.jsx';

export default function ProjectManagerModal({
  isOpen,
  onClose,
  initialMode = 'create',
  targetProject = null,
}) {
  const { currentProject, refreshProjects, setCurrentProject } = useProject();
  const activeEditProject = targetProject || currentProject;

  const [mode, setMode] = useState(initialMode); // 'create' | 'manage'
  const [name, setName] = useState('');
  const [type, setType] = useState('shot_design');
  const [description, setDescription] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDelete(false);
    if (mode === 'manage' && activeEditProject) {
      setName(activeEditProject.name || '');
      setType(activeEditProject.type || 'shot_design');
      setDescription(activeEditProject.description || '');
    } else {
      setName('');
      setType('shot_design');
      setDescription('');
    }
  }, [isOpen, mode, activeEditProject]);

  const handleCreateOrUpdate = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      if (mode === 'manage' && activeEditProject) {
        const updated = await updateProject(activeEditProject.id, {
          name: name.trim(),
          description: description.trim() || null,
        });
        await refreshProjects();
        setCurrentProject(updated);
      } else {
        const newProj = await createProject({
          name: name.trim(),
          type,
          description: description.trim() || undefined,
        });
        await refreshProjects();
        setCurrentProject(newProj);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Project operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!activeEditProject) return;
    try {
      setSubmitting(true);
      setError(null);
      await deleteProject(activeEditProject.id);
      setConfirmDelete(false);
      await refreshProjects();
      setMode('create');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to delete project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Film Project Details" maxWidth="580px">
      <div className="form-layout">
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'create' ? 'active' : ''}`}
            onClick={() => setMode('create')}
            disabled={submitting}
          >
            + New Project
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'manage' ? 'active' : ''}`}
            onClick={() => setMode('manage')}
            disabled={!activeEditProject || submitting}
          >
            Edit Project
          </button>
        </div>

        <form onSubmit={handleCreateOrUpdate} className="form-layout">
          {error && <div className="form-error-alert">⚠️ {error}</div>}

          <div className="form-group">
            <label>Project Title *</label>
            <input
              type="text"
              className="input-text"
              placeholder="e.g. Interrogation Room Drama"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {mode === 'create' && (
            <div className="form-group">
              <label>Primary Module Focus</label>
              <select
                className="input-select"
                value={type}
                onChange={(e) => setType(e.target.value)}
                disabled={submitting}
              >
                <option value="shot_design">Shot Design &amp; Cinematography</option>
                <option value="audience_test">Audience Lens &amp; Empirical Study</option>
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Logline / Premise</label>
            <textarea
              className="input-textarea"
              rows="3"
              placeholder="High-stakes psychological conflict across an interrogation table..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
            />
          </div>

          {mode === 'manage' && activeEditProject && (
            <div className="danger-zone-box">
              {!confirmDelete ? (
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={() => setConfirmDelete(true)}
                  disabled={submitting}
                >
                  Delete "{activeEditProject.name}"
                </button>
              ) : (
                <div className="danger-confirm-row">
                  <span>Delete this project and all linked scenes?</span>
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={handleDelete}
                    disabled={submitting}
                  >
                    {submitting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setConfirmDelete(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting
                ? mode === 'manage'
                  ? 'Saving Changes...'
                  : 'Creating Project...'
                : mode === 'manage'
                ? 'Save Project Changes'
                : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

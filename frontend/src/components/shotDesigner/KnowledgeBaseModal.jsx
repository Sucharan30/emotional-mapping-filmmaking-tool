/**
 * components/shotDesigner/KnowledgeBaseModal.jsx — Cinematography Technique Library Explorer.
 */

import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import LoadingSpinner from '../common/LoadingSpinner.jsx';
import { listKnowledgeBase } from '../../api/shotDesigner.js';

export default function KnowledgeBaseModal({ isOpen, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const loadKB = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await listKnowledgeBase(categoryFilter || null, null, null, 100, 0);
      setItems(res.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load cinematography knowledge base.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    if (!isOpen) return;
    loadKB();
  }, [isOpen, loadKB]);

  const filteredItems = items.filter((item) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      item.technique_name.toLowerCase().includes(q) ||
      item.visual_characteristic.toLowerCase().includes(q) ||
      item.context_note.toLowerCase().includes(q)
    );
  });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cinematography Knowledge Base" maxWidth="800px">
      <div className="kb-explorer">
        <div className="kb-search-bar">
          <input
            type="text"
            className="input-text"
            placeholder="Search cinematography principles, lenses, angles..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <select
            className="input-select kb-category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            <option value="framing">Framing</option>
            <option value="angle">Camera Angle</option>
            <option value="shot_type">Shot Type</option>
            <option value="movement">Camera Movement</option>
            <option value="distance">Distance / Scale</option>
          </select>
        </div>

        {error && (
          <div className="error-banner-alert">
            <span>⚠️ {error}</span>
            <button type="button" className="btn-secondary btn-sm" onClick={loadKB}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <LoadingSpinner message="Consulting cinematography archives..." size="small" />
        ) : (
          <div className="kb-items-grid">
            {filteredItems.length === 0 ? (
              <p className="no-data-msg">No cinematography techniques found matching query.</p>
            ) : (
              filteredItems.map((tech) => (
                <div key={tech.id} className="kb-card">
                  <div className="kb-card-header">
                    <span className="kb-category-badge">{tech.category}</span>
                    <span className="kb-complexity-pill">{tech.typical_complexity} Complexity</span>
                  </div>
                  <h4 className="kb-tech-name">{tech.technique_name}</h4>
                  <p className="kb-visual-spec">{tech.visual_characteristic}</p>
                  <p className="kb-note">{tech.context_note}</p>
                  {tech.potential_emotions?.length > 0 && (
                    <div className="kb-emotions-list">
                      {tech.potential_emotions.map((em) => (
                        <span key={em} className="emotion-tag">
                          #{em}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

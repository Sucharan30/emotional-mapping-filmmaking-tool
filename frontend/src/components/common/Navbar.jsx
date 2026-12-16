/**
 * components/common/Navbar.jsx — Minimal Cinematic Studio Navigation (Local Auth-Free Mode).
 */

import React, { useState } from 'react';
import { useProject } from '../../context/ProjectContext.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'shot-designer', label: 'Shot Designer' },
  { id: 'audience-lens', label: 'Audience Lens' },
  { id: 'experiments', label: 'Experiments' },
  { id: 'projects', label: 'Projects' },
];

export default function Navbar({ activeTab, onTabChange }) {
  const { projects, currentProject, setCurrentProject } = useProject();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectNav = (tabId) => {
    setMobileOpen(false);
    onTabChange(tabId);
  };

  return (
    <header className="director-navbar">
      <div className="navbar-inner">
        <button
          type="button"
          className="nav-brand-btn"
          onClick={() => handleSelectNav('home')}
        >
          <span className="nav-aperture-mark" aria-hidden="true">
            <span className="nav-aperture-inner" />
          </span>
          <span className="brand-text">
            <span className="brand-title">Emotional Mapping</span>
            <span className="brand-tagline">Cinema Perception Studio</span>
          </span>
        </button>

        <nav className="nav-tabs" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tab-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => handleSelectNav(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="nav-controls">
          <div className="project-switcher" title="Active project context">
            <label className="switcher-label" htmlFor="navbar-project-select">
              PROJECT
            </label>
            <select
              id="navbar-project-select"
              className="project-dropdown"
              value={currentProject?.id || ''}
              onChange={(e) => {
                const selected = projects.find((p) => p.id === e.target.value);
                setCurrentProject(selected || null);
              }}
            >
              {projects.length === 0 && <option value="">No projects</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className={`nav-help-btn ${activeTab === 'knowledge-base' ? 'active' : ''}`}
            onClick={() => handleSelectNav('knowledge-base')}
            title="Cinematography Knowledge Base & Guide"
            aria-label="Open Cinematography Knowledge Base"
          >
            <span className="help-q">?</span>
            <span className="help-label">KB</span>
          </button>

          <span
            className="badge-local-mode"
            title="Running without login gate for local studio development"
          >
            LOCAL MODE
          </span>

          <button
            type="button"
            className="nav-mobile-toggle"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="nav-mobile-drawer">
          <div className="nav-mobile-links">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-mobile-link ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => handleSelectNav(item.id)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              className="nav-mobile-link"
              onClick={() => handleSelectNav('knowledge-base')}
            >
              Cinematography Knowledge Base
            </button>
          </div>
          {projects.length > 0 && (
            <div className="nav-mobile-project">
              <label htmlFor="mobile-project-select">Active Project</label>
              <select
                id="mobile-project-select"
                className="input-select"
                value={currentProject?.id || ''}
                onChange={(e) => {
                  const selected = projects.find((p) => p.id === e.target.value);
                  setCurrentProject(selected || null);
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

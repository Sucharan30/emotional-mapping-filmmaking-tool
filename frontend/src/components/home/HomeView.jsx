/**
 * components/home/HomeView.jsx — Cinematic Studio Landing & Dashboard.
 */

import React from 'react';
import { CINEMATIC_IMAGES, getProjectCoverImage } from '../../assets/cinematic/index.js';
import { useProject } from '../../context/ProjectContext.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard, CinematicMedia } from '../ui/CinematicCard.jsx';
import { ProjectCard } from '../ui/ProjectCard.jsx';
import { EmptyStateCard, ErrorState, LoadingState } from '../ui/States.jsx';

const MODULES = [
  {
    id: 'shot-designer',
    number: 'MODULE 01',
    title: 'Shot Designer',
    description:
      'Translate emotional intent into ranked cinematographic setups grounded in camera grammar, focal distance, and production budget.',
    cta: 'Open Shot Designer',
    image: CINEMATIC_IMAGES.projectShotDesign,
  },
  {
    id: 'audience-lens',
    number: 'MODULE 02',
    title: 'Audience Lens',
    description:
      'Upload rough or final cuts privately, analyze visual cues with Gemini multimodal vision, and simulate cross-cultural persona responses.',
    cta: 'Open Audience Lens',
    image: CINEMATIC_IMAGES.projectAudienceLens,
  },
  {
    id: 'experiments',
    number: 'MODULE 03',
    title: 'Psychology Experiments',
    description:
      'Compare A/B scene variants with real human viewers via shareable anonymous surveys and Welch’s t-test empirical calibration.',
    cta: 'Open Experiments',
    image: CINEMATIC_IMAGES.projectExperiment,
  },
];

export default function HomeView({
  onNavigate,
  onOpenNewProject,
  onOpenKnowledgeBase,
}) {
  const {
    projects,
    scenes,
    currentProject,
    setCurrentProject,
    setCurrentScene,
    loading,
    error,
    refreshProjects,
  } = useProject();

  const recentProjects = projects.slice(0, 3);

  const handleOpenProject = (project) => {
    setCurrentProject(project);
    if (project.scenes?.length > 0) {
      setCurrentScene(project.scenes[0]);
    }
    onNavigate(project.type === 'audience_test' ? 'audience-lens' : 'shot-designer');
  };

  return (
    <div className="em-page-container em-home-page">
      {/* ── Cinematic Editorial Hero ───────────────────────────────────────── */}
      <section className="em-hero-section">
        <div className="em-hero-media">
          <img
            src={CINEMATIC_IMAGES.hero}
            alt="Filmmaking camera rig in warm tungsten light"
            className="em-hero-img"
          />
          <div className="em-hero-overlay" />
        </div>

        <div className="em-hero-content">
          <SectionLabel>EMOTIONAL MAPPING STUDIO</SectionLabel>
          <h1 className="em-hero-title">
            Shape what your audience <em>feels</em> before a single frame locks.
          </h1>
          <p className="em-hero-subtitle">
            An AI-assisted cinematography and empirical audience-perception workspace.
            Design intentional camera perspectives, evaluate rough cuts across cultural
            lenses, and validate emotional impact with real human A/B studies.
          </p>

          <div className="em-hero-actions">
            <button
              type="button"
              className="btn-primary btn-lg"
              onClick={() => onNavigate('shot-designer')}
            >
              Launch Shot Designer →
            </button>
            <button
              type="button"
              className="btn-secondary btn-lg"
              onClick={() => onNavigate('audience-lens')}
            >
              Evaluate in Audience Lens
            </button>
            <button
              type="button"
              className="btn-secondary btn-lg"
              onClick={() => onNavigate('projects')}
            >
              View Projects
            </button>
          </div>

          <div className="em-hero-metrics">
            <div className="em-hero-metric">
              <span className="em-hero-metric-value">{projects.length}</span>
              <span className="em-hero-metric-label">Studio Projects</span>
            </div>
            <div className="em-hero-metric-sep" />
            <div className="em-hero-metric">
              <span className="em-hero-metric-value">{scenes.length}</span>
              <span className="em-hero-metric-label">
                {currentProject ? `Scenes in ${currentProject.name}` : 'Active Scenes'}
              </span>
            </div>
            <div className="em-hero-metric-sep" />
            <div className="em-hero-metric">
              <button
                type="button"
                className="em-hero-kb-link"
                onClick={onOpenKnowledgeBase}
              >
                Explore Cinematography Knowledge Base →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Three Core Workflow Modules ────────────────────────────────────── */}
      <section className="em-home-section">
        <div className="em-section-head">
          <div>
            <SectionLabel>CREATIVE WORKFLOWS</SectionLabel>
            <h2 className="em-section-heading">
              Three stages of <em>emotional</em> craft
            </h2>
          </div>
        </div>

        <div className="em-module-cards-grid">
          {MODULES.map((mod) => (
            <CinematicCard key={mod.id} interactive className="em-module-entry-card">
              <CinematicMedia src={mod.image} alt={mod.title} badge={mod.number} aspect="16/9" />
              <div className="em-module-entry-body">
                <h3 className="em-module-entry-title">{mod.title}</h3>
                <p className="em-module-entry-desc">{mod.description}</p>
                <button
                  type="button"
                  className="em-card-arrow-btn"
                  onClick={() => onNavigate(mod.id)}
                >
                  <span>{mod.cta}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </CinematicCard>
          ))}
        </div>
      </section>

      {/* ── Recent Projects / Studio Activity ──────────────────────────────── */}
      <section className="em-home-section">
        <div className="em-section-head">
          <div>
            <SectionLabel>RECENT ACTIVITY</SectionLabel>
            <h2 className="em-section-heading">
              Continue an ongoing <em>exploration</em>
            </h2>
          </div>

          <div className="em-section-head-actions">
            <button type="button" className="btn-secondary btn-sm" onClick={onOpenNewProject}>
              + New Project
            </button>
            <button
              type="button"
              className="em-card-arrow-btn"
              onClick={() => onNavigate('projects')}
            >
              <span>All Projects</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        {loading && projects.length === 0 ? (
          <LoadingState message="Retrieving your recent studio projects..." />
        ) : error && projects.length === 0 ? (
          <ErrorState
            title="Could Not Retrieve Projects"
            message={error}
            onRetry={refreshProjects}
          />
        ) : recentProjects.length === 0 ? (
          <EmptyStateCard
            eyebrow="EMPTY ARCHIVE"
            title="No projects yet — Create your first project"
            subtitle="Create your first project to organize scene breakdowns, camera guides, and audience perception studies."
            actionLabel="+ Create First Project"
            onAction={onOpenNewProject}
          />
        ) : (
          <div className="em-projects-grid">
            {recentProjects.map((proj) => (
              <ProjectCard
                key={proj.id}
                project={proj}
                coverImage={getProjectCoverImage(proj)}
                isSelected={currentProject?.id === proj.id}
                onOpen={handleOpenProject}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

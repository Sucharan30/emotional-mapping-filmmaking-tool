/**
 * components/projects/ProjectsView.jsx — Studio Projects Gallery & CRUD Management.
 */

import React, { useState, useMemo } from 'react';
import { getProjectCoverImage } from '../../assets/cinematic/index.js';
import { useProject } from '../../context/ProjectContext.jsx';
import { deleteProject } from '../../api/projects.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { ProjectCard } from '../ui/ProjectCard.jsx';
import { ConfirmationModal } from '../ui/ConfirmationModal.jsx';
import { EmptyStateCard, ErrorState, LoadingState } from '../ui/States.jsx';
import ProjectManagerModal from '../shotDesigner/ProjectManagerModal.jsx';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'shot_design', label: 'Shot Designs' },
  { id: 'audience_test', label: 'Audience Tests' },
];

export default function ProjectsView({ onOpenStudio }) {
  const {
    projects,
    currentProject,
    setCurrentProject,
    setCurrentScene,
    loading,
    error,
    refreshProjects,
  } = useProject();

  const [filter, setFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [editingProject, setEditingProject] = useState(null);
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);

  const filteredProjects = useMemo(() => {
    if (filter === 'all') return projects;
    return projects.filter((p) => (p.type || 'shot_design') === filter);
  }, [projects, filter]);

  const counts = useMemo(() => {
    return {
      all: projects.length,
      shot_design: projects.filter((p) => (p.type || 'shot_design') === 'shot_design').length,
      audience_test: projects.filter((p) => p.type === 'audience_test').length,
    };
  }, [projects]);

  const handleOpenProject = (project) => {
    setCurrentProject(project);
    if (project.scenes?.length > 0) {
      setCurrentScene(project.scenes[0]);
    } else {
      setCurrentScene(null);
    }
    if (onOpenStudio) {
      onOpenStudio(project.type === 'audience_test' ? 'audience-lens' : 'shot-designer');
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    try {
      setDeleting(true);
      setActionError(null);
      await deleteProject(projectToDelete.id);
      setProjectToDelete(null);
      await refreshProjects();
    } catch (err) {
      setActionError(err.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="em-page-container em-projects-page">
      <PageHeader
        eyebrow="STUDIO ARCHIVE"
        title={
          <>
            Projects
          </>
        }
        subtitle="Keep your emotional explorations, cinematographic setups, and audience response studies organized in one place."
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditingProject(null);
              setModalMode('create');
              setModalOpen(true);
            }}
          >
            + New Project
          </button>
        }
      />

      {/* Filter Tabs */}
      <div className="em-filter-bar" role="tablist" aria-label="Filter projects by module">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            className={`em-filter-tab ${filter === tab.id ? 'active' : ''}`}
            onClick={() => setFilter(tab.id)}
          >
            <span>{tab.label}</span>
            <span className="em-filter-count">{counts[tab.id]}</span>
          </button>
        ))}
      </div>

      {actionError && <div className="error-banner-alert">⚠️ {actionError}</div>}

      {/* Grid / States */}
      {loading && projects.length === 0 ? (
        <LoadingState message="Loading project archive from database..." size="large" />
      ) : error && projects.length === 0 ? (
        <ErrorState
          title="Unable to Load Projects"
          message={error}
          onRetry={refreshProjects}
        />
      ) : filteredProjects.length === 0 ? (
        <EmptyStateCard
          eyebrow={filter === 'all' ? 'NO PROJECTS' : 'NO MATCHING PROJECTS'}
          title={
            filter === 'all'
              ? 'No projects yet — Create your first project'
              : `No ${filter === 'audience_test' ? 'Audience Test' : 'Shot Design'} Projects Yet`
          }
          subtitle={
            filter === 'all'
              ? 'Create a film project to begin designing camera angles or testing audience cuts.'
              : 'Create a new project for this workflow or switch filter tabs.'
          }
          actionLabel="+ Create New Project"
          onAction={() => {
            setEditingProject(null);
            setModalMode('create');
            setModalOpen(true);
          }}
        />
      ) : (
        <div className="em-projects-grid">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              coverImage={getProjectCoverImage(project)}
              isSelected={currentProject?.id === project.id}
              onOpen={handleOpenProject}
              onEdit={(proj) => {
                setEditingProject(proj);
                setModalMode('manage');
                setModalOpen(true);
              }}
              onDelete={(proj) => setProjectToDelete(proj)}
            />
          ))}
        </div>
      )}

      <ProjectManagerModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProject(null);
        }}
        initialMode={modalMode}
        targetProject={editingProject}
      />

      <ConfirmationModal
        isOpen={Boolean(projectToDelete)}
        onClose={() => setProjectToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Film Project"
        message={
          projectToDelete
            ? `Delete "${projectToDelete.name}" along with its saved scenes, shot recommendations, and feedback records? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Project"
        destructive
        loading={deleting}
      />
    </div>
  );
}

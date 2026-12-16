import React from 'react';
import { CinematicCard, CinematicMedia } from './CinematicCard.jsx';

export function formatRelativeDate(dateStr) {
  if (!dateStr) return 'Recently updated';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'Recently updated';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ProjectCard({
  project,
  coverImage,
  onOpen,
  onEdit,
  onDelete,
  isSelected = false,
}) {
  const isAudienceTest = project.type === 'audience_test';
  const categoryLabel = isAudienceTest ? 'AUDIENCE TEST' : 'SHOT DESIGN';
  const sceneCount = project.scenes?.length || 0;
  const timestamp = formatRelativeDate(project.updated_at || project.created_at);

  return (
    <CinematicCard selected={isSelected} interactive className="em-project-card">
      <div className="em-project-card-media" onClick={() => onOpen && onOpen(project)}>
        <CinematicMedia
          src={coverImage}
          alt={project.name}
          badge={categoryLabel}
          aspect="16/10"
        />
      </div>

      <div className="em-project-card-body">
        <div className="em-project-card-meta">
          <span className="em-meta-count">
            {sceneCount} {sceneCount === 1 ? 'Scene' : 'Scenes'}
          </span>
          <span className="em-meta-dot">•</span>
          <span className="em-meta-date">Edited {timestamp}</span>
        </div>

        <h3 className="em-project-card-title" onClick={() => onOpen && onOpen(project)}>
          {project.name}
        </h3>

        {project.description ? (
          <p className="em-project-card-desc">{project.description}</p>
        ) : (
          <p className="em-project-card-desc is-muted">
            No project logline added yet.
          </p>
        )}

        <div className="em-project-card-footer">
          <div className="em-project-card-utils">
            {onEdit && (
              <button
                type="button"
                className="btn-link-subtle"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(project);
                }}
              >
                Edit
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="btn-link-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(project);
                }}
              >
                Delete
              </button>
            )}
          </div>

          <button
            type="button"
            className="em-card-arrow-btn"
            onClick={() => onOpen && onOpen(project)}
            aria-label={`Open ${project.name}`}
          >
            <span>Open Studio</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </CinematicCard>
  );
}

export default ProjectCard;

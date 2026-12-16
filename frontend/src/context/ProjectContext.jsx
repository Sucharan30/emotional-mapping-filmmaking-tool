/**
 * context/ProjectContext.jsx — Active Project and Scene State Management.
 * Works immediately without requiring authentication.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { listProjects, listScenes } from '../api/projects.js';

const ProjectContext = createContext(null);

export function ProjectProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [currentProject, setCurrentProject] = useState(null);
  const [scenes, setScenes] = useState([]);
  const [currentScene, setCurrentScene] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await listProjects(100, 0);
      const items = res.items || [];
      setProjects(items);

      setCurrentProject((prev) => {
        if (!prev && items.length > 0) return items[0];
        const match = items.find((p) => p.id === prev?.id);
        return match || items[0] || null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchScenes = useCallback(async (projectId) => {
    if (!projectId) {
      setScenes([]);
      setCurrentScene(null);
      return;
    }
    try {
      const res = await listScenes(projectId, 100, 0);
      const items = res.items || [];
      setScenes(items);
      setCurrentScene((prev) => {
        if (!prev && items.length > 0) return items[0];
        const match = items.find((s) => s.id === prev?.id);
        return match || items[0] || null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load scenes.');
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (currentProject?.id) {
      fetchScenes(currentProject.id);
    } else {
      setScenes([]);
      setCurrentScene(null);
    }
  }, [currentProject?.id, fetchScenes]);

  return (
    <ProjectContext.Provider
      value={{
        projects,
        currentProject,
        setCurrentProject,
        scenes,
        currentScene,
        setCurrentScene,
        loading,
        error,
        refreshProjects: fetchProjects,
        refreshScenes: () => fetchScenes(currentProject?.id),
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}

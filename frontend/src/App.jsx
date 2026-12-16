/**
 * App.jsx — Main Application Shell & Hash Router (No Authentication Gate).
 */

import React, { useState, useEffect } from 'react';
import { ProjectProvider, useProject } from './context/ProjectContext.jsx';
import Navbar from './components/common/Navbar.jsx';
import Notification from './components/common/Notification.jsx';
import { LoadingState } from './components/ui/States.jsx';
import HomeView from './components/home/HomeView.jsx';
import ProjectsView from './components/projects/ProjectsView.jsx';
import ShotDesignerWorkspace from './components/shotDesigner/ShotDesignerWorkspace.jsx';
import AudienceLensWorkspace from './components/audienceLens/AudienceLensWorkspace.jsx';
import ExperimentsWorkspace from './components/experiments/ExperimentsWorkspace.jsx';
import KnowledgeBaseModal from './components/shotDesigner/KnowledgeBaseModal.jsx';
import ProjectManagerModal from './components/shotDesigner/ProjectManagerModal.jsx';
import PublicSurveyView from './components/public/PublicSurveyView.jsx';
import './App.css';

function MainStudio({ activeTab, onTabChange }) {
  const {
    projects,
    scenes,
    setCurrentScene,
    loading: projectLoading,
    error: projectError,
    refreshProjects,
  } = useProject();
  const [showKBModal, setShowKBModal] = useState(false);
  const [showNewProjModal, setShowNewProjModal] = useState(false);

  const handleNavigateToAudienceLens = (sceneId) => {
    const target = scenes.find((s) => s.id === sceneId);
    if (target) setCurrentScene(target);
    onTabChange('audience-lens');
  };

  const handleNavigateToShotDesigner = (sceneId) => {
    const target = scenes.find((s) => s.id === sceneId);
    if (target) setCurrentScene(target);
    onTabChange('shot-designer');
  };

  const handleNavigateToExperiments = () => {
    onTabChange('experiments');
  };

  return (
    <div className="studio-container">
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab === 'knowledge-base') {
            setShowKBModal(true);
          } else {
            onTabChange(tab);
          }
        }}
      />

      {projectError && (
        <div className="error-banner-alert global-auth-banner">
          <span>⚠️ {projectError}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={refreshProjects}>
            Retry
          </button>
        </div>
      )}

      <div className="studio-viewport">
        {projectLoading && projects.length === 0 && activeTab !== 'home' ? (
          <div className="studio-center-state">
            <LoadingState size="large" message="Loading studio archives..." />
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                onNavigate={onTabChange}
                onOpenNewProject={() => setShowNewProjModal(true)}
                onOpenKnowledgeBase={() => setShowKBModal(true)}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsView onOpenStudio={onTabChange} />
            )}
            {activeTab === 'shot-designer' && (
              <ShotDesignerWorkspace
                onNavigateToAudienceLens={handleNavigateToAudienceLens}
              />
            )}
            {activeTab === 'audience-lens' && (
              <AudienceLensWorkspace
                onNavigateToExperiments={handleNavigateToExperiments}
                onNavigateToShotDesigner={handleNavigateToShotDesigner}
              />
            )}
            {activeTab === 'experiments' && <ExperimentsWorkspace />}
          </>
        )}
      </div>

      <KnowledgeBaseModal
        isOpen={showKBModal}
        onClose={() => setShowKBModal(false)}
      />
      <ProjectManagerModal
        isOpen={showNewProjModal}
        onClose={() => setShowNewProjModal(false)}
        initialMode="create"
      />
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(window.location.hash || '#/');
  const [activeTab, setActiveTab] = useState('home');
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash || '#/';
      setRoute(hash);

      if (hash === '#/' || hash === '' || hash === '#/home') {
        setActiveTab('home');
      } else if (hash === '#/projects') {
        setActiveTab('projects');
      } else if (hash === '#/shot-designer') {
        setActiveTab('shot-designer');
      } else if (hash === '#/audience-lens') {
        setActiveTab('audience-lens');
      } else if (hash === '#/experiments') {
        setActiveTab('experiments');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    window.location.hash = newTab === 'home' ? '#/' : `#/${newTab}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const publicSurveyMatch = route.match(/^#\/(?:public\/experiments|survey)\/([a-zA-Z0-9\-_]+)/);

  return (
    <div className="app-root">
      <Notification
        notification={notification}
        onDismiss={() => setNotification(null)}
      />

      {publicSurveyMatch ? (
        <PublicSurveyView experimentCode={publicSurveyMatch[1]} />
      ) : (
        <ProjectProvider>
          <MainStudio activeTab={activeTab} onTabChange={handleTabChange} />
        </ProjectProvider>
      )}
    </div>
  );
}

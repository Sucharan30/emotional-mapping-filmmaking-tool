/**
 * components/shotDesigner/ShotDesignerWorkspace.jsx — Module 1 Complete 4-Stage Workflow.
 */

import React, { useState, useEffect } from 'react';
import { useProject } from '../../context/ProjectContext.jsx';
import { createScene, updateScene, deleteScene } from '../../api/projects.js';
import {
  generateShotSetups,
  getSceneRecommendations,
  listKnowledgeBase,
} from '../../api/shotDesigner.js';
import { getMetaOptions } from '../../api/meta.js';
import { StepProgress } from '../ui/StepProgress.jsx';
import { ConfirmationModal } from '../ui/ConfirmationModal.jsx';
import { EmptyStateCard, LoadingState } from '../ui/States.jsx';
import ProjectManagerModal from './ProjectManagerModal.jsx';
import KnowledgeBaseModal from './KnowledgeBaseModal.jsx';
import StageEmotionSelect from './StageEmotionSelect.jsx';
import StageSceneDescribe from './StageSceneDescribe.jsx';
import StagePerspectives from './StagePerspectives.jsx';
import StageVisualGuide from './StageVisualGuide.jsx';

const WORKFLOW_STEPS = [
  { id: 'emotion', title: 'Emotion', subtitle: 'Target audience feel' },
  { id: 'scene', title: 'Scene', subtitle: 'Dramatic context' },
  { id: 'perspectives', title: 'Perspectives', subtitle: 'Ranked setups' },
  { id: 'guide', title: 'Visual Guide', subtitle: 'Execution & save' },
];

export default function ShotDesignerWorkspace({ onNavigateToAudienceLens }) {
  const {
    projects,
    currentProject,
    setCurrentProject,
    scenes,
    currentScene,
    setCurrentScene,
    refreshScenes,
  } = useProject();

  const [step, setStep] = useState(1);
  const [creatingNewDraft, setCreatingNewDraft] = useState(false);

  // Scene draft state persisted across steps
  const [selectedEmotion, setSelectedEmotion] = useState('empathy');
  const [description, setDescription] = useState('');
  const [characterFocus, setCharacterFocus] = useState('character_a');
  const [productionBudget, setProductionBudget] = useState('medium');
  const [budgetNotes, setBudgetNotes] = useState('');

  // Generation & persistence state
  const [supportedEmotions, setSupportedEmotions] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [modelUsed, setModelUsed] = useState(null);
  const [kbMap, setKbMap] = useState({});
  const [selectedGuide, setSelectedGuide] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [showComparison, setShowComparison] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [savingGuide, setSavingGuide] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [deletingScene, setDeletingScene] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState(null);

  // Modals
  const [showProjModal, setShowProjModal] = useState(false);
  const [showKBModal, setShowKBModal] = useState(false);

  // Load controlled vocabularies & Knowledge Base lookup on mount
  useEffect(() => {
    let active = true;
    async function loadReferenceData() {
      try {
        const [metaRes, kbRes] = await Promise.allSettled([
          getMetaOptions(),
          listKnowledgeBase(null, null, null, 100, 0),
        ]);
        if (!active) return;
        if (metaRes.status === 'fulfilled' && metaRes.value?.emotions) {
          setSupportedEmotions(metaRes.value.emotions);
        }
        if (kbRes.status === 'fulfilled') {
          const map = {};
          (kbRes.value?.items || []).forEach((item) => {
            map[String(item.id)] = item;
          });
          setKbMap(map);
        }
      } catch {
        // Safe fallback to client catalog
      }
    }
    loadReferenceData();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate workflow state when switching scenes cleanly (unless composing a new draft)
  useEffect(() => {
    if (creatingNewDraft) return;
    setError(null);
    setCompareIds([]);
    setShowComparison(false);
    setSavedAt(null);

    if (currentScene) {
      setSelectedEmotion(currentScene.target_emotion || 'tension');
      setDescription(currentScene.description || '');
      setCharacterFocus(currentScene.character_focus || 'character_a');
      setProductionBudget(currentScene.production_budget || 'medium');
      setBudgetNotes(currentScene.budget_notes || '');

      const recs = currentScene.shot_recommendations || [];
      setRecommendations(recs);
      setModelUsed(recs[0]?.model_name || null);
      setSelectedGuide(recs[0] || null);
      setStep(recs.length > 0 ? 3 : 2);
    } else {
      setRecommendations([]);
      setModelUsed(null);
      setSelectedGuide(null);
      setStep(1);
    }
  }, [currentScene?.id, creatingNewDraft]);

  const handleStartNewScene = () => {
    setCreatingNewDraft(true);
    setCurrentScene(null);
    setSelectedEmotion('empathy');
    setDescription('');
    setCharacterFocus('character_a');
    setProductionBudget('medium');
    setBudgetNotes('');
    setRecommendations([]);
    setSelectedGuide(null);
    setCompareIds([]);
    setShowComparison(false);
    setSavedAt(null);
    setError(null);
    setStep(1);
  };

  const handleSelectSavedScene = (sceneId) => {
    const found = scenes.find((s) => String(s.id) === String(sceneId));
    if (found) {
      setCreatingNewDraft(false);
      setCurrentScene(found);
    }
  };

  const handleGeneratePerspectives = async () => {
    if (!currentProject?.id) {
      setError('Select or create a film project first.');
      return;
    }
    if (!description.trim() || description.trim().length < 10) {
      setError('Scene description must contain at least 10 characters.');
      return;
    }

    try {
      setGenerating(true);
      setError(null);
      setSavedAt(null);

      let activeSceneId = !creatingNewDraft ? currentScene?.id : null;
      const payload = {
        description: description.trim(),
        target_emotion: selectedEmotion,
        character_focus: characterFocus,
        production_budget: productionBudget,
        budget_notes: budgetNotes.trim() || null,
      };

      if (activeSceneId) {
        await updateScene(activeSceneId, payload);
      } else {
        const created = await createScene(currentProject.id, {
          ...payload,
          budget_notes: budgetNotes.trim() || undefined,
        });
        activeSceneId = created.id;
        setCreatingNewDraft(false);
        setCurrentScene(created);
      }

      const genRes = await generateShotSetups(activeSceneId);
      const recs = genRes.recommendations || [];
      setRecommendations(recs);
      setModelUsed(genRes.model_used || recs[0]?.model_name || null);
      setSelectedGuide(recs[0] || null);
      setCompareIds([]);
      setShowComparison(false);
      await refreshScenes();
      setStep(3);
    } catch (err) {
      setError(err.message || 'Failed to generate cinematographic perspectives.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToProject = async () => {
    if (!currentScene?.id) return;
    try {
      setSavingGuide(true);
      setError(null);
      const persistedRecs = await getSceneRecommendations(currentScene.id);
      if (Array.isArray(persistedRecs) && persistedRecs.length > 0) {
        setRecommendations(persistedRecs);
        await refreshScenes();
        setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else {
        setError('No saved recommendations returned by backend for this scene.');
      }
    } catch (err) {
      setError(err.message || 'Could not verify saved recommendation in backend.');
    } finally {
      setSavingGuide(false);
    }
  };

  const handleDeleteCurrentScene = async () => {
    if (!currentScene?.id) return;
    try {
      setDeletingScene(true);
      setError(null);
      await deleteScene(currentScene.id);
      setConfirmDeleteOpen(false);
      setCreatingNewDraft(false);
      await refreshScenes();
    } catch (err) {
      setError(err.message || 'Failed to delete scene.');
    } finally {
      setDeletingScene(false);
    }
  };

  const handleToggleCompare = (recKey) => {
    setCompareIds((prev) => {
      if (prev.includes(recKey)) return prev.filter((k) => k !== recKey);
      if (prev.length >= 2) return [prev[1], recKey];
      return [...prev, recKey];
    });
  };

  const stepsWithStatus = WORKFLOW_STEPS.map((s, idx) => {
    const num = idx + 1;
    let enabled = true;
    if (num === 3) enabled = recommendations.length > 0;
    if (num === 4) enabled = Boolean(selectedGuide);
    return {
      ...s,
      enabled,
      completed:
        num === 1
          ? Boolean(selectedEmotion) && step > 1
          : num === 2
          ? Boolean(currentScene?.id) && step > 2
          : num === 3
          ? recommendations.length > 0 && step > 3
          : Boolean(savedAt),
    };
  });

  if (!currentProject && projects.length === 0) {
    return (
      <div className="em-page-container">
        <EmptyStateCard
          eyebrow="MODULE 01 • SHOT DESIGNER"
          title="Begin with a Film Project"
          subtitle="Create a project container first to organize your scenes, emotional goals, and persisted shot blueprints."
          actionLabel="+ Create Project"
          onAction={() => setShowProjModal(true)}
        />
        <ProjectManagerModal isOpen={showProjModal} onClose={() => setShowProjModal(false)} />
      </div>
    );
  }

  return (
    <div className="em-page-container em-workflow-shell">
      {/* Studio Subheader Bar: Project + Saved Scene Selector + Quick Controls */}
      <div className="em-studio-context-bar">
        <div className="em-context-bar-left">
          <div className="em-context-pill">
            <span className="em-context-label">PROJECT</span>
            <strong>{currentProject?.name || 'Select a project'}</strong>
          </div>

          <div className="em-scene-picker-wrap">
            <label htmlFor="sd-saved-scene-select" className="em-context-label">
              SAVED SCENE
            </label>
            <select
              id="sd-saved-scene-select"
              className="input-select select-compact"
              value={creatingNewDraft ? '__new__' : currentScene?.id || ''}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  handleStartNewScene();
                } else {
                  handleSelectSavedScene(e.target.value);
                }
              }}
            >
              {creatingNewDraft && <option value="__new__">New Unsaved Scene Draft...</option>}
              {!creatingNewDraft && scenes.length === 0 && <option value="">No scenes saved yet</option>}
              {scenes.map((sc, idx) => (
                <option key={sc.id} value={sc.id}>
                  Scene {idx + 1}: {sc.description.slice(0, 44)}
                  {sc.description.length > 44 ? '…' : ''} ({sc.target_emotion || 'neutral'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="em-context-bar-right">
          <button type="button" className="btn-secondary btn-sm" onClick={handleStartNewScene}>
            + New Scene
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setShowKBModal(true)}>
            Knowledge Base
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setShowProjModal(true)}>
            Manage Project
          </button>
          {currentScene && !creatingNewDraft && (
            <button
              type="button"
              className="btn-link-danger"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              Delete Scene
            </button>
          )}
        </div>
      </div>

      {/* 4-Stage Stepper */}
      <StepProgress steps={stepsWithStatus} currentStep={step} onStepSelect={setStep} />

      {error && <div className="error-banner-alert">⚠️ {error}</div>}

      {generating ? (
        <LoadingState
          size="large"
          message="Consulting Cinematography Knowledge Base and synthesizing ranked shot perspectives..."
        />
      ) : (
        <>
          {step === 1 && (
            <StageEmotionSelect
              selectedEmotion={selectedEmotion}
              supportedEmotions={supportedEmotions}
              onSelectEmotion={setSelectedEmotion}
              onContinue={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <StageSceneDescribe
              currentProject={currentProject}
              projects={projects}
              selectedEmotion={selectedEmotion}
              description={description}
              characterFocus={characterFocus}
              productionBudget={productionBudget}
              budgetNotes={budgetNotes}
              submitting={generating}
              isEditingExistingScene={Boolean(currentScene && !creatingNewDraft)}
              onSelectProject={(projectId) => {
                const match = projects.find((p) => p.id === projectId);
                if (match) setCurrentProject(match);
              }}
              onOpenNewProject={() => setShowProjModal(true)}
              onChangeDescription={setDescription}
              onChangeFocus={setCharacterFocus}
              onChangeBudget={setProductionBudget}
              onChangeBudgetNotes={setBudgetNotes}
              onBackToEmotion={() => setStep(1)}
              onGeneratePerspectives={handleGeneratePerspectives}
            />
          )}

          {step === 3 && (
            <StagePerspectives
              recommendations={recommendations}
              kbMap={kbMap}
              modelUsed={modelUsed}
              targetEmotion={selectedEmotion}
              compareIds={compareIds}
              showComparison={showComparison}
              regenerating={generating}
              onToggleCompare={handleToggleCompare}
              onToggleShowComparison={() => setShowComparison((v) => !v)}
              onSelectGuide={(rec) => {
                setSelectedGuide(rec);
                setStep(4);
              }}
              onBackToScene={() => setStep(2)}
              onRegenerate={handleGeneratePerspectives}
              onOpenKB={() => setShowKBModal(true)}
            />
          )}

          {step === 4 && (
            <StageVisualGuide
              recommendation={selectedGuide || recommendations[0]}
              scene={currentScene}
              project={currentProject}
              kbMap={kbMap}
              saving={savingGuide}
              savedAt={savedAt}
              onSaveToProject={handleSaveToProject}
              onBackToPerspectives={() => setStep(3)}
              onOpenAudienceLens={onNavigateToAudienceLens}
              onOpenKB={() => setShowKBModal(true)}
            />
          )}
        </>
      )}

      <ProjectManagerModal isOpen={showProjModal} onClose={() => setShowProjModal(false)} />
      <KnowledgeBaseModal isOpen={showKBModal} onClose={() => setShowKBModal(false)} />
      <ConfirmationModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteCurrentScene}
        title="Delete Scene"
        message="Delete this scene unit along with its saved camera perspectives and analysis? This cannot be undone."
        confirmLabel="Delete Scene"
        destructive
        loading={deletingScene}
      />
    </div>
  );
}

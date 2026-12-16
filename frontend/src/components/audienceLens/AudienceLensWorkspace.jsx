/**
 * components/audienceLens/AudienceLensWorkspace.jsx — Module 2 Complete 4-Stage Workflow.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useProject } from '../../context/ProjectContext.jsx';
import {
  uploadSceneVideo,
  getVideoStatus,
  analyzeSceneVideo,
  listPersonas,
  createPersona,
  simulateAudienceResponse,
  getSceneFeedback,
} from '../../api/audienceLens.js';
import { StepProgress } from '../ui/StepProgress.jsx';
import { EmptyStateCard } from '../ui/States.jsx';
import ProjectManagerModal from '../shotDesigner/ProjectManagerModal.jsx';
import SceneCreateModal from '../shotDesigner/SceneCreateModal.jsx';
import StageVideoUpload from './StageVideoUpload.jsx';
import StageAudienceSelect from './StageAudienceSelect.jsx';
import StageAudienceAnalysis from './StageAudienceAnalysis.jsx';
import StageSceneInsights from './StageSceneInsights.jsx';

const AL_STEPS = [
  { id: 'upload', title: 'Video Upload', subtitle: 'Private cut ingestion' },
  { id: 'audience', title: 'Audience', subtitle: 'Personas & demographics' },
  { id: 'analysis', title: 'Analysis', subtitle: 'AI experience readout' },
  { id: 'insights', title: 'Scene Insights', subtitle: 'Timeline & suggestions' },
];

export default function AudienceLensWorkspace({
  onNavigateToExperiments,
  onNavigateToShotDesigner,
}) {
  const {
    projects,
    currentProject,
    scenes,
    currentScene,
    setCurrentScene,
    refreshScenes,
  } = useProject();

  const [step, setStep] = useState(1);

  // Stage 1: Video Upload & Signed Playback state
  const [file, setFile] = useState(null);
  const [replacing, setReplacing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [refreshingUrl, setRefreshingUrl] = useState(false);
  const [playbackRetryCount, setPlaybackRetryCount] = useState(0);
  const [videoStatus, setVideoStatus] = useState(currentScene?.video_processing_status || 'none');
  const [videoUrl, setVideoUrl] = useState(currentScene?.video_url || null);
  const [videoAnalysis, setVideoAnalysis] = useState(currentScene?.video_analysis || null);

  // Stage 2: Personas state
  const [personas, setPersonas] = useState([]);
  const [loadingPersonas, setLoadingPersonas] = useState(false);
  const [personaError, setPersonaError] = useState(null);
  const [selectedPersonaIds, setSelectedPersonaIds] = useState([]);

  // Stage 3 & 4: Simulation & Feedback state
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [pipelineStageLabel, setPipelineStageLabel] = useState('');
  const [feedbackResults, setFeedbackResults] = useState([]);
  const [summary, setSummary] = useState(null);
  const [modelUsed, setModelUsed] = useState(null);
  const [error, setError] = useState(null);

  // Modals
  const [showProjModal, setShowProjModal] = useState(false);
  const [showSceneModal, setShowSceneModal] = useState(false);

  const loadPersonas = useCallback(async () => {
    try {
      setLoadingPersonas(true);
      setPersonaError(null);
      const res = await listPersonas(50, 0);
      const items = res.items || [];
      setPersonas(items);
      setSelectedPersonaIds((prev) => (prev.length > 0 ? prev : items.map((p) => p.id)));
    } catch (err) {
      setPersonaError(err.message || 'Failed to load audience personas.');
    } finally {
      setLoadingPersonas(false);
    }
  }, []);

  const handleCreateCustomPersona = async (personaPayload) => {
    const created = await createPersona(personaPayload);
    setPersonas((prev) => [...prev, created]);
    setSelectedPersonaIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
    return created;
  };

  useEffect(() => {
    loadPersonas();
  }, [loadPersonas]);

  // Hydrate video status, signed URL, and stored feedback when active scene changes
  useEffect(() => {
    setError(null);
    setSummary(null);
    setModelUsed(null);
    setFile(null);
    setReplacing(false);
    setUploadProgress(0);
    setPlaybackRetryCount(0);
    setVideoStatus(currentScene?.video_processing_status || 'none');
    setVideoUrl(currentScene?.video_url || null);
    setVideoAnalysis(currentScene?.video_analysis || null);

    if (!currentScene?.id) {
      setFeedbackResults([]);
      setStep(1);
      return;
    }

    let active = true;
    async function hydrateSceneData() {
      const hasClip = Boolean(
        currentScene.video_storage_path ||
          currentScene.video_url ||
          (currentScene.video_processing_status && currentScene.video_processing_status !== 'none')
      );

      const tasks = [getSceneFeedback(currentScene.id)];
      if (hasClip) tasks.push(getVideoStatus(currentScene.id));

      const [fbRes, statusRes] = await Promise.allSettled(tasks);
      if (!active) return;

      let loadedFeedback = [];
      if (fbRes.status === 'fulfilled') {
        loadedFeedback = fbRes.value?.items || [];
        setFeedbackResults(loadedFeedback);
        setModelUsed(loadedFeedback[0]?.model_name || null);
      } else {
        setFeedbackResults([]);
      }

      let resolvedStatus = currentScene.video_processing_status || 'none';
      if (statusRes && statusRes.status === 'fulfilled') {
        const sData = statusRes.value;
        if (sData.status) {
          resolvedStatus = sData.status;
          setVideoStatus(sData.status);
        }
        if (sData.video_url) setVideoUrl(sData.video_url);
        if (sData.video_analysis) setVideoAnalysis(sData.video_analysis);
        if (sData.error_message) setError(sData.error_message);
      }

      if (loadedFeedback.length > 0 && resolvedStatus === 'completed') {
        setStep(3);
      } else if (resolvedStatus !== 'none') {
        setStep(1);
      } else {
        setStep(1);
      }
    }

    hydrateSceneData();
    return () => {
      active = false;
    };
  }, [currentScene?.id]);

  // Poll video status while backend reports 'processing'
  useEffect(() => {
    if (videoStatus !== 'processing' || !currentScene?.id) return undefined;
    const interval = setInterval(async () => {
      try {
        const res = await getVideoStatus(currentScene.id);
        if (res.status) setVideoStatus(res.status);
        if (res.video_url) setVideoUrl(res.video_url);
        if (res.video_analysis) setVideoAnalysis(res.video_analysis);
        if (res.error_message) setError(res.error_message);
        if (res.status === 'completed' || res.status === 'failed') {
          clearInterval(interval);
          setAnalyzing(false);
          await refreshScenes();
        }
      } catch {
        // Keep polling interval resilient
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [videoStatus, currentScene?.id, refreshScenes]);

  const handleRefreshSignedUrl = async (isAutoRetry = false) => {
    if (!currentScene?.id) return;
    try {
      setRefreshingUrl(true);
      if (!isAutoRetry) setError(null);
      const res = await getVideoStatus(currentScene.id);
      if (res.status) setVideoStatus(res.status);
      if (res.video_analysis) setVideoAnalysis(res.video_analysis);
      if (res.video_url) {
        setVideoUrl(res.video_url);
        setError(res.error_message || null);
      } else {
        setVideoUrl(null);
        setError(res.error_message || 'Video clip missing or could not be signed from storage.');
      }
    } catch (err) {
      setError(err.message || 'Could not refresh signed playback URL.');
    } finally {
      setRefreshingUrl(false);
    }
  };

  const handlePlaybackError = async () => {
    if (playbackRetryCount < 1 && currentScene?.id) {
      setPlaybackRetryCount((c) => c + 1);
      await handleRefreshSignedUrl(true);
    } else {
      setError('Video playback failed — the signed URL expired or the file is absent in storage.');
    }
  };

  const handleUpload = async () => {
    if (!file || !currentScene?.id) return;
    try {
      setUploading(true);
      setUploadProgress(0);
      setError(null);
      const res = await uploadSceneVideo(currentScene.id, file, setUploadProgress);
      setVideoUrl(res.video_url);
      setVideoStatus(res.video_processing_status || 'uploaded');
      setVideoAnalysis(null);
      setFeedbackResults([]);
      setFile(null);
      setReplacing(false);
      await refreshScenes();
    } catch (err) {
      setError(err.message || 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyzeOnly = async () => {
    if (!currentScene?.id) return;
    try {
      setAnalyzing(true);
      setError(null);
      setVideoStatus('processing');
      const result = await analyzeSceneVideo(currentScene.id);
      setVideoAnalysis(result);
      setVideoStatus('completed');
      await refreshScenes();
    } catch (err) {
      setVideoStatus('failed');
      setError(err.message || 'Multimodal visual analysis failed.');
      await refreshScenes();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunFullAnalysisAndSimulation = async () => {
    if (!currentScene?.id) return;
    if (selectedPersonaIds.length === 0) {
      setError('Select at least one audience persona before running simulation.');
      return;
    }

    try {
      setRunningPipeline(true);
      setError(null);
      setStep(3);

      // Ensure real video multimodal analysis completes first if not done yet
      if (videoStatus !== 'completed') {
        setPipelineStageLabel('Downloading uploaded clip from private storage and inspecting frames with Gemini...');
        setVideoStatus('processing');
        const analysisRes = await analyzeSceneVideo(currentScene.id);
        setVideoAnalysis(analysisRes);
        setVideoStatus('completed');
      }

      setPipelineStageLabel(
        `Modeling responses across ${selectedPersonaIds.length} cultural audience persona${
          selectedPersonaIds.length === 1 ? '' : 's'
        }...`
      );
      const simRes = await simulateAudienceResponse(currentScene.id, selectedPersonaIds);
      setFeedbackResults(simRes.results || []);
      setSummary(simRes.overall_summary || null);
      setModelUsed(simRes.model_used || null);
      await refreshScenes();
    } catch (err) {
      if (videoStatus === 'processing') {
        setVideoStatus('failed');
      }
      setError(err.message || 'Audience simulation failed.');
    } finally {
      setRunningPipeline(false);
      setPipelineStageLabel('');
    }
  };

  const stepsWithStatus = AL_STEPS.map((s, idx) => {
    const num = idx + 1;
    let enabled = Boolean(currentScene);
    if (num === 2) enabled = Boolean(currentScene) && (videoStatus !== 'none' || Boolean(videoUrl));
    if (num === 3) enabled = Boolean(currentScene) && (feedbackResults.length > 0 || Boolean(videoAnalysis));
    if (num === 4) enabled = Boolean(currentScene) && (feedbackResults.length > 0 || Boolean(videoAnalysis));
    return {
      ...s,
      enabled,
      completed:
        num === 1
          ? videoStatus !== 'none'
          : num === 2
          ? selectedPersonaIds.length > 0 && step > 2
          : num === 3
          ? feedbackResults.length > 0 && step > 3
          : feedbackResults.length > 0,
    };
  });

  if (!currentProject && projects.length === 0) {
    return (
      <div className="em-page-container">
        <EmptyStateCard
          eyebrow="MODULE 02 • AUDIENCE LENS"
          title="No Film Project Selected"
          subtitle="Create a project first so uploaded cuts, video analyses, and simulated persona feedback can be persisted."
          actionLabel="+ Create Project"
          onAction={() => setShowProjModal(true)}
        />
        <ProjectManagerModal isOpen={showProjModal} onClose={() => setShowProjModal(false)} />
      </div>
    );
  }

  return (
    <div className="em-page-container em-workflow-shell">
      {/* Studio Subheader */}
      <div className="em-studio-context-bar">
        <div className="em-context-bar-left">
          <div className="em-context-pill">
            <span className="em-context-label">PROJECT</span>
            <strong>{currentProject?.name || 'Select a project'}</strong>
          </div>

          <div className="em-scene-picker-wrap">
            <label htmlFor="al-scene-select" className="em-context-label">
              SCENE CUT
            </label>
            <select
              id="al-scene-select"
              className="input-select select-compact"
              value={currentScene?.id || ''}
              onChange={(e) => {
                const match = scenes.find((s) => String(s.id) === e.target.value);
                if (match) setCurrentScene(match);
              }}
            >
              {scenes.length === 0 && <option value="">No scenes in project</option>}
              {scenes.map((sc, idx) => (
                <option key={sc.id} value={sc.id}>
                  Scene {idx + 1}: {sc.description.slice(0, 42)}
                  {sc.description.length > 42 ? '…' : ''} ({sc.video_processing_status || 'none'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="em-context-bar-right">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setShowSceneModal(true)}
            disabled={!currentProject}
          >
            + Add Scene Unit
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setShowProjModal(true)}
          >
            Manage Project
          </button>
        </div>
      </div>

      {!currentScene ? (
        <EmptyStateCard
          eyebrow="MODULE 02 • AUDIENCE LENS"
          title="Add or Select a Scene Unit"
          subtitle="Each video cut attaches to a scene inside your project so its frames and persona reactions are safely stored."
          actionLabel="+ Add Scene Unit"
          onAction={() => setShowSceneModal(true)}
        />
      ) : (
        <>
          <StepProgress steps={stepsWithStatus} currentStep={step} onStepSelect={setStep} />

          {error && <div className="error-banner-alert">⚠️ {error}</div>}

          {step === 1 && (
            <StageVideoUpload
              scene={currentScene}
              file={file}
              status={videoStatus}
              videoUrl={videoUrl}
              uploading={uploading}
              uploadProgress={uploadProgress}
              analyzing={analyzing}
              refreshingUrl={refreshingUrl}
              replacing={replacing}
              onFileSelected={(picked) => {
                setError(null);
                setFile(picked);
              }}
              onFileError={(msg) => setError(msg)}
              onUpload={handleUpload}
              onSetReplacing={setReplacing}
              onCancelReplace={() => {
                setReplacing(false);
                setFile(null);
              }}
              onRefreshSignedUrl={() => handleRefreshSignedUrl(false)}
              onPlaybackError={handlePlaybackError}
              onTriggerAnalyzeOnly={handleAnalyzeOnly}
              onContinueToAudience={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <StageAudienceSelect
              personas={personas}
              loadingPersonas={loadingPersonas}
              personaError={personaError}
              selectedPersonaIds={selectedPersonaIds}
              runningPipeline={runningPipeline}
              sceneStatus={videoStatus}
              onReloadPersonas={loadPersonas}
              onCreateCustomPersona={handleCreateCustomPersona}
              onChangeSelectedIds={setSelectedPersonaIds}
              onBackToUpload={() => setStep(1)}
              onRunSimulation={handleRunFullAnalysisAndSimulation}
            />
          )}

          {step === 3 && (
            <StageAudienceAnalysis
              scene={currentScene}
              videoAnalysis={videoAnalysis}
              feedbackResults={feedbackResults}
              summary={summary}
              modelUsed={modelUsed}
              runningPipeline={runningPipeline}
              pipelineStageLabel={pipelineStageLabel}
              onBackToAudience={() => setStep(2)}
              onOpenInsights={() => setStep(4)}
              onRerunSimulation={handleRunFullAnalysisAndSimulation}
            />
          )}

          {step === 4 && (
            <StageSceneInsights
              scene={currentScene}
              videoAnalysis={videoAnalysis}
              feedbackResults={feedbackResults}
              summary={summary}
              modelUsed={modelUsed}
              onBackToAnalysis={() => setStep(3)}
              onRefineShotDesigner={onNavigateToShotDesigner}
              onNavigateToExperiments={onNavigateToExperiments}
            />
          )}
        </>
      )}

      <ProjectManagerModal isOpen={showProjModal} onClose={() => setShowProjModal(false)} />
      <SceneCreateModal isOpen={showSceneModal} onClose={() => setShowSceneModal(false)} />
    </div>
  );
}

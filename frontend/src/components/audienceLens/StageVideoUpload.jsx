import React, { useState } from 'react';
import { PageHeader } from '../ui/PageHeader.jsx';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { UploadDropzone } from '../ui/UploadDropzone.jsx';
import { LoadingState } from '../ui/States.jsx';

export default function StageVideoUpload({
  scene,
  file,
  status,
  videoUrl,
  uploading,
  uploadProgress,
  analyzing,
  refreshingUrl,
  replacing,
  onFileSelected,
  onFileError,
  onUpload,
  onSetReplacing,
  onCancelReplace,
  onRefreshSignedUrl,
  onPlaybackError,
  onTriggerAnalyzeOnly,
  onContinueToAudience,
}) {
  const [fileCleared] = useState(false);
  const showDropzone =
    replacing || (!videoUrl && (status === 'none' || !scene?.video_storage_path)) || Boolean(file && !videoUrl);

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 01 • CLIP INGESTION"
        title={
          <>
            How might your audience <em>interpret</em> this scene?
          </>
        }
        subtitle="Upload an actual scene cut to private encrypted storage. Gemini multimodal vision inspects real frames—never placeholder text."
        actions={
          <button
            type="button"
            className="btn-primary btn-lg"
            onClick={onContinueToAudience}
            disabled={!scene || (status === 'none' && !videoUrl)}
          >
            Continue to Audience →
          </button>
        }
      />

      <CinematicCard className="em-form-panel">
        <div className="em-video-status-bar">
          <div>
            <span className="em-section-label">PRIVATE STORAGE PIPELINE</span>
            <h3 className="em-card-heading">
              Scene #{scene?.id}: {scene?.description?.slice(0, 72)}
              {(scene?.description?.length || 0) > 72 ? '…' : ''}
            </h3>
          </div>
          <span className={`pipeline-badge-status status-${status || 'none'}`}>
            {(status || 'none').toUpperCase()}
          </span>
        </div>

        {showDropzone && !fileCleared ? (
          <UploadDropzone
            file={file}
            uploading={uploading}
            uploadProgress={uploadProgress}
            replacing={replacing}
            hasExistingVideo={Boolean(videoUrl)}
            onFileValidated={onFileSelected}
            onValidationError={onFileError}
            onUpload={onUpload}
            onCancelReplace={onCancelReplace}
          />
        ) : (
          <div className="em-uploaded-preview-wrap">
            {videoUrl ? (
              <div className="video-wrapper">
                <video
                  src={videoUrl}
                  controls
                  preload="metadata"
                  className="scene-video-player"
                  onError={onPlaybackError}
                />
              </div>
            ) : (
              <div className="svariant-no-video">
                <span>Private signed playback URL expired or unavailable.</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={onRefreshSignedUrl}
                  disabled={refreshingUrl}
                >
                  {refreshingUrl ? 'Refreshing...' : '↻ Refresh Signed URL'}
                </button>
              </div>
            )}

            <div className="em-video-meta-actions">
              <div className="em-video-file-tag">
                <strong>Stored Cut:</strong>{' '}
                <span>{scene?.video_storage_path || 'Private clip in storage'}</span>
              </div>

              <div className="em-header-btn-group">
                {(status === 'uploaded' || status === 'failed') && !analyzing && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={onTriggerAnalyzeOnly}
                  >
                    {status === 'failed' ? '↻ Retry AI Visual Scan' : 'Run Visual Pre-Scan'}
                  </button>
                )}

                {status === 'processing' || analyzing ? (
                  <LoadingState size="small" message="Scanning uploaded frames..." />
                ) : null}

                {status === 'completed' && (
                  <span className="badge-analyzed-success">Visual Analysis Ready</span>
                )}

                {!uploading && !analyzing && status !== 'processing' && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => onSetReplacing(true)}
                  >
                    Replace Clip
                  </button>
                )}

                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={onContinueToAudience}
                >
                  Continue: Audience →
                </button>
              </div>
            </div>
          </div>
        )}
      </CinematicCard>
    </div>
  );
}

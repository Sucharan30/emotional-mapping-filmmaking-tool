import React, { useRef, useState } from 'react';

export function UploadDropzone({
  file,
  acceptedExtensions = ['mp4', 'mov', 'm4v'],
  maxSizeMb = 100,
  uploading = false,
  uploadProgress = 0,
  replacing = false,
  hasExistingVideo = false,
  onFileValidated,
  onValidationError,
  onUpload,
  onCancelReplace,
}) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const validateFile = (selectedFile) => {
    if (!selectedFile) return;
    const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
    if (!acceptedExtensions.includes(ext)) {
      if (onValidationError) {
        onValidationError(
          `Unsupported format (.${ext}). Please choose an ${acceptedExtensions
            .map((e) => e.toUpperCase())
            .join(', ')} clip.`
        );
      }
      return;
    }
    const sizeMb = selectedFile.size / (1024 * 1024);
    if (sizeMb > maxSizeMb) {
      if (onValidationError) {
        onValidationError(
          `Clip size (${sizeMb.toFixed(1)} MB) exceeds the ${maxSizeMb} MB ceiling.`
        );
      }
      return;
    }
    if (onFileValidated) onFileValidated(selectedFile);
  };

  return (
    <div
      className={`em-upload-dropzone ${dragOver ? 'is-dragover' : ''} ${
        file ? 'has-file' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) validateFile(dropped);
      }}
      onClick={() => !uploading && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        style={{ display: 'none' }}
        accept="video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) validateFile(picked);
        }}
      />

      <div className="em-dropzone-icon" aria-hidden="true">
        {file ? '🎞️' : '🎬'}
      </div>

      <div className="em-dropzone-copy">
        <h3 className="em-dropzone-title">
          {file ? file.name : 'Drop your scene cut here, or browse local files'}
        </h3>
        <p className="em-dropzone-sub">
          {file
            ? `${(file.size / (1024 * 1024)).toFixed(2)} MB • Ready for private upload`
            : `Supports ${acceptedExtensions.map((x) => x.toUpperCase()).join(', ')} up to ${maxSizeMb} MB • Stored privately in encrypted bucket`}
        </p>
      </div>

      {uploading && (
        <div className="em-upload-progress-wrap" onClick={(e) => e.stopPropagation()}>
          <div className="em-upload-progress-bar">
            <div
              className="em-upload-progress-fill"
              style={{ width: `${Math.max(5, uploadProgress)}%` }}
            />
          </div>
          <span className="em-upload-progress-label">
            Uploading clip to private storage... {uploadProgress}%
          </span>
        </div>
      )}

      <div className="em-dropzone-actions" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {file ? 'Choose Different File' : 'Choose Video File'}
        </button>

        {file && (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => onUpload && onUpload()}
            disabled={uploading}
          >
            {uploading ? 'Uploading...' : 'Upload Clip to Storage →'}
          </button>
        )}

        {replacing && hasExistingVideo && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => onCancelReplace && onCancelReplace()}
            disabled={uploading}
          >
            Cancel Replace
          </button>
        )}
      </div>
    </div>
  );
}

export default UploadDropzone;

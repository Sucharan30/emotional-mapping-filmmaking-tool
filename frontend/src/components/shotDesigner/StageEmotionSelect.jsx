import React from 'react';
import { EMOTION_CATALOG } from '../../assets/cinematic/index.js';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { EmotionCard } from '../ui/EmotionCard.jsx';

export default function StageEmotionSelect({
  selectedEmotion,
  supportedEmotions,
  onSelectEmotion,
  onContinue,
}) {
  const allowedSet =
    Array.isArray(supportedEmotions) && supportedEmotions.length > 0
      ? new Set(supportedEmotions.map((e) => e.toLowerCase()))
      : null;

  const availableEmotions = allowedSet
    ? EMOTION_CATALOG.filter((e) => allowedSet.has(e.key))
    : EMOTION_CATALOG;

  const primaryEmotions = availableEmotions.filter((e) => e.featured);
  const secondaryEmotions = availableEmotions.filter((e) => !e.featured);

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 01 • EMOTIONAL TARGET"
        title={
          <>
            What do you want the audience to <em>feel</em>?
          </>
        }
        subtitle="Select the primary psychological target guiding your camera distance, lens choice, and viewer alignment."
        actions={
          <button
            type="button"
            className="btn-primary btn-lg"
            onClick={onContinue}
            disabled={!selectedEmotion}
          >
            Continue to Scene →
          </button>
        }
      />

      <div className="em-emotion-grid-primary">
        {primaryEmotions.map((item) => (
          <EmotionCard
            key={item.key}
            emotionKey={item.key}
            title={item.title}
            subtitle={item.subtitle}
            image={item.image}
            selected={selectedEmotion === item.key}
            onSelect={onSelectEmotion}
          />
        ))}
      </div>

      {secondaryEmotions.length > 0 && (
        <div className="em-secondary-emotions-block">
          <div className="em-subsection-header">
            <SectionLabel>EXTENDED EMOTIONAL SPECTRUM</SectionLabel>
            <span className="em-muted-copy">Additional emotional registers supported by the backend engine</span>
          </div>
          <div className="em-emotion-grid-secondary">
            {secondaryEmotions.map((item) => (
              <EmotionCard
                key={item.key}
                emotionKey={item.key}
                title={item.title}
                subtitle={item.subtitle}
                image={item.image}
                selected={selectedEmotion === item.key}
                onSelect={onSelectEmotion}
              />
            ))}
          </div>
        </div>
      )}

      <div className="em-stage-footer-bar">
        <span className="em-footer-note">
          Selected Target:{' '}
          <strong className="text-gold">
            {selectedEmotion ? selectedEmotion.toUpperCase() : 'None selected'}
          </strong>
        </span>
        <button
          type="button"
          className="btn-primary"
          onClick={onContinue}
          disabled={!selectedEmotion}
        >
          Step 2: Describe Scene →
        </button>
      </div>
    </div>
  );
}

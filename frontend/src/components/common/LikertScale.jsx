/**
 * components/common/LikertScale.jsx — 1 to 7 Perception Rating Visualizer.
 */

import React from 'react';

const ANCHORS = {
  empathy: {
    1: 'Detached / Cold',
    4: 'Moderate Identification',
    7: 'Deep Visceral Empathy',
  },
  power: {
    1: 'Vulnerable / Submissive',
    4: 'Balanced Authority',
    7: 'Dominant / Commanding',
  },
  blame: {
    1: 'Wholly Blameless',
    4: 'Ambiguous Responsibility',
    7: 'Fully Culpable',
  },
  intensity: {
    1: 'Calm / Subdued',
    4: 'Engaged',
    7: 'Overwhelming Intensity',
  },
};

export default function LikertScale({
  metricKey = 'empathy',
  label = 'Empathy Score',
  value,
  interactive = false,
  onChange,
}) {
  const parsed = Number.parseFloat(value);
  const numVal = Number.isFinite(parsed) ? parsed : 1.0;
  const percentage = Math.max(0, Math.min(100, ((numVal - 1) / 6) * 100));

  const getColor = (v) => {
    if (v < 3.0) return '#9a9b9e'; // Muted slate
    if (v <= 5.0) return '#d4af37'; // Warm cinematic gold
    return '#e6c968'; // Luminous high-intensity gold
  };

  const currentColor = getColor(numVal);
  const anchors = ANCHORS[metricKey] || ANCHORS.empathy;

  return (
    <div className="likert-scale-container">
      <div className="likert-header">
        <span className="likert-label">{label}</span>
        <span
          className="likert-value-badge"
          style={{
            backgroundColor: 'rgba(212, 175, 55, 0.1)',
            color: currentColor,
            borderColor: 'rgba(212, 175, 55, 0.32)',
          }}
        >
          {numVal.toFixed(1)} / 7.0
        </span>
      </div>

      {interactive ? (
        <div className="likert-interactive-group">
          {[1, 2, 3, 4, 5, 6, 7].map((num) => (
            <button
              key={num}
              type="button"
              className={`likert-step-btn ${Math.round(numVal) === num ? 'selected' : ''}`}
              onClick={() => onChange && onChange(num)}
            >
              {num}
            </button>
          ))}
        </div>
      ) : (
        <div className="likert-track">
          <div
            className="likert-bar"
            style={{
              width: `${percentage}%`,
              backgroundColor: currentColor,
            }}
          />
        </div>
      )}

      <div className="likert-anchors">
        <span className="anchor-min">1: {anchors[1]}</span>
        <span className="anchor-mid">4: {anchors[4]}</span>
        <span className="anchor-max">7: {anchors[7]}</span>
      </div>
    </div>
  );
}

/**
 * components/experiments/ExperimentResultsDashboard.jsx — Empirical Analysis & Exportable Report.
 */

import React, { useState, useEffect } from 'react';
import { getExperimentResults } from '../../api/experiments.js';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { ChartContainer, InsightCard } from '../ui/InsightCard.jsx';
import { ErrorState, LoadingState } from '../ui/States.jsx';

export default function ExperimentResultsDashboard({ experimentId }) {
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchResults = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getExperimentResults(experimentId);
      setResults(data);
    } catch (err) {
      setError(err.message || 'Failed to compute empirical analysis.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (experimentId) {
      fetchResults();
    }
  }, [experimentId]);

  const handleExportJson = () => {
    if (!results) return;
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `experiment-${results.public_code || results.experiment_id}-results.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!results) return;
    const rows = [
      [
        'experiment_code',
        'variant_label',
        'scene_id',
        'metric_name',
        'ai_predicted_mean',
        'human_mean',
        'human_std_dev',
        'human_median',
        'human_iqr',
        'human_count',
        'delta_ai_minus_human',
        'mae',
      ],
    ];

    (results.variants || []).forEach((v) => {
      Object.values(v.metrics || {}).forEach((m) => {
        rows.push([
          results.public_code,
          v.variant_label,
          v.scene_id,
          m.metric_name,
          m.ai_predicted_mean ?? '',
          m.human_stats?.mean ?? '',
          m.human_stats?.std_dev ?? '',
          m.human_stats?.median ?? '',
          m.human_stats?.iqr ?? '',
          m.human_stats?.count ?? 0,
          m.delta ?? '',
          m.mean_absolute_error ?? '',
        ]);
      });
    });

    const csvText = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `experiment-${results.public_code || results.experiment_id}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <LoadingState message="Calculating Welch's t-test, AI vs. Human divergence, and IQR..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Statistical Analysis Unavailable"
        message={error}
        onRetry={fetchResults}
        retryLabel="↻ Recalculate Statistics"
      />
    );
  }

  if (!results) return null;

  return (
    <div className="em-results-stack">
      {/* KPI Overview */}
      <div className="results-kpi-grid">
        <CinematicCard className="kpi-card">
          <SectionLabel>REAL HUMAN DATA</SectionLabel>
          <span className="kpi-value">{results.total_human_participants}</span>
          <span className="kpi-subtext">Discrete anonymous survey submissions</span>
        </CinematicCard>

        <CinematicCard className="kpi-card">
          <SectionLabel>A/B CONDITIONS</SectionLabel>
          <span className="kpi-value">{results.variants?.length || 0}</span>
          <span className="kpi-subtext">Scene cuts under empirical test</span>
        </CinematicCard>

        <CinematicCard className="kpi-card">
          <SectionLabel>EXPORTABLE DATASET</SectionLabel>
          <div className="em-export-btns-row">
            <button type="button" className="btn-secondary btn-sm" onClick={handleExportCsv}>
              Export CSV
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={handleExportJson}>
              Export JSON
            </button>
          </div>
          <span className="kpi-subtext">Study Code: {results.public_code}</span>
        </CinematicCard>
      </div>

      {/* Hypothesis & Executive Findings */}
      <div className="em-insights-top-grid">
        {results.hypothesis && (
          <InsightCard eyebrow="HYPOTHESIS" title="Tested expectation">
            <p className="em-editorial-lead">"{results.hypothesis}"</p>
          </InsightCard>
        )}
        <InsightCard
          eyebrow="EMPIRICAL SYNTHESIS"
          title="Experiment-level findings"
          className={!results.hypothesis ? 'em-insight-featured' : ''}
        >
          <p className="em-insight-copy">{results.overall_interpretation}</p>
        </InsightCard>
      </div>

      {/* Comparative Charts & Descriptive Statistics per Variant */}
      <ChartContainer
        eyebrow="AI PREDICTION VS. EMPIRICAL HUMAN DATA"
        title="Variant Perception Comparison (1–7 Scale)"
        subtitle="Strict separation between AI simulated persona predictions (gold) and human participant empirical ratings (sage)."
        actions={
          <button type="button" className="btn-secondary btn-sm" onClick={fetchResults}>
            ↻ Recalculate
          </button>
        }
      >
        {results.total_human_participants === 0 && (
          <div className="warning-banner-callout" style={{ marginBottom: '1.25rem' }}>
            Zero human participant responses recorded so far. Activate the experiment and share the anonymous survey link above to begin collecting human data.
          </div>
        )}

        {(results.variants || []).length === 0 ? (
          <p className="em-muted-copy">
            No scene variants linked yet. Attach scenes above to compare AI persona means with human empirical responses.
          </p>
        ) : (
          <div className="variant-comparisons-grid">
            {results.variants.map((v) => (
              <div key={v.scene_id} className="variant-analysis-card">
                <div className="vcard-header">
                  <span className="vcard-label">VARIANT {v.variant_label}</span>
                  <span className="vcard-sample">
                    <strong>{v.human_response_count}</strong> Human Responses •{' '}
                    <strong>{v.ai_prediction_count}</strong> AI Persona Predictions
                  </span>
                </div>
                <p className="vcard-desc">{v.scene_description}</p>

                {/* Comparative Dual Bars */}
                <div className="visual-bar-chart">
                  <div className="vbar-legend">
                    <span className="legend-item">
                      <i className="legend-dot dot-ai" /> AI Predicted Mean
                    </span>
                    <span className="legend-item">
                      <i className="legend-dot dot-human" /> Human Empirical Mean
                    </span>
                  </div>

                  {Object.entries(v.metrics || {}).map(([key, metric]) => {
                    const aiVal = metric.ai_predicted_mean;
                    const humVal = metric.human_stats ? metric.human_stats.mean : null;
                    const aiPct =
                      aiVal !== null && aiVal !== undefined
                        ? Math.max(0, Math.min(100, ((aiVal - 1) / 6) * 100))
                        : 0;
                    const humPct =
                      humVal !== null && humVal !== undefined
                        ? Math.max(0, Math.min(100, ((humVal - 1) / 6) * 100))
                        : 0;

                    return (
                      <div key={`bar-${key}`} className="vbar-metric-group">
                        <div className="vbar-label-row">
                          <span className="vbar-name">{metric.metric_name.replace(/_/g, ' ')}</span>
                          <span className="vbar-scores">
                            AI: {aiVal !== null && aiVal !== undefined ? aiVal.toFixed(2) : 'N/A'} | Human:{' '}
                            {humVal !== null && humVal !== undefined ? humVal.toFixed(2) : 'No responses'}
                          </span>
                        </div>
                        <div className="vbar-track">
                          <div className="vbar-fill vbar-fill-ai" style={{ width: `${aiPct}%` }} />
                        </div>
                        <div className="vbar-track">
                          <div className="vbar-fill vbar-fill-human" style={{ width: `${humPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Descriptive Distribution Table */}
                <div className="metrics-comparison-table">
                  <div className="table-header-row">
                    <span>Dimension</span>
                    <span>AI Mean</span>
                    <span>Human Mean (SD)</span>
                    <span>Median / IQR (Range)</span>
                    <span>Delta / MAE</span>
                  </div>

                  {Object.entries(v.metrics || {}).map(([key, metric]) => {
                    const hs = metric.human_stats;
                    const delta = metric.delta;
                    return (
                      <div key={key} className="table-data-row">
                        <span className="metric-name">{metric.metric_name.replace(/_/g, ' ')}</span>
                        <span className="val-ai">
                          {metric.ai_predicted_mean !== null && metric.ai_predicted_mean !== undefined
                            ? metric.ai_predicted_mean.toFixed(2)
                            : 'N/A'}
                        </span>
                        <span className="val-human">
                          {hs ? `${hs.mean.toFixed(2)} (±${hs.std_dev.toFixed(2)})` : 'No data'}
                        </span>
                        <span className="val-dist">
                          {hs
                            ? `${hs.median.toFixed(1)} / ${hs.iqr.toFixed(1)} (${hs.min_score}–${hs.max_score})`
                            : '—'}
                        </span>
                        <span className="val-delta">
                          {delta !== null && delta !== undefined
                            ? `${delta > 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)}`
                            : '—'}
                          {metric.mean_absolute_error !== null && metric.mean_absolute_error !== undefined
                            ? ` (MAE ${metric.mean_absolute_error.toFixed(2)})`
                            : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </ChartContainer>

      {/* Inferential A/B Testing (Welch's t-test) */}
      {results.variant_comparisons && results.variant_comparisons.length > 0 && (
        <ChartContainer
          eyebrow="INFERENTIAL STATISTICS"
          title="A/B Variant Comparison (Welch’s t-test)"
          subtitle="Two-sample test across human empirical submissions comparing Variant A and Variant B."
        >
          <div className="ttest-grid">
            {results.variant_comparisons.map((comp) => (
              <div key={comp.metric_name} className="ttest-card">
                <div className="ttest-card-header">
                  <span className="ttest-metric">{comp.metric_name.toUpperCase()}</span>
                  <span
                    className={`badge-significance ${
                      comp.statistically_significant ? 'sig-true' : 'sig-false'
                    }`}
                  >
                    {comp.statistically_significant ? 'p < 0.05 (Significant)' : 'p ≥ 0.05 (Not Significant)'}
                  </span>
                </div>

                <div className="ttest-means-row">
                  <div>
                    <span className="mean-label">Variant A</span>
                    <strong className="mean-val">{comp.variant_a_mean.toFixed(2)}</strong>
                  </div>
                  <div className="diff-arrow" aria-hidden="true">→</div>
                  <div>
                    <span className="mean-label">Variant B</span>
                    <strong className="mean-val">{comp.variant_b_mean.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span className="mean-label">Difference</span>
                    <strong className="mean-val text-gold">
                      {comp.mean_difference > 0
                        ? `+${comp.mean_difference.toFixed(2)}`
                        : comp.mean_difference.toFixed(2)}
                    </strong>
                  </div>
                </div>

                <div className="ttest-stats-readout">
                  <span><strong>Test:</strong> {comp.test_name}</span>
                  {comp.test_statistic !== null && <span><strong>t:</strong> {comp.test_statistic}</span>}
                  {comp.p_value !== null && <span><strong>p:</strong> {comp.p_value}</span>}
                </div>

                <p className="ttest-interpretation">{comp.interpretation}</p>
              </div>
            ))}
          </div>
        </ChartContainer>
      )}

      {/* Methodological Limitations */}
      {results.methodological_limitations?.length > 0 && (
        <CinematicCard className="em-form-panel">
          <SectionLabel>METHODOLOGY &amp; GUARDRAILS</SectionLabel>
          <h4 className="em-card-heading" style={{ marginBottom: '0.65rem' }}>
            Statistical Constraints &amp; Caveats
          </h4>
          <ul className="em-bullet-list">
            {results.methodological_limitations.map((lim, i) => (
              <li key={i}>{lim}</li>
            ))}
          </ul>
        </CinematicCard>
      )}
    </div>
  );
}

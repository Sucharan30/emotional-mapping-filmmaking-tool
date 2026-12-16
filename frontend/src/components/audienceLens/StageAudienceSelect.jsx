import React, { useState, useMemo } from 'react';
import { PageHeader } from '../ui/PageHeader.jsx';
import { SectionLabel } from '../ui/SectionLabel.jsx';
import { CinematicCard } from '../ui/CinematicCard.jsx';
import { PersonaCard } from '../ui/PersonaCard.jsx';
import { EmptyStateCard, ErrorState, LoadingState } from '../ui/States.jsx';

const COHORT_PRESETS = [
  {
    id: 'all',
    label: 'All Database Personas',
    match: () => true,
  },
  {
    id: 'teen',
    label: 'Global Teen Audience',
    match: (p) =>
      /(1[4-9]|2[0-2]|teen|youth|gen z)/i.test(
        `${p.age_range || ''} ${p.name || ''} ${p.description || ''}`
      ),
  },
  {
    id: 'indian',
    label: 'Indian Young Adults',
    match: (p) =>
      /(india|south asia|hindi|mumbai|delhi|bengaluru|tamil|bengali)/i.test(
        `${p.region || ''} ${p.language || ''} ${p.cultural_context || ''} ${p.description || ''}`
      ),
  },
  {
    id: 'family',
    label: 'Family Audience',
    match: (p) =>
      (p.film_familiarity || '').toLowerCase() === 'casual' ||
      /(family|general|mainstream|casual|parent)/i.test(
        `${p.cultural_context || ''} ${p.description || ''} ${p.film_familiarity || ''}`
      ),
  },
  {
    id: 'festival',
    label: 'Film Festival Audience',
    match: (p) =>
      (p.film_familiarity || '').toLowerCase() === 'enthusiast' ||
      /(festival|arthouse|cinephile|critic|enthusiast)/i.test(
        `${p.cultural_context || ''} ${p.description || ''} ${p.film_familiarity || ''}`
      ),
  },
];

export default function StageAudienceSelect({
  personas = [],
  loadingPersonas,
  personaError,
  selectedPersonaIds = [],
  runningPipeline,
  sceneStatus,
  onReloadPersonas,
  onCreateCustomPersona,
  onChangeSelectedIds,
  onBackToUpload,
  onRunSimulation,
}) {
  const [activePreset, setActivePreset] = useState('all');
  const [familiarityFilter, setFamiliarityFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [ageRangeNote, setAgeRangeNote] = useState('');
  const [culturalNote, setCulturalNote] = useState('');
  const [audienceDescNote, setAudienceDescNote] = useState('');
  const [customPersonaName, setCustomPersonaName] = useState('');
  const [savingPersona, setSavingPersona] = useState(false);
  const [customPersonaError, setCustomPersonaError] = useState(null);
  const [presetMessage, setPresetMessage] = useState(null);

  const selectedPrimary = useMemo(
    () => personas.find((p) => selectedPersonaIds.includes(p.id)) || personas[0] || null,
    [personas, selectedPersonaIds]
  );

  const filteredPersonas = useMemo(() => {
    return personas.filter((p) => {
      if (familiarityFilter && (p.film_familiarity || '').toLowerCase() !== familiarityFilter.toLowerCase()) {
        return false;
      }
      if (regionFilter && !(p.region || '').toLowerCase().includes(regionFilter.toLowerCase())) {
        return false;
      }
      if (languageFilter && !(p.language || '').toLowerCase().includes(languageFilter.toLowerCase())) {
        return false;
      }
      if (
        ageRangeNote &&
        !(p.age_range || '').toLowerCase().includes(ageRangeNote.toLowerCase())
      ) {
        return false;
      }
      if (
        culturalNote &&
        !`${p.cultural_context || ''} ${p.description || ''}`
          .toLowerCase()
          .includes(culturalNote.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [personas, familiarityFilter, regionFilter, languageFilter, ageRangeNote, culturalNote]);

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setFamiliarityFilter('');
    setRegionFilter('');
    setLanguageFilter('');
    setAgeRangeNote('');
    setCulturalNote('');

    const matched = personas.filter(preset.match);
    if (matched.length > 0) {
      onChangeSelectedIds(matched.map((p) => p.id));
      setPresetMessage(
        `Preset "${preset.label}" selected ${matched.length} matching database ${
          matched.length === 1 ? 'persona' : 'personas'
        }.`
      );
    } else if (personas.length > 0) {
      // Fall back honestly without fabricating nonexistent persona records
      setPresetMessage(
        `No pre-seeded persona explicitly matched "${preset.label}"; refine filters or select from the available database personas below.`
      );
    }
  };

  const togglePersona = (id) => {
    if (selectedPersonaIds.includes(id)) {
      onChangeSelectedIds(selectedPersonaIds.filter((pid) => pid !== id));
    } else {
      onChangeSelectedIds([...selectedPersonaIds, id]);
    }
  };

  const handleSaveCustomPersona = async () => {
    if (!onCreateCustomPersona) return;
    const trimmedName = customPersonaName.trim();
    if (trimmedName.length < 2) {
      setCustomPersonaError('Enter a custom persona name (at least 2 characters).');
      return;
    }
    try {
      setSavingPersona(true);
      setCustomPersonaError(null);
      const created = await onCreateCustomPersona({
        name: trimmedName,
        age_range: ageRangeNote.trim() || undefined,
        region: regionFilter.trim() || undefined,
        language: languageFilter.trim() || undefined,
        film_familiarity: familiarityFilter || undefined,
        cultural_context: culturalNote.trim() || undefined,
        description: audienceDescNote.trim() || undefined,
      });
      setCustomPersonaName('');
      setAgeRangeNote('');
      setRegionFilter('');
      setLanguageFilter('');
      setFamiliarityFilter('');
      setCulturalNote('');
      setAudienceDescNote('');
      setPresetMessage(`Custom persona "${created.name}" saved to Supabase and selected for simulation.`);
    } catch (err) {
      setCustomPersonaError(err.message || 'Could not save custom persona.');
    } finally {
      setSavingPersona(false);
    }
  };

  return (
    <div className="em-stage-section">
      <PageHeader
        eyebrow="STEP 02 • AUDIENCE CONFIGURATION"
        title={
          <>
            Who is this film <em>for</em>?
          </>
        }
        subtitle="Filter by demographic profile or choose cultural viewing cohorts from your active persona database to run AI simulation."
        actions={
          <div className="em-header-btn-group">
            <button type="button" className="btn-secondary" onClick={onBackToUpload} disabled={runningPipeline}>
              ← Back to Video
            </button>
            <button
              type="button"
              className="btn-primary btn-lg"
              onClick={onRunSimulation}
              disabled={runningPipeline || selectedPersonaIds.length === 0 || sceneStatus === 'none'}
            >
              {runningPipeline
                ? 'Analyzing & Simulating...'
                : sceneStatus === 'completed'
                ? 'Simulate Audience →'
                : 'Analyze Video & Simulate →'}
            </button>
          </div>
        }
      />

      {/* Quick Presets */}
      <div className="em-preset-bar">
        <span className="em-section-label">QUICK AUDIENCE PRESETS</span>
        <div className="em-preset-pills">
          {COHORT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`em-preset-pill ${activePreset === preset.id ? 'active' : ''}`}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {presetMessage && <p className="em-preset-note">{presetMessage}</p>}
      </div>

      <div className="em-two-col-workflow">
        {/* Left: Structured Demographic Filters & Selected Cohort Inspector */}
        <aside className="em-workflow-side-col">
          <CinematicCard className="em-form-panel">
            <SectionLabel>AUDIENCE TARGET PROFILE</SectionLabel>
            <h3 className="em-card-heading">Demographic Lens &amp; Filters</h3>
            <p className="em-muted-copy" style={{ marginBottom: '1rem' }}>
              Filter or refine cohorts dynamically against the database personas sent to <code>/simulate-audience</code>.
            </p>

            <div className="form-group">
              <label htmlFor="al-age-filter">Age Range</label>
              <input
                id="al-age-filter"
                type="text"
                className="input-text"
                placeholder={selectedPrimary?.age_range || 'e.g. 22-28'}
                value={ageRangeNote}
                onChange={(e) => setAgeRangeNote(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="al-region-filter">Region</label>
              <input
                id="al-region-filter"
                type="text"
                className="input-text"
                placeholder={selectedPrimary?.region || 'e.g. North America, South Asia'}
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="al-lang-filter">Primary Language</label>
              <input
                id="al-lang-filter"
                type="text"
                className="input-text"
                placeholder={selectedPrimary?.language || 'e.g. English, Hindi'}
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="al-fam-filter">Film Familiarity</label>
              <select
                id="al-fam-filter"
                className="input-select"
                value={familiarityFilter}
                onChange={(e) => setFamiliarityFilter(e.target.value)}
              >
                <option value="">All familiarity levels</option>
                <option value="Casual">Casual viewer</option>
                <option value="Regular">Regular viewer</option>
                <option value="Enthusiast">Film enthusiast</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="al-culture-filter">Cultural Context Keyword</label>
              <input
                id="al-culture-filter"
                type="text"
                className="input-text"
                placeholder="e.g. independent, mainstream, festival"
                value={culturalNote}
                onChange={(e) => setCulturalNote(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="al-desc-note">Persona Description / Screening Notes</label>
              <textarea
                id="al-desc-note"
                className="input-textarea"
                rows="2"
                placeholder="Viewing sensibilities, critical perspective, or target distribution focus..."
                value={audienceDescNote}
                onChange={(e) => setAudienceDescNote(e.target.value)}
              />
            </div>

            {onCreateCustomPersona && (
              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="form-group">
                  <label htmlFor="al-custom-name">Save Custom Persona Name</label>
                  <input
                    id="al-custom-name"
                    type="text"
                    className="input-text"
                    placeholder="e.g. Regional Indie Critic"
                    value={customPersonaName}
                    onChange={(e) => setCustomPersonaName(e.target.value)}
                    disabled={savingPersona}
                  />
                </div>
                {customPersonaError && (
                  <p className="em-preset-note" style={{ color: '#f87171', marginBottom: '0.5rem' }}>
                    {customPersonaError}
                  </p>
                )}
                <button
                  type="button"
                  className="btn-secondary btn-sm em-full-width"
                  onClick={handleSaveCustomPersona}
                  disabled={savingPersona || !customPersonaName.trim()}
                >
                  {savingPersona ? 'Saving Custom Persona...' : '+ Save & Select Custom Persona'}
                </button>
              </div>
            )}

            {(ageRangeNote || regionFilter || languageFilter || familiarityFilter || culturalNote) && (
              <button
                type="button"
                className="btn-secondary btn-sm em-full-width"
                onClick={() => {
                  setAgeRangeNote('');
                  setRegionFilter('');
                  setLanguageFilter('');
                  setFamiliarityFilter('');
                  setCulturalNote('');
                }}
              >
                Reset Demographic Filters
              </button>
            )}
          </CinematicCard>
        </aside>

        {/* Right: Real Backend Persona Selection Grid */}
        <div className="em-workflow-main-col">
          <div className="em-recs-meta-strip">
            <span className="em-muted-copy">
              Selected for Simulation: <strong>{selectedPersonaIds.length}</strong> /{' '}
              {personas.length} personas
            </span>
            <div className="em-header-btn-group">
              <button
                type="button"
                className="btn-link-subtle"
                onClick={() => onChangeSelectedIds(filteredPersonas.map((p) => p.id))}
                disabled={filteredPersonas.length === 0}
              >
                Select Shown ({filteredPersonas.length})
              </button>
              <button
                type="button"
                className="btn-link-subtle"
                onClick={() => onChangeSelectedIds([])}
              >
                Clear Selection
              </button>
            </div>
          </div>

          {loadingPersonas ? (
            <LoadingState message="Loading demographic audience personas..." />
          ) : personaError ? (
            <ErrorState
              title="Could Not Load Personas"
              message={personaError}
              onRetry={onReloadPersonas}
            />
          ) : personas.length === 0 ? (
            <EmptyStateCard
              eyebrow="NO PERSONAS SEEDED"
              title="No Personas Available in Database"
              subtitle="Seed the personas table via the database setup script to enable audience simulation."
            />
          ) : filteredPersonas.length === 0 ? (
            <EmptyStateCard
              eyebrow="NO FILTER MATCHES"
              title="No Database Personas Match Those Filters"
              subtitle="Broaden your region, language, or familiarity filter to display matching cohorts."
              actionLabel="Reset Filters"
              onAction={() => {
                setAgeRangeNote('');
                setRegionFilter('');
                setLanguageFilter('');
                setFamiliarityFilter('');
                setCulturalNote('');
              }}
            />
          ) : (
            <div className="em-persona-cards-grid">
              {filteredPersonas.map((persona) => (
                <PersonaCard
                  key={persona.id}
                  persona={persona}
                  selected={selectedPersonaIds.includes(persona.id)}
                  onToggle={togglePersona}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

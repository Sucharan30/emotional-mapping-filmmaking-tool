import React from 'react';

/**
 * Editorial 4-stage horizontal workflow progress indicator.
 */
export function StepProgress({ steps, currentStep, onStepSelect }) {
  return (
    <nav className="em-step-progress" aria-label="Workflow steps">
      <ol className="em-step-list">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isCurrent = stepNumber === currentStep;
          const isCompleted = step.completed || stepNumber < currentStep;
          const isClickable = Boolean(onStepSelect && step.enabled !== false);

          return (
            <React.Fragment key={step.id || stepNumber}>
              <li className="em-step-item">
                <button
                  type="button"
                  className={`em-step-btn ${isCurrent ? 'is-current' : ''} ${
                    isCompleted ? 'is-completed' : ''
                  }`}
                  onClick={() => isClickable && onStepSelect(stepNumber)}
                  disabled={!isClickable}
                >
                  <span className="em-step-num">
                    {isCompleted && !isCurrent ? '✓' : String(stepNumber).padStart(2, '0')}
                  </span>
                  <span className="em-step-copy">
                    <span className="em-step-title">{step.title}</span>
                    {step.subtitle && <span className="em-step-sub">{step.subtitle}</span>}
                  </span>
                </button>
              </li>
              {index < steps.length - 1 && (
                <li className={`em-step-divider ${isCompleted ? 'is-completed' : ''}`} aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export default StepProgress;

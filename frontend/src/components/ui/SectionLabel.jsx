import React from 'react';

export function SectionLabel({ children, className = '' }) {
  return <span className={`em-section-label ${className}`.trim()}>{children}</span>;
}

export default SectionLabel;

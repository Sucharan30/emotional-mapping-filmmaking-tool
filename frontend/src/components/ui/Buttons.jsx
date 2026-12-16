import React from 'react';

export function PrimaryButton({
  children,
  type = 'button',
  size = 'md',
  className = '',
  ...props
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <button
      type={type}
      className={`btn-primary ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  type = 'button',
  size = 'md',
  className = '',
  ...props
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <button
      type={type}
      className={`btn-secondary ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

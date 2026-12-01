import React from 'react';

interface PageLoaderProps {
  label?: string;
  fullScreen?: boolean;
}

export default function PageLoader({
  label = 'Cargando vista clínica...',
  fullScreen = false,
}: PageLoaderProps) {
  if (fullScreen) {
    return (
      <div className="app-boot-loader" role="status" aria-live="polite">
        <div className="app-boot-card">
          <progress aria-label={label} className="loading-spinner" />
          <div className="app-boot-title">Expediente Clínico Digital</div>
          <div className="app-boot-subtitle">{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-skeleton-wrap" role="status" aria-live="polite" aria-label={label}>
      <div className="page-skeleton-header">
        <div className="skeleton-bar skeleton-bar-title" />
        <div className="skeleton-bar skeleton-bar-sub" />
      </div>
      <div className="page-skeleton-grid">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="page-skeleton-body">
        <div className="skeleton-row" />
        <div className="skeleton-row" />
        <div className="skeleton-row skeleton-row-short" />
      </div>
      <div className="page-skeleton-status">
        <progress aria-label={label} className="loading-spinner loading-spinner-sm" />
        <span>{label}</span>
      </div>
    </div>
  );
}

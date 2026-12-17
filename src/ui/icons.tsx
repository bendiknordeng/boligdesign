/** Enkle strek-ikoner (1.4px), tegnet for appen. */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icon = {
  plan: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3 3h14v14H3zM11 3v7h6M3 10h4v3M7 16v1" />
    </svg>
  ),
  cube: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M10 2l7 4v8l-7 4-7-4V6zM3 6l7 4 7-4m-7 4v8" />
    </svg>
  ),
  eye: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M1.5 10Q10 -2 18.5 10Q10 22 1.5 10ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0" />
    </svg>
  ),
  search: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0M12.5 12.5l5 5" />
    </svg>
  ),
  map: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M2.5 5.5L7.5 3.5l5 2 5-2v11l-5 2-5-2-5 2zM7.5 3.5v11M12.5 5.5v11" />
    </svg>
  ),
  help: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M7.7 7.8a2.35 2.35 0 1 1 3.6 2c-.9.5-1.3.9-1.3 1.9m0 2.5v.1" />
    </svg>
  ),
  hide: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3 3l14 14M7.5 4.5q6-1 11 5.5l-2.7 3M4.3 6.6L1.5 10q6 8 12.2 4.7" />
    </svg>
  ),
  layers: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M10 2l8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4" />
    </svg>
  ),
  settings: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3 6h8m4 0h2M3 14h2m4 0h8M15 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0" />
    </svg>
  ),
  fit: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3 8V3h5m4 0h5v5M3 12v5h5m4 0h5v-5M7 7h6v6H7z" />
    </svg>
  ),
  copy: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M7 7h10v10H7zM13 4V3H3v10h1" />
    </svg>
  ),
  wallsFull: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M3 16V6l7-3 7 3v10" />
      <path d="M3 16h14" />
      <path d="M7 16v-5h6v5" />
    </svg>
  ),
  wallsCut: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M3 16v-5h14v5" />
      <path d="M3 16h14" />
      <path d="M3 8h2M7 8h2M11 8h2M15 8h2" />
    </svg>
  ),
  wallsNone: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M3 15l7 2 7-2-7-2z" />
    </svg>
  ),
  furniture: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M4 10V7.5A1.5 1.5 0 0 1 5.5 6h9A1.5 1.5 0 0 1 16 7.5V10" />
      <path d="M3 10.5h14v3H3z" />
      <path d="M5 13.5V15M15 13.5V15" />
    </svg>
  ),
  dims: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M3 7v6M17 7v6M3 10h14" />
      <path d="M5.5 8.5L3 10l2.5 1.5M14.5 8.5L17 10l-2.5 1.5" />
    </svg>
  ),
  ruler: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3.5 13.5L13.5 3.5l3 3-10 10zM6.5 10.5l1.5 1.5M9 8l1.2 1.2M11.5 5.5L13 7" />
    </svg>
  ),
  table: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P} aria-hidden="true">
      <path d="M3 4h14v12H3zM3 8.5h14M8.5 8.5V16" />
    </svg>
  ),
  labels: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M4 5h12M4 10h8M4 15h10" />
    </svg>
  ),
  notes: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M10 17s-5-4.5-5-8.5a5 5 0 0 1 10 0C15 12.5 10 17 10 17z" />
      <circle cx="10" cy="8.5" r="1.6" />
    </svg>
  ),
  quality: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M10 3l2 4.5 4.8.5-3.6 3.2 1 4.8L10 13.6 5.8 16l1-4.8L3.2 8l4.8-.5z" />
    </svg>
  ),
  camera: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M3 7h3l1.5-2h5L14 7h3v9H3z" />
      <circle cx="10" cy="11.5" r="2.8" />
    </svg>
  ),
  lamp: () => (
    <svg viewBox="0 0 20 20" width="18" height="18" {...P}>
      <path d="M10 2v4M6 11a4 4 0 0 1 8 0z" />
      <path d="M8.5 14h3M9 16.5h2" />
    </svg>
  ),
  play: () => (
    <svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor">
      <path d="M6 4l10 6-10 6z" />
    </svg>
  ),
  pause: () => (
    <svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor">
      <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" />
    </svg>
  ),
  chevron: () => (
    <svg viewBox="0 0 20 20" width="12" height="12" {...P}>
      <path d="M6 8l4 4 4-4" />
    </svg>
  ),
  close: () => (
    <svg viewBox="0 0 20 20" width="14" height="14" {...P}>
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  ),
  download: () => (
    <svg viewBox="0 0 20 20" width="15" height="15" {...P} aria-hidden="true">
      <path d="M10 3v9.5m0 0l-3.5-3.5M10 12.5l3.5-3.5M3.5 14v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2" />
    </svg>
  ),
  upload: () => (
    <svg viewBox="0 0 20 20" width="15" height="15" {...P} aria-hidden="true">
      <path d="M10 13V3.5m0 0L6.5 7M10 3.5L13.5 7M3.5 14v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2" />
    </svg>
  ),
};

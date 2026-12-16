const paths = {
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',
  profile: '<circle cx="12" cy="7" r="3"/><path d="M6 21v-3a6 6 0 0 1 12 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 6.5h14M5 17.5h14"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H4zM13 7a3 3 0 0 1 3-3h5v15h-5a4 4 0 0 0-3 2"/>',
  series: '<path d="M4 11V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4M3 11h3v5h12v-5h3v9H3zM5 20v2m14-2v2"/>',
  film: '<path d="M3 9h18v12H3zM3 9l-1-5 18-3 1 5zM7 3l3 4m4-5 3 4M7 14h10"/>',
  memory: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5zM20 2v4m-2-2h4"/>',
  momentum: '<path d="m3 17 6-6 4 4 8-10M15 5h6v6"/>',
  tracker: '<path d="m3 5 2 2 3-3m3 2h10M3 12l2 2 3-3m3 2h10M3 19l2 2 3-3m3 2h10"/>',
  game: '<path d="m3 3 6 2 12 14-2 2L5 9zM21 3l-6 2-4 5m-2 4-6 5 2 2 5-6M3 16l5 5m8-18 5 5"/>',
  plus: '<path d="M12 4v16M4 12h16"/>', search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  back: '<path d="m14 5-7 7 7 7"/>', next: '<path d="m10 5 7 7-7 7"/>',
  edit: '<path d="m15 4 5 5M4 20l1-6L17 2l5 5-12 12z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  filter: '<path d="M3 5h18M6 12h12M10 19h4"/>', grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  chart: '<path d="M4 21V3m0 18h18M9 17v-6m5 6V6m5 11v-8"/>', pin: '<path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13z"/><circle cx="12" cy="9" r="2.5"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2M16 4a3 3 0 0 1 0 6m3 4a6 6 0 0 1 3 5"/>',
  logout: '<path d="M9 3H3v18h6m5-14 5 5-5 5m-7-5h12"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>', close: '<path d="m5 5 14 14M19 5 5 19"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v3a5 5 0 0 0 5 5m9-8h4v3a5 5 0 0 1-5 5M12 14v7m-5 0h10"/>',
  fire: '<path d="M13 2c2 7-3 7-1 12 2-1 3-3 3-5 5 4 6 7 3 11-3 4-11 2-12-3-1-5 3-7 4-12 0 4 3 5 3-3z"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12m6-12v12"/>',
  compare: '<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
  note: '<path d="M4 3h12l4 4v14H4zM8 8h5m-5 5h8m-8 4h8"/>',
  plane: '<path d="m22 2-6 20-4-9L2 9zM12 13 22 2"/>',
  city: '<path d="M3 21V5h8v16m0-12h10v12M6 9h2m-2 4h2m-2 4h2m7-4h3m-3 4h3M1 21h22"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 15v3"/>'
};

export function icon(name, className = '') {
  return `<svg class="icon ${className}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.memory}</svg>`;
}

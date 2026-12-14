/**
 * The icon set.
 *
 * Hand-rolled rather than a dependency: the app needs about twenty glyphs,
 * and a library would ship hundreds plus its own sizing and stroke
 * conventions. One file means one grid (24), one stroke (1.6), one join
 * (round) — which is what makes a set look like a set.
 *
 * An icon is decoration unless it is the only content. `aria-hidden` is the
 * default; pass a `title` only when the icon carries meaning that no nearby
 * text already carries.
 */

const PATHS = {
  // the brand mark: a pointy-top regular hexagon, drawn on the same 24 grid
  // and the same stroke as everything else, so the logo belongs to the set
  // instead of sitting beside it. It carries no wordmark: `.brand-name`
  // already renders AREA next to it, and a 24px mark cannot hold both.
  hexagon: 'M12 2.6 20.1 7.3v9.4L12 21.4 3.9 16.7V7.3L12 2.6Z',

  // navigation
  overview: 'M4 13h7V4H4v9Zm0 7h7v-5H4v5Zm9 0h7v-9h-7v9Zm0-16v5h7V4h-7Z',
  workflows: 'M6 4v5m0 0a3 3 0 1 0 0 6m0-6h7a3 3 0 0 1 3 3v4m-10-1v5m10-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  services: 'M12 3 4 7v6c0 4.5 3.4 7.6 8 8.5 4.6-.9 8-4 8-8.5V7l-8-4Z',
  runs: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1h-.2a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5v-.2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z',

  // node kinds
  trigger: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  action: 'M5 12h14m0 0-5-5m5 5-5 5',
  condition: 'M12 3 21 12l-9 9-9-9 9-9Z',

  // actions
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12.5 9 17.5 20 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M10 11v6m4-6v6M5 7l1 13h12l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9a2.1 2.1 0 1 0-3-3L5 17v3Z',
  more: 'M12 6.5h.01M12 12h.01M12 17.5h.01',
  chevronRight: 'm9 5 7 7-7 7',
  chevronDown: 'm5 9 7 7 7-7',
  chevronLeft: 'm15 5-7 7 7 7',
  menu: 'M4 7h16M4 12h16M4 17h16',
  external: 'M14 4h6v6M20 4 10 14M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
  search: 'M20 20l-3.5-3.5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  link: 'M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1m-1 8a5 5 0 0 1-7 0 5 5 0 0 1 0-7l2-2a5 5 0 0 1 7 0',

  // state
  ok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3.5-9.2 2.4 2.4 4.6-4.8',
  alert: 'M12 8v5m0 3h.01M10.3 3.9 2.4 17.1A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5v-5m0-3h.01',
  skip: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 12h7',
  running: 'M12 3a9 9 0 1 0 9 9',
  empty: 'M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Zm0 0 8 4.5m0 0 8-4.5m-8 4.5V21',

  // theme
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  signOut: 'M15 17l5-5-5-5m5 5H9M12 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h6',
  collapse: 'M9 4v16M4 4h16v16H4V4Z',
}

export default function Icon({ name, size = 18, title, className = '', strokeWidth = 1.6, ...rest }) {
  const d = PATHS[name]
  if (!d) return null
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} className={className}
      /* Names the glyph for CSS: the spinning icon of a run still in
         progress is selected on this, not on a class a caller must pass. */
      data-icon={name}
      fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'}
      aria-label={title}
      focusable="false"
      {...rest}
    >
      {d.split(' M').map((seg, i) => <path key={i} d={i === 0 ? seg : `M${seg}`} />)}
    </svg>
  )
}

export const ICON_NAMES = Object.keys(PATHS)

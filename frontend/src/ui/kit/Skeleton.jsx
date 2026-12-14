/**
 * Reserves the real height of what is loading, so the page does not jump
 * when the answer arrives. The container carries aria-busy; the bars
 * themselves say nothing.
 */
export default function Skeleton({ rows = 3, height = 44, gap = 8, label }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite"
         style={{ display: 'flex', flexDirection: 'column', gap }}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" aria-hidden="true"
             style={{ height, opacity: 1 - i * (0.5 / Math.max(rows, 1)) }} />
      ))}
    </div>
  )
}

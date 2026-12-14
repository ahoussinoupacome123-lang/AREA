import { useEffect } from 'react'

/**
 * Reveals sections as they come into view, once each.
 *
 * It sets data-shown on anything marked data-reveal. The CSS does the rest,
 * and the CSS is also what makes the content visible in the first place —
 * the element is NOT hidden by default in the markup, so if this hook never
 * runs (JavaScript error, observer unsupported) the page still reads.
 *
 * Under prefers-reduced-motion nothing is observed and everything is marked
 * shown immediately: a reveal that never fires is content nobody can read.
 */
export default function useReveal(deps = []) {
  useEffect(() => {
    const nodes = document.querySelectorAll('[data-reveal]')
    if (!nodes.length) return undefined

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') return undefined

    // The CSS hides a section only while this flag is on the document, and
    // the flag is set here — so if this hook never runs, or the browser has
    // no observer, nothing is hidden and the page simply reads. Content that
    // depends on script to become visible is one bug away from a blank page.
    const root = document.documentElement
    root.dataset.revealReady = 'true'

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.dataset.shown = 'true'
        io.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 })

    // Anything already revealed stays revealed; only new nodes are observed.
    // This matters because sections built from the server's answer appear
    // after this hook first runs, and an element that is never observed is
    // never shown — live data rendered permanently invisible.
    nodes.forEach((n) => { if (!n.dataset.shown) io.observe(n) })
    return () => { io.disconnect(); delete root.dataset.revealReady }
  }, deps)
}

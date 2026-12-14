import { useEffect, useState } from 'react'

/**
 * Seconds left until `deadline` (epoch ms), ticking once a second, stopping
 * at zero. A falsy deadline means nothing is running and gives 0.
 *
 * Every tick is computed from the clock rather than by subtracting one from
 * the last value. Browsers throttle timers in a background tab — a decrementing
 * counter would come back from two minutes in another tab still claiming most
 * of its time was left, which here would unlock a button early or late.
 */
export default function useCountdown(deadline) {
  const [left, setLeft] = useState(() => remaining(deadline))

  useEffect(() => {
    setLeft(remaining(deadline))
    if (!deadline) return undefined
    const id = setInterval(() => {
      const next = remaining(deadline)
      setLeft(next)
      if (next === 0) clearInterval(id)
    }, 1000)
    return () => clearInterval(id)
  }, [deadline])

  return left
}

const remaining = (deadline) => (
  deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0
)

/** 185 -> "3:05". Minutes and seconds, because people read a wait that way. */
export const mmss = (seconds) => (
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
)

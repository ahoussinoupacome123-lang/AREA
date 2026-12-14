import { useCallback, useEffect, useState } from 'react'

/**
 * The browser's own install flow, or an honest explanation of why it is not
 * offered.
 *
 * There is no way to install a web app from script: the browser decides
 * whether the app qualifies and fires beforeinstallprompt, and only then can
 * a click show the prompt. So this hook reports one of three states and the
 * button follows it, rather than a button that looks the same and silently
 * does nothing.
 *
 *   'installed'   already running as an installed app
 *   'ready'       the browser offered a prompt, and install() will show it
 *   'unavailable' this browser will not prompt (Safari, Firefox, or the
 *                 criteria are not met) — say so and explain the manual route
 */
export default function usePwaInstall() {
  const [prompt, setPrompt] = useState(null)
  const [installed, setInstalled] = useState(
    () => typeof window !== 'undefined'
      && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true),
  )

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e) }
    const onInstalled = () => { setInstalled(true); setPrompt(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = useCallback(async () => {
    if (!prompt) return 'unavailable'
    prompt.prompt()
    const { outcome } = await prompt.userChoice
    // The event is single-use: once shown it cannot be shown again.
    setPrompt(null)
    return outcome
  }, [prompt])

  const state = installed ? 'installed' : prompt ? 'ready' : 'unavailable'
  return { state, install }
}

"use client"

import * as React from "react"
import { useGlobalAppearance } from "@/components/theme-provider"
import {
  getGlobalAppearanceAction,
  updateAppearanceAction,
} from "../server/system-actions"

const APPEARANCE_POLL_INTERVAL_MS = 15_000

/**
 * Connects ThemeProvider to backend Server Actions for cross-browser synchronization.
 * Mount once inside RootLayout so all pages (including /login, /register, /dashboard, /account)
 * automatically stay in sync when an admin updates the global theme.
 */
export function GlobalAppearanceSync() {
  const {
    applyRemoteAppearance,
    registerPersistHandler,
    hasPendingPersist,
  } = useGlobalAppearance()

  React.useEffect(() => {
    registerPersistHandler(async (patch) => {
      const res = await updateAppearanceAction(patch)
      if (res.success && res.data) {
        return res.data
      }
      return null
    })
    return () => {
      registerPersistHandler(null)
    }
  }, [registerPersistHandler])

  React.useEffect(() => {
    let active = true
    let inFlight = false

    const syncFromServer = async () => {
      if (!active || inFlight || hasPendingPersist()) return
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return
      }
      inFlight = true
      try {
        const remote = await getGlobalAppearanceAction()
        if (active && remote && !hasPendingPersist()) {
          applyRemoteAppearance(remote)
        }
      } catch {
        // Ignore transient network errors during background sync
      } finally {
        inFlight = false
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void syncFromServer()
      }
    }

    const onFocus = () => {
      void syncFromServer()
    }

    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onVisibilityChange)
    const timer = window.setInterval(() => {
      void syncFromServer()
    }, APPEARANCE_POLL_INTERVAL_MS)

    return () => {
      active = false
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.clearInterval(timer)
    }
  }, [applyRemoteAppearance, hasPendingPersist])

  return null
}

/**
 * Enables global backend persistence for theme/font/color-mode changes while mounted
 * for authenticated Platform Admins (SUPER_ADMIN / ADMIN).
 */
export function GlobalAppearanceAdminFlag({ enabled }: { enabled: boolean }) {
  const { setCanPersistGlobal } = useGlobalAppearance()

  React.useEffect(() => {
    if (!enabled) return
    setCanPersistGlobal(true)
    return () => {
      setCanPersistGlobal(false)
    }
  }, [enabled, setCanPersistGlobal])

  return null
}

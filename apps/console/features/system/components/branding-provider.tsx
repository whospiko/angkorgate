"use client"

import * as React from "react"
import { DEFAULT_COLOR_MODE, DEFAULT_UI_THEME } from "@/lib/ui-themes"
import { DEFAULT_UI_FONT, DEFAULT_UI_MONO_FONT } from "@/lib/ui-fonts"
import type { BrandingConfig } from "../types/branding.types"

interface BrandingContextValue {
  branding: BrandingConfig
  updateBranding: (newBranding: Partial<BrandingConfig>) => void
}

const defaultBranding: BrandingConfig = {
  appName: "AngkorGate",
  appDescription: "Open-source Identity & Access Management (IAM)",
  logoUrl: null,
  logoSize: null,
  sidebarLogoSize: null,
  faviconUrl: null,
  organizationName: "AngkorGate Team",
  supportEmail: null,
  footerText: "© 2026 AngkorGate Open Source",
  loginTemplate: "minimal",
  loginCustomization: null,
  uiTheme: DEFAULT_UI_THEME,
  uiFont: DEFAULT_UI_FONT,
  uiMonoFont: DEFAULT_UI_MONO_FONT,
  colorMode: DEFAULT_COLOR_MODE,
}

const BrandingContext = React.createContext<BrandingContextValue>({
  branding: defaultBranding,
  updateBranding: () => {},
})

export interface BrandingProviderProps {
  initialBranding?: BrandingConfig
  children: React.ReactNode
}

export function BrandingProvider({
  initialBranding,
  children,
}: BrandingProviderProps) {
  const [branding, setBranding] = React.useState<BrandingConfig>(
    initialBranding || defaultBranding
  )

  const updateBranding = React.useCallback(
    (newBranding: Partial<BrandingConfig>) => {
      setBranding((prev) => ({ ...prev, ...newBranding }))
    },
    []
  )

  React.useEffect(() => {
    const customFavicon = branding.faviconUrl?.trim()
    const existing = document.querySelector<HTMLLinkElement>('link[data-angkorgate-favicon="true"]')
    if (!customFavicon) {
      existing?.remove()
      return
    }

    const link = existing ?? document.createElement("link")
    link.rel = "icon"
    link.setAttribute("data-angkorgate-favicon", "true")
    link.href = customFavicon
    if (!existing) {
      document.head.appendChild(link)
    }
  }, [branding.faviconUrl])

  return (
    <BrandingContext.Provider value={{ branding, updateBranding }}>
      {children}
    </BrandingContext.Provider>
  )
}

export function useBranding() {
  const context = React.useContext(BrandingContext)
  if (!context) {
    throw new Error("useBranding must be used within a BrandingProvider")
  }
  return context
}

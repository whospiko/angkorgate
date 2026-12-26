import type { Metadata } from "next"
import {
  Fira_Code,
  Geist,
  Geist_Mono,
  Google_Sans,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  JetBrains_Mono,
  Kantumruy_Pro,
  Plus_Jakarta_Sans,
} from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getBranding, GlobalAppearanceSync } from "@/features/system"
import {
  getUiFontPreloadScript,
  resolveUiFontId,
  resolveUiMonoFontId,
} from "@/lib/ui-fonts"
import {
  getColorModePreloadScript,
  getUiThemePreloadScript,
  resolveColorModeId,
  resolveUiThemeId,
} from "@/lib/ui-themes"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: {
    default: "AngkorGate",
    template: "%s",
  },
  description: "Open-source Identity & Access Management (IAM) gateway.",
}

const googleSans = Google_Sans({
  subsets: ["latin", "khmer"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-google-sans",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
})

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-inter",
  display: "swap",
  preload: false,
})

const geist = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-geist",
  display: "swap",
  preload: false,
})

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-plus-jakarta",
  display: "swap",
  preload: false,
})

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-ibm-plex",
  display: "swap",
  preload: false,
})

const kantumruyPro = Kantumruy_Pro({
  subsets: ["latin", "khmer"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-kantumruy-pro",
  display: "swap",
  preload: false,
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-face-jetbrains-mono",
  display: "swap",
  preload: true,
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-face-geist-mono",
  display: "swap",
  preload: false,
})

const firaCode = Fira_Code({
  subsets: ["latin"],
  variable: "--font-face-fira-code",
  display: "swap",
  preload: false,
})

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-face-ibm-plex-mono",
  display: "swap",
  preload: false,
})

const fontVariables = [
  googleSans.variable,
  inter.variable,
  geist.variable,
  plusJakartaSans.variable,
  ibmPlexSans.variable,
  kantumruyPro.variable,
  jetbrainsMono.variable,
  geistMono.variable,
  firaCode.variable,
  ibmPlexMono.variable,
]

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const branding = await getBranding()
  const initialUiTheme = resolveUiThemeId(branding.uiTheme)
  const initialUiFont = resolveUiFontId(branding.uiFont)
  const initialUiMonoFont = resolveUiMonoFontId(branding.uiMonoFont)
  const initialColorMode = resolveColorModeId(branding.colorMode)
  const initialHtmlColorClass =
    initialColorMode === "light" ? "light" : "dark"

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-ui-theme={initialUiTheme}
      data-ui-font={initialUiFont}
      data-ui-mono-font={initialUiMonoFont}
      className={cn(initialHtmlColorClass, "antialiased", fontVariables)}
    >
      <body className="font-sans" suppressHydrationWarning>
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `${getColorModePreloadScript(initialColorMode)}${getUiThemePreloadScript(initialUiTheme)}${getUiFontPreloadScript(initialUiFont, initialUiMonoFont)}`,
          }}
        />
        <ThemeProvider
          initialAppearance={{
            uiTheme: initialUiTheme,
            uiFont: initialUiFont,
            uiMonoFont: initialUiMonoFont,
            colorMode: initialColorMode,
          }}
        >
          <GlobalAppearanceSync />
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

import type { Metadata } from "next"
import { Google_Sans, JetBrains_Mono } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getUiThemePreloadScript } from "@/lib/ui-themes"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  title: {
    default: "AngkorGate",
    template: "%s",
  },
  description: "Open-source Identity & Access Management (IAM) gateway.",
}

const googleSans = Google_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: true,
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-ui-theme="entra-slate"
      className={cn("dark antialiased", googleSans.variable, jetbrainsMono.variable)}
    >
      <body className="font-sans" suppressHydrationWarning>
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: getUiThemePreloadScript() }}
        />
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

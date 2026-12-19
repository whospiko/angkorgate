"use client"

import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { RiCheckLine, RiFileCopyLine } from "@remixicon/react"

type SdkSnippetTarget = "nextjs" | "react" | "nestjs" | "curl"

interface SdkQuickstartPanelProps {
  appCode: string
  isPublicClient: boolean
  redirectUris: string[]
  postLogoutUris: string[]
  revealedSnippetSecret: string | null
}

export function SdkQuickstartPanel({
  appCode,
  isPublicClient,
  redirectUris,
  postLogoutUris,
  revealedSnippetSecret,
}: SdkQuickstartPanelProps) {
  const [sdkType, setSdkType] = React.useState<SdkSnippetTarget>("nextjs")
  const [snippetCopied, setSnippetCopied] = React.useState(false)

  const coreBase =
    process.env.NEXT_PUBLIC_CORE_API_URL?.replace(/\/+$/, "") ||
    "http://localhost:8080"
  const consoleBase =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:4000"
  const secretStr = revealedSnippetSecret || "YOUR_CLIENT_SECRET"
  const firstRedirect = redirectUris[0] || "http://localhost:3000/callback"
  const firstLogout = postLogoutUris[0] || "http://localhost:3000"

  const snippet = React.useMemo(() => {
    switch (sdkType) {
      case "nextjs":
        return `// 1. .env.local
NEXT_PUBLIC_ANGKORGATE_URL=${coreBase}
NEXT_PUBLIC_ANGKORGATE_CONSOLE_URL=${consoleBase}
NEXT_PUBLIC_ANGKORGATE_CLIENT_ID=${appCode}${isPublicClient ? "" : `\nANGKORGATE_CLIENT_SECRET=${secretStr}`}

// 2. middleware.ts (App Router route guard)
import { angkorgateMiddleware } from "@angkorgate/nextjs/server";

export default angkorgateMiddleware({
  protectedRoutes: ["/dashboard/*"],
  publicRoutes: ["/", "/login", "/callback"],
  loginPath: "/login",
  callbackPath: "/callback",
});`
      case "react":
        return `// npm install @angkorgate/react
import { AngkorGateProvider, OidcCallback, SignInButton, SignedIn, SignedOut } from "@angkorgate/react";

export function App() {
  return (
    <AngkorGateProvider
      clientId="${appCode}"
      baseUrl="${coreBase}"
      consoleUrl="${consoleBase}"
      redirectUri="${firstRedirect}"
      postLogoutRedirectUri="${firstLogout}"
    >
      {window.location.pathname === "/callback" && <OidcCallback />}
      <SignedOut><SignInButton /></SignedOut>
      <SignedIn><YourDashboard /></SignedIn>
    </AngkorGateProvider>
  );
}`
      case "nestjs":
        return `// npm install @angkorgate/nestjs @angkorgate/sdk
import { Module } from "@nestjs/common";
import { AngkorGateModule } from "@angkorgate/nestjs";

@Module({
  imports: [
    AngkorGateModule.forRoot({
      isGlobal: true,
      baseUrl: "${coreBase}",
      clientId: "${appCode}",
      ${isPublicClient ? "// Public client: tokens verified via /oidc/jwks" : `clientSecret: "${secretStr}",`}
      useJwks: true,
    }),
  ],
})
export class AppModule {}`
      case "curl":
        return isPublicClient
          ? `# Self-registration into ${appCode}
curl -X POST "${coreBase}/auth/register" \\
  -H "Content-Type: application/json" \\
  -d '{
    "email": "user@example.com",
    "password": "Password123!",
    "fullName": "New User",
    "appCode": "${appCode}"
  }'`
          : `# M2M Service Token Exchange (client_credentials)
curl -X POST "${coreBase}/oidc/token" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -u "${appCode}:${secretStr}" \\
  -d "grant_type=client_credentials&scope=openid roles"`
    }
  }, [sdkType, coreBase, consoleBase, appCode, isPublicClient, secretStr, firstRedirect, firstLogout])

  return (
    <Card className="rounded-none border-border/60 bg-card shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="font-heading text-base font-semibold">
            SDK Quickstart Snippets
          </CardTitle>
          <CardDescription className="font-sans text-xs">
            Pre-filled configuration for <code className="font-mono">{appCode}</code> using official <code className="font-mono">@angkorgate/*</code> packages.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 font-mono text-xs"
          onClick={() => {
            navigator.clipboard.writeText(snippet)
            setSnippetCopied(true)
            setTimeout(() => setSnippetCopied(false), 2000)
          }}
        >
          {snippetCopied ? (
            <RiCheckLine className="size-3.5 text-emerald-500" />
          ) : (
            <RiFileCopyLine className="size-3.5" />
          )}
          {snippetCopied ? "Copied" : "Copy Code"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="inline-flex flex-wrap gap-1 rounded-none border border-border/60 bg-muted/40 p-1 font-mono text-xs">
          {(
            [
              { id: "nextjs", label: "Next.js (@angkorgate/nextjs)" },
              { id: "react", label: "React SPA (@angkorgate/react)" },
              { id: "nestjs", label: "NestJS (@angkorgate/nestjs)" },
              { id: "curl", label: "cURL" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSdkType(item.id)}
              className={`rounded-none border px-3 py-1 transition-colors cursor-pointer ${
                sdkType === item.id
                  ? "border-border/80 bg-card font-semibold text-primary shadow-none"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-none border border-border/50 bg-zinc-950 p-4 text-zinc-100">
          <pre className="font-mono text-xs leading-relaxed">{snippet}</pre>
        </div>
      </CardContent>
    </Card>
  )
}

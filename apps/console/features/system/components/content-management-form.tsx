"use client"

import * as React from "react"
import { useActionState } from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiCodeSSlashLine,
  RiFontFamily,
  RiImageLine,
  RiLayoutLine,
  RiLoader4Line,
  RiPaletteLine,
  RiRestartLine,
  RiSaveLine,
  RiShieldUserLine,
  RiUpload2Line,
  RiUserAddLine,
} from "@remixicon/react"
import type { Role } from "@/features/rbac/types/rbac.types"
import {
  DEFAULT_SIDEBAR_GROUP_ROLES,
  SIDEBAR_SECTIONS,
} from "@/lib/sidebar-visibility"
import { updateBrandingAction } from "../server/system-actions"
import {
  DEFAULT_LOGO_SIZE,
  DEFAULT_SIDEBAR_LOGO_SIZE,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  LOGO_SIZE_PRESETS,
  SIDEBAR_LOGO_SIZE_MAX,
  SIDEBAR_LOGO_SIZE_MIN,
  SIDEBAR_LOGO_SIZE_PRESETS,
  type BrandingActionResult,
  type BrandingConfig,
  type LoginTemplateId,
} from "../types/branding.types"
import { useBranding } from "./branding-provider"
import { useGlobalAppearance } from "@/components/theme-provider"
import { InterfaceFontGallery } from "@/components/interface-font-switcher"
import { InterfaceThemeGallery } from "@/components/interface-theme-switcher"
import { LoginTemplatePicker } from "./login-template-picker"
import { ContentLivePreview } from "./content-management/content-live-preview"
import { LogoSizeControl } from "./content-management/logo-size-control"
import {
  CONTENT_SECTION_ITEMS,
  extractContentSnapshot,
  getContentSectionBadge,
  hasContentUnsavedChanges,
  type ContentFormSnapshot,
  type ContentSettingsSection,
} from "./content-management/content-management.helpers"

export interface ContentManagementFormProps {
  initialBranding: BrandingConfig
  allRoles?: Role[]
  defaultSection?: ContentSettingsSection
}

function SectionIcon({
  section,
  active,
}: {
  section: ContentSettingsSection
  active?: boolean
}) {
  const cls = cn(
    "size-4 shrink-0",
    active ? "text-primary" : "text-muted-foreground"
  )
  switch (section) {
    case "identity":
      return <RiPaletteLine className={cls} />
    case "appearance":
      return <RiImageLine className={cls} />
    case "login":
      return <RiLayoutLine className={cls} />
    case "access":
      return <RiShieldUserLine className={cls} />
    case "modules":
      return <RiUserAddLine className={cls} />
  }
}

export function ContentManagementForm({
  initialBranding,
  allRoles,
  defaultSection = "identity",
}: ContentManagementFormProps) {
  const { branding, updateBranding } = useBranding()
  const { appearance, isSavingAppearance } = useGlobalAppearance()

  const initialSource = React.useMemo<BrandingConfig>(
    () => ({
      ...initialBranding,
      ...(branding.appName ? branding : {}),
    }),
    [branding, initialBranding]
  )

  const [savedSnapshot, setSavedSnapshot] = React.useState<ContentFormSnapshot>(
    () =>
      extractContentSnapshot(
        initialSource,
        process.env.NEXT_PUBLIC_LOGIN_TEMPLATE
      )
  )

  const [activeSection, setActiveSection] =
    React.useState<ContentSettingsSection>(defaultSection)
  const [appName, setAppName] = React.useState(savedSnapshot.appName)
  const [appDescription, setAppDescription] = React.useState(
    savedSnapshot.appDescription
  )
  const [logoUrl, setLogoUrl] = React.useState(savedSnapshot.logoUrl)
  const [logoSize, setLogoSize] = React.useState<number | null>(
    savedSnapshot.logoSize
  )
  const [logoSizeInput, setLogoSizeInput] = React.useState<string>(
    savedSnapshot.logoSize !== null ? String(savedSnapshot.logoSize) : ""
  )
  const [sidebarLogoSize, setSidebarLogoSize] = React.useState<number | null>(
    savedSnapshot.sidebarLogoSize
  )
  const [sidebarLogoSizeInput, setSidebarLogoSizeInput] = React.useState<string>(
    savedSnapshot.sidebarLogoSize !== null
      ? String(savedSnapshot.sidebarLogoSize)
      : ""
  )
  const [faviconUrl, setFaviconUrl] = React.useState(savedSnapshot.faviconUrl)
  const [organizationName, setOrganizationName] = React.useState(
    savedSnapshot.organizationName
  )
  const [supportEmail, setSupportEmail] = React.useState(
    savedSnapshot.supportEmail
  )
  const [footerText, setFooterText] = React.useState(savedSnapshot.footerText)
  const [loginTemplate, setLoginTemplate] = React.useState<LoginTemplateId>(
    savedSnapshot.loginTemplate
  )
  const [selectedDashboardRoles, setSelectedDashboardRoles] = React.useState<
    string[]
  >(savedSnapshot.allowedDashboardRoles)
  const [allowSelfRegistration, setAllowSelfRegistration] =
    React.useState<boolean>(savedSnapshot.allowSelfRegistration)
  const [
    requireEmailVerificationOnRegister,
    setRequireEmailVerificationOnRegister,
  ] = React.useState<boolean>(savedSnapshot.requireEmailVerificationOnRegister)
  const [selectedRegisterRoles, setSelectedRegisterRoles] = React.useState<
    string[]
  >(savedSnapshot.defaultRegisterRoles)
  const [enableErpHrModules, setEnableErpHrModules] = React.useState<boolean>(
    savedSnapshot.enableErpHrModules
  )
  const [sidebarGroupRoles, setSidebarGroupRoles] = React.useState<
    Record<string, string[]>
  >(savedSnapshot.sidebarGroupRoles)

  const [inlineNotice, setInlineNotice] = React.useState<{
    type: "error" | "info"
    message: string
  } | null>(null)
  const [showSavedBadge, setShowSavedBadge] = React.useState(false)

  const currentSnapshot: ContentFormSnapshot = {
    appName,
    appDescription,
    logoUrl,
    logoSize,
    sidebarLogoSize,
    faviconUrl,
    organizationName,
    supportEmail,
    footerText,
    loginTemplate,
    allowedDashboardRoles: selectedDashboardRoles,
    allowSelfRegistration,
    requireEmailVerificationOnRegister,
    defaultRegisterRoles: selectedRegisterRoles,
    enableErpHrModules,
    sidebarGroupRoles,
  }

  const isDirty = hasContentUnsavedChanges(currentSnapshot, savedSnapshot)

  const availableRoles: Array<{
    code: string
    name: string
    description?: string | null
  }> = React.useMemo(() => {
    if (allRoles && allRoles.length > 0) {
      const hasAdmin = allRoles.some((r) => r.code === "ADMIN")
      const list = allRoles.map((r) => ({
        code: r.code,
        name: r.name,
        description: r.description,
      }))
      if (!hasAdmin) {
        list.unshift({
          code: "ADMIN",
          name: "Administrator",
          description: "Full system administration & developer config",
        })
      }
      return list
    }
    return [
      {
        code: "ADMIN",
        name: "Administrator",
        description: "Full system administration & developer config",
      },
      {
        code: "MANAGER",
        name: "Operations Manager",
        description: "Operations and management oversight",
      },
      {
        code: "AUDITOR",
        name: "Security Auditor",
        description: "Audit trails and compliance reviewer",
      },
      {
        code: "GUEST",
        name: "Guest",
        description: "Self-service account portal access only",
      },
    ]
  }, [allRoles])

  const applySnapshot = (snap: ContentFormSnapshot) => {
    setAppName(snap.appName)
    setAppDescription(snap.appDescription)
    setLogoUrl(snap.logoUrl)
    setLogoSize(snap.logoSize)
    setLogoSizeInput(snap.logoSize !== null ? String(snap.logoSize) : "")
    setSidebarLogoSize(snap.sidebarLogoSize)
    setSidebarLogoSizeInput(
      snap.sidebarLogoSize !== null ? String(snap.sidebarLogoSize) : ""
    )
    setFaviconUrl(snap.faviconUrl)
    setOrganizationName(snap.organizationName)
    setSupportEmail(snap.supportEmail)
    setFooterText(snap.footerText)
    setLoginTemplate(snap.loginTemplate)
    setSelectedDashboardRoles(snap.allowedDashboardRoles)
    setAllowSelfRegistration(snap.allowSelfRegistration)
    setRequireEmailVerificationOnRegister(
      snap.requireEmailVerificationOnRegister
    )
    setSelectedRegisterRoles(snap.defaultRegisterRoles)
    setEnableErpHrModules(snap.enableErpHrModules)
    setSidebarGroupRoles(snap.sidebarGroupRoles)
    setInlineNotice(null)
  }

  const handleSectionChange = (nextSection: ContentSettingsSection) => {
    setActiveSection(nextSection)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (nextSection === "identity") {
        url.searchParams.delete("section")
      } else {
        url.searchParams.set("section", nextSection)
      }
      window.history.replaceState(null, "", url.toString())
    }
  }

  const handleToggleRole = (roleCode: string) => {
    setInlineNotice(null)
    setSelectedDashboardRoles((prev) => {
      if (prev.includes(roleCode)) {
        if (prev.length <= 1) {
          setInlineNotice({
            type: "error",
            message:
              "At least one role must remain authorized to access the dashboard.",
          })
          return prev
        }
        return prev.filter((r) => r !== roleCode)
      }
      return [...prev, roleCode]
    })
  }

  const handleToggleRegisterRole = (roleCode: string) => {
    setInlineNotice(null)
    setSelectedRegisterRoles((prev) => {
      if (prev.includes(roleCode)) {
        if (prev.length <= 1) {
          setInlineNotice({
            type: "error",
            message:
              "At least one global default registration role must remain selected.",
          })
          return prev
        }
        return prev.filter((r) => r !== roleCode)
      }
      return [...prev, roleCode]
    })
  }

  const handleToggleSectionRole = (sectionKey: string, roleCode: string) => {
    setSidebarGroupRoles((prev) => {
      const current = prev[sectionKey] || []
      const nextRoles = current.includes(roleCode)
        ? current.filter((r) => r !== roleCode)
        : [...current, roleCode]

      const next = { ...prev }
      if (nextRoles.length === 0) {
        delete next[sectionKey]
      } else {
        next[sectionKey] = nextRoles
      }
      return next
    })
  }

  const [state, formAction, isPending] = useActionState(
    async (prev: BrandingActionResult | null, formData: FormData) => {
      setInlineNotice(null)
      const res = await updateBrandingAction(prev, formData)
      if (res.success && res.data) {
        updateBranding(res.data)
        const nextSnapshot = extractContentSnapshot(
          res.data,
          process.env.NEXT_PUBLIC_LOGIN_TEMPLATE
        )
        setSavedSnapshot(nextSnapshot)
        applySnapshot(nextSnapshot)
        setShowSavedBadge(true)
        setTimeout(() => setShowSavedBadge(false), 3000)
      } else if (!res.success && res.errors) {
        if (
          res.errors.appName ||
          res.errors.logoSize ||
          res.errors.sidebarLogoSize ||
          res.errors.logoUrl
        ) {
          handleSectionChange("identity")
        } else if (res.errors.loginTemplate) {
          handleSectionChange("login")
        }
      }
      return res
    },
    null
  )

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setInlineNotice({
        type: "error",
        message: "Please select a valid image file (PNG, SVG, JPG, WebP).",
      })
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      setInlineNotice({
        type: "error",
        message: "Logo file size must be less than 2MB.",
      })
      return
    }

    setInlineNotice(null)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <form action={formAction} className="space-y-5">
      {/* Authoritative serialized state so saving from ANY section persists ALL fields */}
      <input type="hidden" name="appName" value={appName} />
      <input type="hidden" name="appDescription" value={appDescription} />
      <input type="hidden" name="logoUrl" value={logoUrl} />
      <input
        type="hidden"
        name="logoSize"
        value={logoSize !== null ? String(logoSize) : ""}
      />
      <input
        type="hidden"
        name="sidebarLogoSize"
        value={sidebarLogoSize !== null ? String(sidebarLogoSize) : ""}
      />
      <input type="hidden" name="faviconUrl" value={faviconUrl} />
      <input type="hidden" name="organizationName" value={organizationName} />
      <input type="hidden" name="supportEmail" value={supportEmail} />
      <input type="hidden" name="footerText" value={footerText} />
      <input type="hidden" name="loginTemplate" value={loginTemplate} />
      <input type="hidden" name="uiTheme" value={appearance.uiTheme} />
      <input type="hidden" name="uiFont" value={appearance.uiFont} />
      <input type="hidden" name="uiMonoFont" value={appearance.uiMonoFont} />
      <input type="hidden" name="colorMode" value={appearance.colorMode} />
      {selectedDashboardRoles.map((roleCode) => (
        <input
          key={`dash-${roleCode}`}
          type="hidden"
          name="allowedDashboardRoles"
          value={roleCode}
        />
      ))}
      <input
        type="hidden"
        name="allowSelfRegistration"
        value={String(allowSelfRegistration)}
      />
      <input
        type="hidden"
        name="requireEmailVerificationOnRegister"
        value={String(requireEmailVerificationOnRegister)}
      />
      {selectedRegisterRoles.map((roleCode) => (
        <input
          key={`reg-${roleCode}`}
          type="hidden"
          name="defaultRegisterRoles"
          value={roleCode}
        />
      ))}
      <input
        type="hidden"
        name="enableErpHrModules"
        value={String(enableErpHrModules)}
      />
      <input
        type="hidden"
        name="sidebarGroupRoles"
        value={JSON.stringify(sidebarGroupRoles)}
      />

      {/* Persistent Top Save & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border/70 bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {showSavedBadge && state?.success ? (
            <Badge
              variant="outline"
              className="gap-1.5 rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
            >
              <RiCheckLine className="size-3.5" />
              Saved
            </Badge>
          ) : isDirty ? (
            <Badge
              variant="outline"
              className="rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-[11px] text-amber-700 dark:text-amber-300"
            >
              Unsaved changes
            </Badge>
          ) : (
            <Badge
              variant="secondary"
              className="rounded-none font-mono text-[11px]"
            >
              Synced
            </Badge>
          )}
          <span className="truncate font-sans text-xs text-muted-foreground">
            {showSavedBadge && state?.success
              ? "Branding & access configuration applied live across the console."
              : isDirty
                ? "Pending changes across sections. Save when ready."
                : "Choose a category on the left to configure branding, login, or access."}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => applySnapshot(savedSnapshot)}
              disabled={isPending}
              className="h-9 rounded-none font-mono text-xs text-muted-foreground"
            >
              <RiRestartLine className="mr-1 size-3.5" />
              Discard
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={isPending}
            className="h-9 gap-1.5 rounded-none font-mono text-xs"
          >
            {isPending ? (
              <RiLoader4Line className="size-3.5 animate-spin" />
            ) : (
              <RiSaveLine className="size-3.5" />
            )}
            {isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {(inlineNotice || (state && (!state.success || showSavedBadge))) && (
        <div
          role={
            inlineNotice?.type === "error" || (state && !state.success)
              ? "alert"
              : "status"
          }
          className={cn(
            "flex items-center justify-between gap-2 rounded-none border px-4 py-2.5 font-mono text-xs",
            inlineNotice?.type === "error" || (state && !state.success)
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          )}
        >
          <span className="flex items-center gap-2">
            {inlineNotice?.type === "error" || (state && !state.success) ? (
              <RiAlertLine className="size-4 shrink-0" />
            ) : (
              <RiCheckLine className="size-4 shrink-0" />
            )}
            <span>{inlineNotice?.message || state?.message}</span>
          </span>
          {inlineNotice && (
            <button
              type="button"
              onClick={() => setInlineNotice(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer opacity-75 hover:opacity-100"
            >
              <RiCloseLine className="size-4" />
            </button>
          )}
        </div>
      )}

      {/* Mobile / Tablet Section Pills (<lg) */}
      <div
        role="tablist"
        aria-label="Branding and content sections"
        className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
      >
        {CONTENT_SECTION_ITEMS.map((item) => {
          const active = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSectionChange(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                active
                  ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <SectionIcon section={item.id} active={active} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* Split Entra Settings Blade */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Desktop Vertical Category Rail */}
        <nav
          aria-label="Branding and content sections"
          className="hidden w-64 shrink-0 flex-col gap-1 lg:flex"
        >
          {CONTENT_SECTION_ITEMS.map((item) => {
            const active = activeSection === item.id
            const badgeText = getContentSectionBadge(item.id, currentSnapshot)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSectionChange(item.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-none border px-3 py-2.5 text-left transition-all cursor-pointer",
                  active
                    ? "border-primary/40 bg-primary/10 text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                )}
              >
                <span className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5">
                    <SectionIcon section={item.id} active={active} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-xs font-medium">
                      {item.label}
                    </span>
                    <span className="block truncate font-sans text-[10px] text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                </span>
                <Badge
                  variant={active ? "outline" : "secondary"}
                  className="h-4 shrink-0 px-1.5 py-0 font-mono text-[9px]"
                >
                  {badgeText}
                </Badge>
              </button>
            )
          })}
        </nav>

        {/* Active Settings Content Pane */}
        <div className="min-w-0 flex-1 space-y-5">
          {activeSection === "identity" && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="space-y-5 xl:col-span-7">
                <Card className="rounded-none border border-border/80 shadow-none">
                  <CardHeader>
                    <CardTitle className="font-heading text-base font-semibold">
                      Application Identity
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      Core product name, subtitle, organization, and support contact shown across headers and auth screens.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="appName" className="font-mono text-xs">
                        Application Name <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="appName"
                        type="text"
                        value={appName}
                        onChange={(e) => setAppName(e.target.value)}
                        required
                      />
                      {state?.errors?.appName && (
                        <p className="font-mono text-xs text-destructive">
                          {state.errors.appName[0]}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="appDescription"
                        className="font-mono text-xs"
                      >
                        Tagline / Subtitle
                      </Label>
                      <Input
                        id="appDescription"
                        type="text"
                        value={appDescription}
                        onChange={(e) => setAppDescription(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="organizationName"
                        className="font-mono text-xs"
                      >
                        Organization Name
                      </Label>
                      <Input
                        id="organizationName"
                        type="text"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="supportEmail" className="font-mono text-xs">
                        Support Email
                      </Label>
                      <Input
                        id="supportEmail"
                        type="email"
                        value={supportEmail}
                        onChange={(e) => setSupportEmail(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="footerText" className="font-mono text-xs">
                        Footer Copyright / Notice
                      </Label>
                      <Input
                        id="footerText"
                        type="text"
                        value={footerText}
                        onChange={(e) => setFooterText(e.target.value)}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-none border border-border/80 shadow-none">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                          <RiImageLine className="size-4 text-primary" />
                          Logos &amp; Sizing
                        </CardTitle>
                        <CardDescription className="font-mono text-xs">
                          Upload or link your logo and tune independent sizes for sidebar and login surfaces.
                        </CardDescription>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                        PNG, SVG, WebP (&lt; 2MB)
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2.5">
                      <Label
                        htmlFor="content-logo-url"
                        className="font-mono text-xs"
                      >
                        Logo URL or Data URI
                      </Label>
                      <Input
                        id="content-logo-url"
                        type="text"
                        placeholder="Paste image URL (https://...)"
                        value={logoUrl}
                        onChange={(e) => setLogoUrl(e.target.value)}
                        className="font-mono text-xs"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="content-logo-upload"
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-none border border-border/60 bg-background px-3 py-1.5 font-mono text-xs hover:bg-muted/50 transition-colors"
                        >
                          <RiUpload2Line className="size-3.5" />
                          Upload Image File
                        </label>
                        <input
                          id="content-logo-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        {logoUrl && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setLogoUrl("")}
                            className="h-7 px-2 font-mono text-xs text-muted-foreground hover:text-destructive"
                          >
                            Remove Logo
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      <LogoSizeControl
                        idPrefix="sidebar-logo-size"
                        label="Sidebar & Header Logo Size"
                        description={`Controls Sidebar Brand Header, navigation bar, and Account Portal (${SIDEBAR_LOGO_SIZE_MIN}–${SIDEBAR_LOGO_SIZE_MAX}px).`}
                        value={sidebarLogoSize}
                        inputValue={sidebarLogoSizeInput}
                        min={SIDEBAR_LOGO_SIZE_MIN}
                        max={SIDEBAR_LOGO_SIZE_MAX}
                        defaultSize={DEFAULT_SIDEBAR_LOGO_SIZE}
                        presets={SIDEBAR_LOGO_SIZE_PRESETS}
                        errorMessage={state?.errors?.sidebarLogoSize?.[0]}
                        onChangeValue={setSidebarLogoSize}
                        onChangeInput={setSidebarLogoSizeInput}
                      />

                      <LogoSizeControl
                        idPrefix="logo-size"
                        label="Login Screen Logo Size"
                        description={`Controls Login Screen Preview, auth templates, and Setup wizard (${LOGO_SIZE_MIN}–${LOGO_SIZE_MAX}px).`}
                        value={logoSize}
                        inputValue={logoSizeInput}
                        min={LOGO_SIZE_MIN}
                        max={LOGO_SIZE_MAX}
                        defaultSize={DEFAULT_LOGO_SIZE}
                        presets={LOGO_SIZE_PRESETS}
                        errorMessage={state?.errors?.logoSize?.[0]}
                        onChangeValue={setLogoSize}
                        onChangeInput={setLogoSizeInput}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="xl:col-span-5">
                <ContentLivePreview
                  appName={appName}
                  appDescription={appDescription}
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  sidebarLogoSize={sidebarLogoSize}
                  footerText={footerText}
                  loginTemplate={loginTemplate}
                  selectedDashboardRoles={selectedDashboardRoles}
                />
              </div>
            </div>
          )}

          {activeSection === "appearance" && (
            <div className="space-y-6">
              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                      <RiPaletteLine className="size-4 text-primary" />
                      Console Interface Themes
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="gap-1.5 rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full bg-emerald-500",
                          isSavingAppearance && "animate-pulse"
                        )}
                      />
                      {isSavingAppearance ? "Syncing..." : "Synced Globally"}
                    </Badge>
                  </div>
                  <CardDescription className="font-mono text-xs">
                    Switch between curated developer and enterprise palettes. Changes are saved globally and applied across every browser, sign-in page, and portal automatically.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <InterfaceThemeGallery />
                </CardContent>
              </Card>

              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                    <RiFontFamily className="size-4 text-primary" />
                    Typography &amp; Font Styles
                  </CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                    <RiCodeSSlashLine className="size-3.5 text-muted-foreground" />
                    <span>
                      Pick your global UI typeface and monospace font. Synced automatically across all browsers with zero flash on reload and Khmer fallback support.
                    </span>
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <InterfaceFontGallery />
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "login" && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="xl:col-span-7">
                <Card className="rounded-none border border-border/80 shadow-none">
                  <CardHeader>
                    <CardTitle className="font-heading text-base font-semibold">
                      Login Screen Experience
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      Choose a layout template for /login or open the Drag &amp; Drop Visual Customizer to tailor blocks, colors, and copy.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <LoginTemplatePicker
                      value={loginTemplate}
                      onChange={setLoginTemplate}
                      loginCustomization={
                        branding.loginCustomization ??
                        initialBranding.loginCustomization
                      }
                      error={state?.errors?.loginTemplate?.[0]}
                      className="border-t-0 pt-0"
                    />
                  </CardContent>
                </Card>
              </div>

              <div className="xl:col-span-5">
                <ContentLivePreview
                  appName={appName}
                  appDescription={appDescription}
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  sidebarLogoSize={sidebarLogoSize}
                  footerText={footerText}
                  loginTemplate={loginTemplate}
                  selectedDashboardRoles={selectedDashboardRoles}
                />
              </div>
            </div>
          )}

          {activeSection === "access" && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                        <RiShieldUserLine className="size-4 text-primary" />
                        Console Dashboard Access Roles
                      </CardTitle>
                      <CardDescription className="font-mono text-xs mt-1">
                        Choose which roles can sign into the Admin Console (/dashboard).
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-mono text-xs shrink-0">
                      {selectedDashboardRoles.length} Allowed
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="divide-y divide-border/40 overflow-hidden rounded-none border border-border/60 font-mono text-xs">
                    {availableRoles.map((role) => {
                      const isChecked = selectedDashboardRoles.includes(role.code)
                      return (
                        <div
                          key={role.code}
                          onClick={() => handleToggleRole(role.code)}
                          className={cn(
                            "flex cursor-pointer items-center justify-between p-3 transition-colors hover:bg-muted/30",
                            isChecked && "bg-primary/5"
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => handleToggleRole(role.code)}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                                <span className="truncate">{role.code}</span>
                                {role.code === "ADMIN" && (
                                  <Badge
                                    variant="secondary"
                                    className="h-3.5 px-1 py-0 text-[9px]"
                                  >
                                    DEFAULT
                                  </Badge>
                                )}
                              </div>
                              <span className="block truncate font-sans text-[11px] text-muted-foreground">
                                {role.name ||
                                  role.description ||
                                  "System Access Role"}
                              </span>
                            </div>
                          </div>
                          <Badge
                            variant={isChecked ? "outline" : "secondary"}
                            className="shrink-0 text-[10px]"
                          >
                            {isChecked ? "Authorized" : "Blocked"}
                          </Badge>
                        </div>
                      )
                    })}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground leading-relaxed">
                    Users whose roles are not selected above (e.g. GUEST) are redirected to the Account Portal instead of /dashboard.
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                        <RiUserAddLine className="size-4 text-primary" />
                        Self-Registration &amp; Default Roles
                      </CardTitle>
                      <CardDescription className="font-mono text-xs mt-1">
                        Control global sign-ups on /register and fallback roles when an app has no override.
                      </CardDescription>
                    </div>
                    <Badge
                      variant={allowSelfRegistration ? "outline" : "secondary"}
                      className="font-mono text-[10px] shrink-0"
                    >
                      {allowSelfRegistration ? "Enabled" : "Closed"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-3 rounded-none border border-border/60 bg-muted/15 px-3 py-2.5">
                      <div className="min-w-0">
                        <Label
                          htmlFor="switch-allow-self-reg"
                          className="font-mono text-xs font-semibold text-foreground cursor-pointer"
                        >
                          Allow Registration
                        </Label>
                        <p className="font-sans text-[11px] text-muted-foreground">
                          Show Create Account on /login
                        </p>
                      </div>
                      <Switch
                        id="switch-allow-self-reg"
                        checked={allowSelfRegistration}
                        onCheckedChange={setAllowSelfRegistration}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-none border border-border/60 bg-muted/15 px-3 py-2.5">
                      <div className="min-w-0">
                        <Label
                          htmlFor="switch-verify-email-reg"
                          className="font-mono text-xs font-semibold text-foreground cursor-pointer"
                        >
                          Verify Email First
                        </Label>
                        <p className="font-sans text-[11px] text-muted-foreground">
                          Require verification before login
                        </p>
                      </div>
                      <Switch
                        id="switch-verify-email-reg"
                        checked={requireEmailVerificationOnRegister}
                        onCheckedChange={setRequireEmailVerificationOnRegister}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground">
                      Default Roles Assigned on Global Sign-Up
                    </Label>
                    <div className="divide-y divide-border/40 overflow-hidden rounded-none border border-border/60 font-mono text-xs">
                      {availableRoles.map((role) => {
                        const isSelected = selectedRegisterRoles.includes(
                          role.code
                        )
                        return (
                          <div
                            key={`reg-${role.code}`}
                            onClick={() => handleToggleRegisterRole(role.code)}
                            className={cn(
                              "flex cursor-pointer items-center justify-between p-2.5 transition-colors hover:bg-muted/30",
                              isSelected && "bg-primary/5"
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() =>
                                  handleToggleRegisterRole(role.code)
                                }
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="min-w-0">
                                <span className="block truncate font-semibold text-foreground">
                                  {role.code}
                                </span>
                                <span className="block truncate font-sans text-[11px] text-muted-foreground">
                                  {role.name || role.description || "Role"}
                                </span>
                              </div>
                            </div>
                            <Badge
                              variant={isSelected ? "outline" : "secondary"}
                              className="shrink-0 text-[10px]"
                            >
                              {isSelected ? "Default on Sign-Up" : "Not Assigned"}
                            </Badge>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "modules" && (
            <div className="space-y-5">
              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                        <RiLayoutLine className="size-4 text-primary" />
                        Console Modules Mode
                      </CardTitle>
                      <CardDescription className="font-mono text-xs mt-1">
                        Switch between full IAM + ERP/HR suite and a streamlined Pure SSO/OIDC console.
                      </CardDescription>
                    </div>
                    <Badge
                      variant={enableErpHrModules ? "outline" : "secondary"}
                      className="font-mono text-[10px] shrink-0"
                    >
                      {enableErpHrModules ? "IAM + ERP & HR" : "Pure IAM Mode"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between gap-4 rounded-none border border-border/60 bg-muted/15 px-4 py-3">
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="switch-erp-hr-modules"
                        className="font-mono text-xs font-semibold text-foreground cursor-pointer"
                      >
                        Enable ERP &amp; HR Modules
                      </Label>
                      <p className="font-sans text-xs text-muted-foreground">
                        Show Staff Directory, Attendance, Leave Queue, and Org/Departments in the sidebar. Disable for pure SSO/OIDC deployments.
                      </p>
                    </div>
                    <Switch
                      id="switch-erp-hr-modules"
                      checked={enableErpHrModules}
                      onCheckedChange={setEnableErpHrModules}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-none border border-border/80 shadow-none">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                        <RiShieldUserLine className="size-4 text-primary" />
                        Portal &amp; Sidebar Visibility by Role
                      </CardTitle>
                      <CardDescription className="font-mono text-xs mt-1">
                        Restrict sidebar sections to specific roles, or leave unselected to show items automatically via RBAC permissions (SUPER_ADMIN always retains access).
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none font-mono text-xs"
                      onClick={() =>
                        setSidebarGroupRoles({ ...DEFAULT_SIDEBAR_GROUP_ROLES })
                      }
                    >
                      <RiRestartLine className="mr-1.5 size-3.5" />
                      Reset Defaults
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {SIDEBAR_SECTIONS.map((section) => {
                      const selectedRoles =
                        sidebarGroupRoles[section.key] || []
                      const isRestricted = selectedRoles.length > 0
                      const isDisabledByModule = Boolean(
                        section.isErpHr && !enableErpHrModules
                      )

                      return (
                        <div
                          key={section.key}
                          className={cn(
                            "space-y-2.5 rounded-none border p-3.5 transition-colors",
                            isDisabledByModule
                              ? "border-border/40 bg-muted/10 opacity-60"
                              : "border-border/60 bg-muted/15"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="block font-mono text-xs font-semibold text-foreground">
                                {section.title}
                              </span>
                              <span className="block font-sans text-[11px] text-muted-foreground">
                                {section.description}
                              </span>
                            </div>
                            <Badge
                              variant={isRestricted ? "outline" : "secondary"}
                              className="shrink-0 text-[10px]"
                            >
                              {isDisabledByModule
                                ? "Module Off"
                                : isRestricted
                                  ? `${selectedRoles.length} Role(s)`
                                  : "Auto (RBAC)"}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {availableRoles
                              .filter((r) => r.code !== "GUEST")
                              .map((role) => {
                                const active = selectedRoles.includes(role.code)
                                return (
                                  <button
                                    key={role.code}
                                    type="button"
                                    disabled={isDisabledByModule}
                                    onClick={() =>
                                      handleToggleSectionRole(
                                        section.key,
                                        role.code
                                      )
                                    }
                                    className={cn(
                                      "cursor-pointer rounded-none border px-2 py-0.5 font-mono text-[11px] transition-colors disabled:cursor-not-allowed",
                                      active
                                        ? "border-primary bg-primary/15 text-primary font-semibold"
                                        : "border-border/60 bg-background/80 text-muted-foreground hover:border-border hover:text-foreground"
                                    )}
                                  >
                                    {role.code}
                                  </button>
                                )
                              })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </form>
  )
}

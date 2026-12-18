"use client"

import * as React from "react"
import Link from "next/link"
import { useActionState } from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  RiUpload2Line,
  RiCheckLine,
  RiAlertLine,
  RiLoader4Line,
  RiLayoutLine,
  RiSparklingLine,
  RiShieldUserLine,
  RiExternalLinkLine,
  RiDragMove2Line,
  RiRestartLine,
  RiUserAddLine,
} from "@remixicon/react"
import { updateBrandingAction } from "../server/system-actions"
import {
  DEFAULT_LOGO_SIZE,
  DEFAULT_SIDEBAR_LOGO_SIZE,
  LOGIN_TEMPLATE_OPTIONS,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  LOGO_SIZE_PRESETS,
  SIDEBAR_LOGO_SIZE_MAX,
  SIDEBAR_LOGO_SIZE_MIN,
  SIDEBAR_LOGO_SIZE_PRESETS,
  resolveLoginTemplateId,
  type BrandingConfig,
  type BrandingActionResult,
  type LoginTemplateId,
} from "../types/branding.types"
import type { Role } from "@/features/rbac/types/rbac.types"
import { useBranding } from "./branding-provider"
import { BrandLogo } from "./brand-logo"
import { LoginTemplatePicker, LoginTemplateWireframe } from "./login-template-picker"
import {
  DEFAULT_ALLOWED_DASHBOARD_ROLES,
  DEFAULT_SIDEBAR_GROUP_ROLES,
  SIDEBAR_SECTIONS,
} from "@/lib/sidebar-visibility"

export interface ContentManagementFormProps {
  initialBranding: BrandingConfig
  allRoles?: Role[]
}

interface LogoSizeControlProps {
  idPrefix: string
  label: string
  description: string
  value: number | null
  inputValue: string
  min: number
  max: number
  defaultSize: number
  presets: readonly number[]
  errorMessage?: string
  onChangeValue: (next: number | null) => void
  onChangeInput: (raw: string) => void
}

function LogoSizeControl({
  idPrefix,
  label,
  description,
  value,
  inputValue,
  min,
  max,
  defaultSize,
  presets,
  errorMessage,
  onChangeValue,
  onChangeInput,
}: LogoSizeControlProps) {
  const sliderValue = value ?? defaultSize

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    onChangeInput(raw)
    if (raw.trim() === "") {
      onChangeValue(null)
      return
    }
    const parsed = Number(raw)
    if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
      onChangeValue(parsed)
    }
  }

  const handleInputBlur = () => {
    const trimmed = inputValue.trim()
    if (trimmed === "") {
      onChangeValue(null)
      onChangeInput("")
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      onChangeInput(value !== null ? String(value) : "")
      return
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)))
    onChangeValue(clamped)
    onChangeInput(String(clamped))
  }

  return (
    <div className="pt-3 border-t border-border/50 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={`${idPrefix}-input`} className="font-mono text-xs font-semibold">
            {label}
          </Label>
          <Badge variant="outline" className="rounded-none font-mono text-[10px] tabular-nums">
            {value !== null ? `${value}px` : `Auto (${defaultSize}px)`}
          </Badge>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={value === null}
          onClick={() => {
            onChangeValue(null)
            onChangeInput("")
          }}
          className="h-6 rounded-none px-2 font-mono text-[11px] gap-1"
        >
          <RiRestartLine className="size-3" />
          Reset
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <input
          id={`${idPrefix}-slider`}
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={1}
          value={sliderValue}
          onChange={(e) => {
            const next = Number(e.target.value)
            onChangeValue(next)
            onChangeInput(String(next))
          }}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-none border border-border/60 bg-muted accent-primary"
        />
        <div className="flex items-center gap-1 shrink-0">
          <Input
            id={`${idPrefix}-input`}
            type="number"
            aria-label={`${label} in pixels`}
            min={min}
            max={max}
            step={1}
            placeholder={String(defaultSize)}
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            className="h-8 w-20 rounded-none font-mono text-xs tabular-nums"
          />
          <span className="font-mono text-xs text-muted-foreground">px</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] text-muted-foreground mr-1">
          Presets:
        </span>
        {presets.map((preset) => {
          const isActive = value === preset
          return (
            <button
              key={preset}
              type="button"
              onClick={() => {
                onChangeValue(preset)
                onChangeInput(String(preset))
              }}
              className={cn(
                "cursor-pointer rounded-none border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
                isActive
                  ? "border-primary bg-primary/15 text-primary font-semibold"
                  : "border-border/60 bg-background text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {preset}px
            </button>
          )
        })}
      </div>

      <p className="font-mono text-[11px] text-muted-foreground">
        {description}
      </p>
      {errorMessage && (
        <p className="font-mono text-xs text-destructive">{errorMessage}</p>
      )}
    </div>
  )
}

export function ContentManagementForm({ initialBranding, allRoles }: ContentManagementFormProps) {
  const { branding, updateBranding } = useBranding()

  const [appName, setAppName] = React.useState(branding.appName || initialBranding.appName || "AngkorGate")
  const [appDescription, setAppDescription] = React.useState(branding.appDescription || initialBranding.appDescription || "")
  const [logoUrl, setLogoUrl] = React.useState(branding.logoUrl || initialBranding.logoUrl || "")
  const initialLogoSize = branding.logoSize ?? initialBranding.logoSize ?? null
  const [logoSize, setLogoSize] = React.useState<number | null>(initialLogoSize)
  const [logoSizeInput, setLogoSizeInput] = React.useState<string>(
    initialLogoSize !== null ? String(initialLogoSize) : ""
  )
  const initialSidebarLogoSize =
    branding.sidebarLogoSize ?? initialBranding.sidebarLogoSize ?? null
  const [sidebarLogoSize, setSidebarLogoSize] = React.useState<number | null>(
    initialSidebarLogoSize
  )
  const [sidebarLogoSizeInput, setSidebarLogoSizeInput] = React.useState<string>(
    initialSidebarLogoSize !== null ? String(initialSidebarLogoSize) : ""
  )
  const [faviconUrl, setFaviconUrl] = React.useState(branding.faviconUrl || initialBranding.faviconUrl || "")
  const [organizationName, setOrganizationName] = React.useState(branding.organizationName || initialBranding.organizationName || "")
  const [supportEmail, setSupportEmail] = React.useState(branding.supportEmail || initialBranding.supportEmail || "")
  const [footerText, setFooterText] = React.useState(branding.footerText || initialBranding.footerText || "")
  const [loginTemplate, setLoginTemplate] = React.useState<LoginTemplateId>(
    resolveLoginTemplateId(
      branding.loginTemplate ??
        initialBranding.loginTemplate ??
        process.env.NEXT_PUBLIC_LOGIN_TEMPLATE
    )
  )

  const [selectedDashboardRoles, setSelectedDashboardRoles] = React.useState<string[]>(
    branding.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0
      ? branding.allowedDashboardRoles
      : initialBranding.allowedDashboardRoles && initialBranding.allowedDashboardRoles.length > 0
        ? initialBranding.allowedDashboardRoles
        : DEFAULT_ALLOWED_DASHBOARD_ROLES
  )
  const [allowSelfRegistration, setAllowSelfRegistration] = React.useState<boolean>(
    branding.allowSelfRegistration ?? initialBranding.allowSelfRegistration ?? true
  )
  const [requireEmailVerificationOnRegister, setRequireEmailVerificationOnRegister] =
    React.useState<boolean>(
      branding.requireEmailVerificationOnRegister ??
        initialBranding.requireEmailVerificationOnRegister ??
        true
    )
  const [selectedRegisterRoles, setSelectedRegisterRoles] = React.useState<string[]>(
    branding.defaultRegisterRoles && branding.defaultRegisterRoles.length > 0
      ? branding.defaultRegisterRoles
      : initialBranding.defaultRegisterRoles && initialBranding.defaultRegisterRoles.length > 0
        ? initialBranding.defaultRegisterRoles
        : ["CUSTOMER"]
  )
  const [enableErpHrModules, setEnableErpHrModules] = React.useState<boolean>(
    branding.enableErpHrModules ?? initialBranding.enableErpHrModules ?? true
  )
  const initialSectionRoles =
    branding.sidebarGroupRoles && Object.keys(branding.sidebarGroupRoles).length > 0
      ? branding.sidebarGroupRoles
      : initialBranding.sidebarGroupRoles && Object.keys(initialBranding.sidebarGroupRoles).length > 0
        ? initialBranding.sidebarGroupRoles
        : DEFAULT_SIDEBAR_GROUP_ROLES
  const [sidebarGroupRoles, setSidebarGroupRoles] = React.useState<Record<string, string[]>>(
    initialSectionRoles
  )

  const availableRoles: Array<{ code: string; name: string; description?: string | null }> = React.useMemo(() => {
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
      { code: "ADMIN", name: "Administrator", description: "Full system administration & developer config" },
      { code: "MANAGER", name: "Operations Manager", description: "Operations and management oversight" },
      { code: "AUDITOR", name: "Security Auditor", description: "Audit trails and compliance reviewer" },
      { code: "CUSTOMER", name: "Customer User", description: "End-user customer identity account" },
    ]
  }, [allRoles])

  const handleToggleRole = (roleCode: string) => {
    setSelectedDashboardRoles((prev) => {
      if (prev.includes(roleCode)) {
        if (prev.length <= 1) {
          alert("At least one role must remain authorized to access the dashboard.")
          return prev
        }
        return prev.filter((r) => r !== roleCode)
      } else {
        return [...prev, roleCode]
      }
    })
  }

  const handleToggleRegisterRole = (roleCode: string) => {
    setSelectedRegisterRoles((prev) => {
      if (prev.includes(roleCode)) {
        if (prev.length <= 1) {
          alert("At least one global default registration role must remain selected.")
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
      const res = await updateBrandingAction(prev, formData)
      if (res.success && res.data) {
        updateBranding(res.data)
        const savedSize = res.data.logoSize ?? null
        setLogoSize(savedSize)
        setLogoSizeInput(savedSize !== null ? String(savedSize) : "")
        const savedSidebarSize = res.data.sidebarLogoSize ?? null
        setSidebarLogoSize(savedSidebarSize)
        setSidebarLogoSizeInput(
          savedSidebarSize !== null ? String(savedSidebarSize) : ""
        )
        if (res.data.loginTemplate) {
          setLoginTemplate(resolveLoginTemplateId(res.data.loginTemplate))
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
      alert("Please select a valid image file (PNG, SVG, JPG, WebP).")
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      alert("Logo file size must be less than 2MB.")
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Content Management & Branding
          </h1>
          <p className="font-mono text-xs text-muted-foreground">
            Configure application identity, logos, company details, and console appearance.
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-xs gap-1.5 self-start sm:self-auto">
          <RiSparklingLine className="size-3 text-primary" /> Live Dynamic Theming
        </Badge>
      </div>

      {/* Grid: Preview Card + Form */}
      <div className="grid gap-6 md:grid-cols-7">
        {/* Form Column (4 cols) */}
        <div className="md:col-span-4">
          <Card className="rounded-none border border-border/80 shadow-none">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Application Identity</CardTitle>
              <CardDescription className="font-mono text-xs">
                Update the visual branding elements displayed across console, login, and headers.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={formAction} className="space-y-4">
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
                <input type="hidden" name="loginTemplate" value={loginTemplate} />

                {state && (
                  <div
                    className={cn(
                      "rounded-none border p-3 font-mono text-xs flex items-center gap-2",
                      state.success
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "border-destructive/30 bg-destructive/10 text-destructive"
                    )}
                  >
                    {state.success ? (
                      <RiCheckLine className="size-4 shrink-0" />
                    ) : (
                      <RiAlertLine className="size-4 shrink-0" />
                    )}
                    <span>{state.message}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="appName" className="font-mono text-xs">
                    Application Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="appName"
                    name="appName"
                    type="text"
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    required
                  />
                  {state?.errors?.appName && (
                    <p className="font-mono text-xs text-destructive">{state.errors.appName[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="appDescription" className="font-mono text-xs">
                    Tagline / Subtitle
                  </Label>
                  <Input
                    id="appDescription"
                    name="appDescription"
                    type="text"
                    value={appDescription}
                    onChange={(e) => setAppDescription(e.target.value)}
                  />
                </div>

                {/* Logo Uploader / URL */}
                <div className="rounded-none border border-border/60 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="font-mono text-xs font-semibold">Application Logo</Label>
                    <span className="font-mono text-[11px] text-muted-foreground">PNG, SVG, WebP (&lt; 2MB)</span>
                  </div>

                  <div className="space-y-2">
                    <Input
                      type="text"
                      placeholder="Paste image URL (https://...)"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      className="font-mono text-xs"
                    />

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="content-logo-upload"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-none border border-border/60 bg-background px-3 py-1.5 font-mono text-xs hover:bg-muted/50 transition-colors"
                      >
                        <RiUpload2Line className="size-3.5" /> Upload Image File
                      </label>
                      <input
                        id="content-logo-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      {logoUrl && (
                        <button
                          type="button"
                          onClick={() => setLogoUrl("")}
                          className="font-mono text-xs text-muted-foreground hover:text-destructive underline"
                        >
                          Remove Logo
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Independent Sidebar & Login Logo Size Controls */}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="organizationName" className="font-mono text-xs">
                      Organization Name
                    </Label>
                    <Input
                      id="organizationName"
                      name="organizationName"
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
                      name="supportEmail"
                      type="email"
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="footerText" className="font-mono text-xs">
                    Footer Copyright / Notice
                  </Label>
                  <Input
                    id="footerText"
                    name="footerText"
                    type="text"
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                  />
                </div>

                {/* Login Page Template Picker */}
                <LoginTemplatePicker
                  value={loginTemplate}
                  onChange={setLoginTemplate}
                  loginCustomization={branding.loginCustomization ?? initialBranding.loginCustomization}
                  error={state?.errors?.loginTemplate?.[0]}
                />

                {/* Dashboard Role Authorization (Multi-role support) */}
                <div className="pt-4 border-t border-border/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="font-heading text-sm font-semibold flex items-center gap-2">
                        <RiShieldUserLine className="size-4 text-primary" />
                        Console Dashboard Access Roles
                      </Label>
                      <p className="font-mono text-xs text-muted-foreground">
                        Configure which roles can access and manage this console. Multi-role supported.
                      </p>
                    </div>
                    <Badge variant="outline" className="font-mono text-xs">
                      {selectedDashboardRoles.length} Allowed
                    </Badge>
                  </div>

                  <div className="rounded-none border border-border/60 overflow-hidden divide-y divide-border/40 font-mono text-xs">
                    {availableRoles.map((role) => {
                      const isChecked = selectedDashboardRoles.includes(role.code)
                      return (
                        <div
                          key={role.code}
                          onClick={() => handleToggleRole(role.code)}
                          className={`flex items-center justify-between p-3 hover:bg-muted/30 cursor-pointer transition-colors ${
                            isChecked ? "bg-primary/5" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => handleToggleRole(role.code)}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div>
                              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                                <span>{role.code}</span>
                                {role.code === "ADMIN" && (
                                  <Badge variant="secondary" className="text-[9px] px-1 py-0 h-3.5">
                                    DEFAULT
                                  </Badge>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground font-sans block">
                                {role.name || role.description || "System Access Role"}
                              </span>
                            </div>
                          </div>
                          <Badge variant={isChecked ? "outline" : "secondary"} className="text-[10px]">
                            {isChecked ? "Authorized" : "Blocked"}
                          </Badge>
                        </div>
                      )
                    })}
                  </div>

                  {selectedDashboardRoles.map((roleCode) => (
                    <input
                      key={roleCode}
                      type="hidden"
                      name="allowedDashboardRoles"
                      value={roleCode}
                    />
                  ))}

                  <p className="font-mono text-[11px] text-muted-foreground">
                    Users with roles not selected above (e.g. CUSTOMER) are blocked on login and denied access to all /dashboard routes.
                  </p>
                </div>

                {/* Global Self-Registration & Default Role Policy */}
                <div className="pt-4 border-t border-border/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <Label className="font-heading text-sm font-semibold flex items-center gap-2">
                        <RiUserAddLine className="size-4 text-primary" />
                        Self-Registration &amp; Default Role Policy
                      </Label>
                      <p className="font-mono text-xs text-muted-foreground">
                        Control global sign-ups on /register and the fallback role(s) assigned when an app does not specify its own override.
                      </p>
                    </div>
                    <Badge
                      variant={allowSelfRegistration ? "outline" : "secondary"}
                      className="font-mono text-[10px]"
                    >
                      {allowSelfRegistration ? "Enabled" : "Closed"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setAllowSelfRegistration((prev) => !prev)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setAllowSelfRegistration((prev) => !prev)
                        }
                      }}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-none border px-3 py-2.5 text-xs font-mono transition-colors cursor-pointer select-none",
                        allowSelfRegistration
                          ? "border-primary/40 bg-primary/5"
                          : "border-border/60 bg-muted/20 hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          checked={allowSelfRegistration}
                          onCheckedChange={(checked) =>
                            setAllowSelfRegistration(Boolean(checked))
                          }
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div>
                          <span className="font-semibold text-foreground block">
                            Allow Global Self-Registration
                          </span>
                          <span className="text-[11px] text-muted-foreground font-sans block">
                            Show Create an Account link on /login
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setRequireEmailVerificationOnRegister((prev) => !prev)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setRequireEmailVerificationOnRegister((prev) => !prev)
                        }
                      }}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-none border px-3 py-2.5 text-xs font-mono transition-colors cursor-pointer select-none",
                        requireEmailVerificationOnRegister
                          ? "border-primary/40 bg-primary/5"
                          : "border-border/60 bg-muted/20 hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          checked={requireEmailVerificationOnRegister}
                          onCheckedChange={(checked) =>
                            setRequireEmailVerificationOnRegister(Boolean(checked))
                          }
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div>
                          <span className="font-semibold text-foreground block">
                            Require Email Verification
                          </span>
                          <span className="text-[11px] text-muted-foreground font-sans block">
                            Verify email link before initial sign-in
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-none border border-border/60 overflow-hidden divide-y divide-border/40 font-mono text-xs">
                    {availableRoles.map((role) => {
                      const isSelected = selectedRegisterRoles.includes(role.code)
                      return (
                        <div
                          key={`reg-${role.code}`}
                          onClick={() => handleToggleRegisterRole(role.code)}
                          className={`flex items-center justify-between p-2.5 hover:bg-muted/30 cursor-pointer transition-colors ${
                            isSelected ? "bg-primary/5" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => handleToggleRegisterRole(role.code)}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div>
                              <span className="font-semibold text-foreground">
                                {role.code}
                              </span>
                              <span className="text-[11px] text-muted-foreground font-sans block">
                                {role.name || role.description || "Role"}
                              </span>
                            </div>
                          </div>
                          <Badge
                            variant={isSelected ? "outline" : "secondary"}
                            className="text-[10px]"
                          >
                            {isSelected ? "Default on Sign-Up" : "Not Assigned"}
                          </Badge>
                        </div>
                      )
                    })}
                  </div>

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
                      key={`reg-hidden-${roleCode}`}
                      type="hidden"
                      name="defaultRegisterRoles"
                      value={roleCode}
                    />
                  ))}
                </div>

                {/* Console Modules Toggle (Pure-IAM vs Full ERP/HR Suite) */}
                <div className="space-y-3 pt-4 border-t border-border/40">
                  <div className="flex items-center justify-between">
                    <Label className="font-mono text-xs flex items-center gap-1.5">
                      <RiLayoutLine className="size-3.5 text-primary" />
                      Console Modules
                    </Label>
                    <Badge variant={enableErpHrModules ? "outline" : "secondary"} className="text-[10px]">
                      {enableErpHrModules ? "IAM + ERP & HR" : "Pure IAM Mode"}
                    </Badge>
                  </div>

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setEnableErpHrModules((prev) => !prev)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        setEnableErpHrModules((prev) => !prev)
                      }
                    }}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-none border px-3 py-2.5 text-xs font-mono transition-colors cursor-pointer select-none",
                      enableErpHrModules
                        ? "border-primary/40 bg-primary/5"
                        : "border-border/60 bg-muted/20 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Checkbox
                        checked={enableErpHrModules}
                        onCheckedChange={(checked) => setEnableErpHrModules(Boolean(checked))}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <div>
                        <span className="font-semibold text-foreground block">
                          Enable ERP &amp; HR Modules
                        </span>
                        <span className="text-[11px] text-muted-foreground font-sans block">
                          Show Directory (Staff Directory) and HR &amp; Workforce (Attendance, Leave Queue, Org &amp; Departments) in the sidebar. Disable for pure SSO/OIDC deployments.
                        </span>
                      </div>
                    </div>
                  </div>

                  <input
                    type="hidden"
                    name="enableErpHrModules"
                    value={String(enableErpHrModules)}
                  />
                </div>

                {/* Sidebar Section Visibility by Role */}
                <div className="space-y-3 pt-4 border-t border-border/40">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="font-mono text-xs flex items-center gap-1.5">
                      <RiShieldUserLine className="size-3.5 text-primary" />
                      Portal &amp; Sidebar Visibility by Role
                    </Label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground hidden sm:inline">
                        Unchecked = Auto (RBAC)
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 font-mono text-[11px]"
                        onClick={() => setSidebarGroupRoles({ ...DEFAULT_SIDEBAR_GROUP_ROLES })}
                      >
                        Reset Defaults
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {SIDEBAR_SECTIONS.map((section) => {
                      const selectedRoles = sidebarGroupRoles[section.key] || []
                      const isRestricted = selectedRoles.length > 0
                      const isDisabledByModule = Boolean(section.isErpHr && !enableErpHrModules)

                      return (
                        <div
                          key={section.key}
                          className={cn(
                            "rounded-none border p-3 space-y-2 transition-colors",
                            isDisabledByModule
                              ? "border-border/40 bg-muted/10 opacity-60"
                              : "border-border/60 bg-muted/20"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-xs font-semibold text-foreground block">
                                {section.title}
                              </span>
                              <span className="text-[11px] text-muted-foreground block">
                                {section.description}
                              </span>
                            </div>
                            <Badge
                              variant={isRestricted ? "outline" : "secondary"}
                              className="text-[10px] shrink-0"
                            >
                              {isDisabledByModule
                                ? "Module Off"
                                : isRestricted
                                  ? `${selectedRoles.length} Role(s)`
                                  : "Auto (RBAC)"}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {availableRoles
                              .filter((r) => r.code !== "CUSTOMER")
                              .map((role) => {
                                const active = selectedRoles.includes(role.code)
                                return (
                                  <button
                                    key={role.code}
                                    type="button"
                                    disabled={isDisabledByModule}
                                    onClick={() => handleToggleSectionRole(section.key, role.code)}
                                    className={cn(
                                      "rounded-none border px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer disabled:cursor-not-allowed",
                                      active
                                        ? "border-primary bg-primary/15 text-primary font-semibold"
                                        : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground hover:border-border"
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

                  <input
                    type="hidden"
                    name="sidebarGroupRoles"
                    value={JSON.stringify(sidebarGroupRoles)}
                  />
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Select specific roles to restrict a sidebar section to those roles only (SUPER_ADMIN always retains access). Leave a section unselected to show items automatically based on each user&apos;s RBAC permissions.
                  </p>
                </div>

                <div className="pt-2">
                  <Button type="submit" disabled={isPending} className="gap-2">
                    {isPending ? (
                      <>
                        <RiLoader4Line className="size-4 animate-spin" />
                        Saving Changes...
                      </>
                    ) : (
                      <>
                        <RiCheckLine className="size-4" />
                        Save Branding & Access Configuration
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Live Preview Column (3 cols) */}
        <div className="md:col-span-3 space-y-6">
          <Card className="rounded-none border border-border/80 shadow-none">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Live Brand Preview</CardTitle>
              <CardDescription className="font-mono text-xs">
                Real-time preview of how your brand renders across the console.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Sidebar Header Preview */}
              <div className="rounded-none border border-border/60 bg-sidebar p-3 space-y-1">
                <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider block">
                  Sidebar Brand Header
                </span>
                <div className="flex items-center gap-3 rounded-none border border-border/40 bg-card p-2">
                  <div className="flex shrink-0 items-center justify-center rounded-none bg-transparent shadow-none">
                    <BrandLogo
                      logoUrl={logoUrl}
                      sidebarLogoSize={sidebarLogoSize}
                      surface="sidebar"
                      maxWidth={140}
                      alt="Logo"
                    />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold tracking-wide font-heading">
                      {appName || "AngkorGate"}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      Admin Console
                    </span>
                  </div>
                </div>
              </div>

              {/* Login Card Preview */}
              <div className="rounded-none border border-border/60 bg-muted/20 p-4 text-center space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                    Login Screen Preview
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {LOGIN_TEMPLATE_OPTIONS.find((t) => t.id === loginTemplate)?.name ?? "Minimal Centered"}
                  </Badge>
                </div>
                <LoginTemplateWireframe templateId={loginTemplate} active />
                <div className="flex flex-col items-center gap-2 pt-1">
                  <div className="flex max-w-full items-center justify-center rounded-none bg-transparent shadow-none">
                    <BrandLogo
                      logoUrl={logoUrl}
                      logoSize={logoSize}
                      surface="login"
                      maxWidth="100%"
                      alt="Logo"
                    />
                  </div>
                  <h3 className="font-heading text-base font-bold text-foreground">
                    Welcome to {appName || "AngkorGate"}
                  </h3>
                  <p className="font-mono text-xs text-muted-foreground">
                    {appDescription || "Enter your credentials to access the console"}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Link
                      href={`/settings/content/customizer?template=${loginTemplate}`}
                      className="inline-flex items-center gap-1.5 rounded-none border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors"
                    >
                      <RiDragMove2Line className="size-3" />
                      <span>Customize Layout</span>
                    </Link>
                    <a
                      href={`/login?template=${loginTemplate}&preview=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-background px-2.5 py-1 font-mono text-[11px] text-primary hover:bg-muted/50 transition-colors"
                    >
                      <span>Open Live Preview</span>
                      <RiExternalLinkLine className="size-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Console Access Roles Preview */}
              <div className="rounded-none border border-border/60 bg-muted/20 p-3 space-y-1.5 font-mono text-xs">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                  Authorized Console Roles
                </span>
                <div className="flex flex-wrap gap-1">
                  {selectedDashboardRoles.map((r) => (
                    <Badge key={r} variant="outline" className="text-[10px] bg-card border-primary/30">
                      {r}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Footer Preview */}
              <div className="p-2 border-t border-border/40 font-mono text-[11px] text-muted-foreground text-center">
                {footerText || "© 2026 AngkorGate Open Source"}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

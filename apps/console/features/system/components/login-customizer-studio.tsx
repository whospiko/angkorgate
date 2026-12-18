"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { cn } from "cn"
import {
  LoginForm,
  LOGIN_TEMPLATES,
  getDefaultTemplateCustomization,
  hasCustomTemplateOverrides,
  resolveEffectiveCustomization,
  type LoginBlockId,
  type LoginCustomizationMap as AuthLoginCustomizationMap,
  type LoginEditorModeProps,
  type LoginTemplateCustomization as AuthLoginTemplateCustomization,
  type LoginTemplateId,
  type ShowcaseBlockId,
} from "@/features/auth"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  RiAlertLine,
  RiArrowLeftLine,
  RiCheckLine,
  RiComputerLine,
  RiDraggable,
  RiExternalLinkLine,
  RiLoader4Line,
  RiMoonLine,
  RiPaletteLine,
  RiRestartLine,
  RiSaveLine,
  RiSmartphoneLine,
  RiSunLine,
  RiTabletLine,
  RiText,
} from "@remixicon/react"
import { updateLoginCustomizationAction } from "../server/system-actions"
import {
  resolveLoginTemplateId,
  type BrandingConfig,
  type LoginCustomizationMap,
  type LoginTemplateCopyConfig,
  type LoginTemplateCustomization,
  type LoginTemplateStyleConfig,
} from "../types/branding.types"
import type { PublicAuthMethods } from "../types/runtime-config.schemas"
import { useBranding } from "./branding-provider"
import {
  BLOCK_CATALOG_ITEMS,
  CustomizerBlocksTab,
} from "./customizer/customizer-blocks-tab"
import { CustomizerCopyTab } from "./customizer/customizer-copy-tab"
import { CustomizerStyleTab } from "./customizer/customizer-style-tab"

type ViewportSize = "desktop" | "tablet" | "mobile"
type CanvasTheme = "light" | "dark"
type InspectorTab = "blocks" | "style" | "copy"

const SIMULATED_AUTH_METHODS: PublicAuthMethods = {
  passkeyEnabled: true,
  magicLinkEnabled: true,
  emailOtpEnabled: true,
  smsOtpEnabled: true,
}

const SIMULATED_OAUTH_PROVIDERS: PublicOAuthProvider[] = [
  { code: "google", name: "Google" },
  { code: "github", name: "GitHub" },
]

const AUTH_METHOD_IDS: readonly LoginBlockId[] = [
  "credentials-form",
  "alternative-auth",
  "oauth-providers",
]

function sanitizeCustomizationMapForSave(
  map: LoginCustomizationMap
): LoginCustomizationMap | null {
  const cleaned: LoginCustomizationMap = {}
  for (const tpl of LOGIN_TEMPLATES) {
    const entry = map[tpl.id]
    if (!entry || typeof entry !== "object") continue
    const defaults = getDefaultTemplateCustomization(tpl.id)

    const cleanEntry: LoginTemplateCustomization = {}
    if (
      entry.blockOrder &&
      JSON.stringify(entry.blockOrder) !== JSON.stringify(defaults.blockOrder)
    ) {
      cleanEntry.blockOrder = entry.blockOrder
    }
    if (
      entry.hiddenBlocks &&
      JSON.stringify([...entry.hiddenBlocks].sort()) !==
        JSON.stringify([...defaults.hiddenBlocks].sort())
    ) {
      cleanEntry.hiddenBlocks = entry.hiddenBlocks
    }
    if (
      entry.showcaseOrder &&
      JSON.stringify(entry.showcaseOrder) !==
        JSON.stringify(defaults.showcaseOrder)
    ) {
      cleanEntry.showcaseOrder = entry.showcaseOrder
    }
    if (
      entry.hiddenShowcaseBlocks &&
      JSON.stringify([...entry.hiddenShowcaseBlocks].sort()) !==
        JSON.stringify([...defaults.hiddenShowcaseBlocks].sort())
    ) {
      cleanEntry.hiddenShowcaseBlocks = entry.hiddenShowcaseBlocks
    }
    if (entry.splitDirection && entry.splitDirection !== defaults.splitDirection) {
      cleanEntry.splitDirection = entry.splitDirection
    }
    if (entry.style) {
      const styleDiff: LoginTemplateStyleConfig = {}
      if (entry.style.accentColor) {
        styleDiff.accentColor = entry.style.accentColor
      }
      if (
        entry.style.backgroundMode &&
        entry.style.backgroundMode !== defaults.style.backgroundMode
      ) {
        styleDiff.backgroundMode = entry.style.backgroundMode
      }
      if (entry.style.backgroundColor) {
        styleDiff.backgroundColor = entry.style.backgroundColor
      }
      if (entry.style.backgroundSecondaryColor) {
        styleDiff.backgroundSecondaryColor = entry.style.backgroundSecondaryColor
      }
      if (entry.style.cardBackgroundColor) {
        styleDiff.cardBackgroundColor = entry.style.cardBackgroundColor
      }
      if (
        entry.style.cardRadius &&
        entry.style.cardRadius !== defaults.style.cardRadius
      ) {
        styleDiff.cardRadius = entry.style.cardRadius
      }
      if (
        entry.style.cardShadow &&
        entry.style.cardShadow !== defaults.style.cardShadow
      ) {
        styleDiff.cardShadow = entry.style.cardShadow
      }
      if (
        entry.style.cardWidth &&
        entry.style.cardWidth !== defaults.style.cardWidth
      ) {
        styleDiff.cardWidth = entry.style.cardWidth
      }
      if (
        entry.style.cardBlur &&
        entry.style.cardBlur !== defaults.style.cardBlur
      ) {
        styleDiff.cardBlur = entry.style.cardBlur
      }
      if (
        entry.style.buttonStyle &&
        entry.style.buttonStyle !== defaults.style.buttonStyle
      ) {
        styleDiff.buttonStyle = entry.style.buttonStyle
      }
      if (
        typeof entry.style.cardX === "number" &&
        Number.isFinite(entry.style.cardX)
      ) {
        const clampedX = Math.min(100, Math.max(0, Math.round(entry.style.cardX)))
        if (clampedX !== 50) {
          styleDiff.cardX = clampedX
        }
      }
      if (
        typeof entry.style.cardY === "number" &&
        Number.isFinite(entry.style.cardY)
      ) {
        const clampedY = Math.min(100, Math.max(0, Math.round(entry.style.cardY)))
        if (clampedY !== 50) {
          styleDiff.cardY = clampedY
        }
      }
      if (Object.keys(styleDiff).length > 0) {
        cleanEntry.style = styleDiff
      }
    }
    if (entry.copy) {
      const copyDiff: LoginTemplateCopyConfig = {}
      if (entry.copy.customHeading) {
        copyDiff.customHeading = entry.copy.customHeading
      }
      if (entry.copy.customSubheading) {
        copyDiff.customSubheading = entry.copy.customSubheading
      }
      if (entry.copy.submitLabel) {
        copyDiff.submitLabel = entry.copy.submitLabel
      }
      if (entry.copy.announcementText) {
        copyDiff.announcementText = entry.copy.announcementText
      }
      if (
        entry.copy.announcementTone &&
        entry.copy.announcementTone !== defaults.copy.announcementTone
      ) {
        copyDiff.announcementTone = entry.copy.announcementTone
      }
      if (entry.copy.customFooterText) {
        copyDiff.customFooterText = entry.copy.customFooterText
      }
      if (
        typeof entry.copy.showForgotPassword === "boolean" &&
        entry.copy.showForgotPassword !== defaults.copy.showForgotPassword
      ) {
        copyDiff.showForgotPassword = entry.copy.showForgotPassword
      }
      if (Object.keys(copyDiff).length > 0) {
        cleanEntry.copy = copyDiff
      }
    }

    if (Object.keys(cleanEntry).length > 0) {
      cleaned[tpl.id] = cleanEntry
    }
  }

  return Object.keys(cleaned).length > 0 ? cleaned : null
}

export interface LoginCustomizerStudioProps {
  initialBranding: BrandingConfig
  oauthProviders?: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods?: PublicAuthMethods
}

export function LoginCustomizerStudio({
  initialBranding,
  oauthProviders = [],
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
}: LoginCustomizerStudioProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { branding, updateBranding } = useBranding()

  const mergedBranding = React.useMemo<BrandingConfig>(
    () => ({
      ...initialBranding,
      ...branding,
    }),
    [initialBranding, branding]
  )

  const initialActiveTemplate = resolveLoginTemplateId(
    mergedBranding.loginTemplate ?? process.env.NEXT_PUBLIC_LOGIN_TEMPLATE
  )
  const initialEditingTemplate = resolveLoginTemplateId(
    searchParams.get("template") ?? initialActiveTemplate,
    initialActiveTemplate
  )

  const [activeTemplate, setActiveTemplate] = React.useState<LoginTemplateId>(
    initialActiveTemplate
  )
  const [editingTemplate, setEditingTemplate] = React.useState<LoginTemplateId>(
    initialEditingTemplate
  )
  const [customizationMap, setCustomizationMap] =
    React.useState<LoginCustomizationMap>(
      () =>
        (mergedBranding.loginCustomization as LoginCustomizationMap | null) ??
        {}
    )

  const [viewport, setViewport] = React.useState<ViewportSize>("desktop")
  const [canvasTheme, setCanvasTheme] = React.useState<CanvasTheme>("dark")
  const [simulateAuth, setSimulateAuth] = React.useState<boolean>(true)
  const [inspectorTab, setInspectorTab] =
    React.useState<InspectorTab>("blocks")
  const [selectedBlockId, setSelectedBlockId] =
    React.useState<LoginBlockId | null>(null)
  const [isSaving, setIsSaving] = React.useState(false)
  const [saveFeedback, setSaveFeedback] = React.useState<{
    type: "success" | "error"
    message: string
  } | null>(null)
  const [isDirty, setIsDirty] = React.useState(false)

  const resolvedCurrent = React.useMemo(
    () =>
      resolveEffectiveCustomization(
        editingTemplate,
        customizationMap as AuthLoginCustomizationMap
      ),
    [editingTemplate, customizationMap]
  )

  const updateCurrentTemplate = React.useCallback(
    (
      updater: (
        current: ReturnType<typeof resolveEffectiveCustomization>
      ) => LoginTemplateCustomization
    ) => {
      setCustomizationMap((prev) => {
        const effective = resolveEffectiveCustomization(
          editingTemplate,
          prev as AuthLoginCustomizationMap
        )
        const nextEntry = updater(effective)
        return {
          ...prev,
          [editingTemplate]: nextEntry,
        }
      })
      setIsDirty(true)
      setSaveFeedback(null)
    },
    [editingTemplate]
  )

  const handleReorderBlocks = React.useCallback(
    (nextOrder: LoginBlockId[]) => {
      updateCurrentTemplate((current) => ({
        ...current,
        blockOrder: nextOrder,
      }))
    },
    [updateCurrentTemplate]
  )

  const handleToggleBlockVisibility = React.useCallback(
    (blockId: LoginBlockId) => {
      updateCurrentTemplate((current) => {
        const isCurrentlyHidden = current.hiddenBlocks.includes(blockId)
        if (!isCurrentlyHidden && AUTH_METHOD_IDS.includes(blockId)) {
          const remainingVisibleAuth = AUTH_METHOD_IDS.filter(
            (id) => id !== blockId && !current.hiddenBlocks.includes(id)
          ).length
          if (remainingVisibleAuth === 0) {
            return current
          }
        }
        const nextHidden = isCurrentlyHidden
          ? current.hiddenBlocks.filter((id) => id !== blockId)
          : [...current.hiddenBlocks, blockId]
        const nextOrder = current.blockOrder.includes(blockId)
          ? current.blockOrder
          : [blockId, ...current.blockOrder]
        return {
          ...current,
          blockOrder: nextOrder,
          hiddenBlocks: nextHidden,
        }
      })
    },
    [updateCurrentTemplate]
  )

  const handleReorderShowcase = React.useCallback(
    (nextOrder: ShowcaseBlockId[]) => {
      updateCurrentTemplate((current) => ({
        ...current,
        showcaseOrder: nextOrder,
      }))
    },
    [updateCurrentTemplate]
  )

  const handleToggleShowcaseVisibility = React.useCallback(
    (tileId: ShowcaseBlockId) => {
      updateCurrentTemplate((current) => {
        const isHidden = current.hiddenShowcaseBlocks.includes(tileId)
        const nextHidden = isHidden
          ? current.hiddenShowcaseBlocks.filter((id) => id !== tileId)
          : [...current.hiddenShowcaseBlocks, tileId]
        const nextOrder = current.showcaseOrder.includes(tileId)
          ? current.showcaseOrder
          : [...current.showcaseOrder, tileId]
        return {
          ...current,
          showcaseOrder: nextOrder,
          hiddenShowcaseBlocks: nextHidden,
        }
      })
    },
    [updateCurrentTemplate]
  )

  const updateActiveStyle = React.useCallback(
    (patch: Partial<LoginTemplateStyleConfig>) => {
      updateCurrentTemplate((current) => ({
        ...current,
        style: {
          ...current.style,
          ...patch,
        },
      }))
    },
    [updateCurrentTemplate]
  )

  const handleResetTemplate = () => {
    setCustomizationMap((prev) => {
      const next = { ...prev }
      delete next[editingTemplate]
      return next
    })
    setSelectedBlockId(null)
    setIsDirty(true)
    setSaveFeedback(null)
  }

  const handleSelectBlockFromCanvas = React.useCallback(
    (blockId: LoginBlockId) => {
      setSelectedBlockId(blockId)
      if (
        blockId === "announcement" ||
        blockId === "brand-header" ||
        blockId === "legal-footer"
      ) {
        setInspectorTab("blocks")
      }
    },
    []
  )

  const handleSavePublish = async () => {
    setIsSaving(true)
    setSaveFeedback(null)
    try {
      const sanitizedMap = sanitizeCustomizationMapForSave(customizationMap)
      const res = await updateLoginCustomizationAction({
        loginTemplate: activeTemplate,
        loginCustomization: sanitizedMap,
      })

      if (res.success && res.data) {
        updateBranding(res.data)
        setCustomizationMap(
          (res.data.loginCustomization as LoginCustomizationMap | null) ??
            sanitizedMap ??
            {}
        )
        setIsDirty(false)
        setSaveFeedback({
          type: "success",
          message: "Saved & published to /login.",
        })
        router.refresh()
      } else {
        setSaveFeedback({
          type: "error",
          message: res.message || "Failed to publish customization.",
        })
      }
    } catch {
      setSaveFeedback({
        type: "error",
        message: "Unexpected error while saving login customization.",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const editorMode: LoginEditorModeProps = React.useMemo(
    () => ({
      enabled: true,
      selectedBlockId,
      onSelectBlock: handleSelectBlockFromCanvas,
      onReorderBlocks: handleReorderBlocks,
      onToggleBlock: handleToggleBlockVisibility,
      onReorderShowcase: handleReorderShowcase,
      onMoveCard: (cardX, cardY) => updateActiveStyle({ cardX, cardY }),
    }),
    [
      selectedBlockId,
      handleSelectBlockFromCanvas,
      handleReorderBlocks,
      handleToggleBlockVisibility,
      handleReorderShowcase,
      updateActiveStyle,
    ]
  )

  const effectiveAuthMethods: PublicAuthMethods = simulateAuth
    ? SIMULATED_AUTH_METHODS
    : (authMethods ?? {
        passkeyEnabled: false,
        magicLinkEnabled: false,
        emailOtpEnabled: false,
        smsOtpEnabled: false,
      })

  const effectiveOAuthProviders: PublicOAuthProvider[] =
    simulateAuth && oauthProviders.length === 0
      ? SIMULATED_OAUTH_PROVIDERS
      : oauthProviders

  const editingTemplateMeta =
    LOGIN_TEMPLATES.find((t) => t.id === editingTemplate) ?? LOGIN_TEMPLATES[0]
  const hasOverridesOnEditing = hasCustomTemplateOverrides(
    editingTemplate,
    customizationMap as AuthLoginCustomizationMap
  )

  return (
    <div className="-m-6 flex min-h-[calc(100svh-var(--header-height))] flex-col bg-background">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-card px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/settings/content"
            className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-background px-2.5 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground hover:border-border transition-colors"
          >
            <RiArrowLeftLine className="size-3.5" />
            <span>Back</span>
          </Link>

          <div className="flex items-center gap-2">
            <Select
              value={editingTemplate}
              onValueChange={(val) => {
                if (val) {
                  setEditingTemplate(val as LoginTemplateId)
                  setSelectedBlockId(null)
                }
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-[210px] font-mono text-xs bg-background"
              >
                <SelectValue>
                  {editingTemplateMeta.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {LOGIN_TEMPLATES.map((tpl) => {
                  const hasCustom = hasCustomTemplateOverrides(
                    tpl.id,
                    customizationMap as AuthLoginCustomizationMap
                  )
                  return (
                    <SelectItem
                      key={tpl.id}
                      value={tpl.id}
                      className="font-mono text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <span>{tpl.name}</span>
                        {tpl.id === activeTemplate && (
                          <Badge
                            variant="default"
                            className="text-[9px] px-1 py-0 h-3.5"
                          >
                            Live
                          </Badge>
                        )}
                        {hasCustom && (
                          <span
                            title="Has custom overrides"
                            className="size-1.5 rounded-full bg-emerald-500"
                          />
                        )}
                      </span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>

            {editingTemplate === activeTemplate ? (
              <Badge
                variant="outline"
                className="font-mono text-[10px] border-primary/40 bg-primary/10 text-primary"
              >
                Active on /login
              </Badge>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 font-mono text-[11px]"
                onClick={() => {
                  setActiveTemplate(editingTemplate)
                  setIsDirty(true)
                  setSaveFeedback(null)
                }}
              >
                Set Active
              </Button>
            )}
          </div>
        </div>

        {/* Viewport, Theme, Simulation & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Viewport Switcher */}
          <div className="inline-flex items-center rounded-none border border-border/60 bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              aria-label="Desktop viewport"
              title="Desktop"
              className={cn(
                "rounded-none px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer flex items-center gap-1",
                viewport === "desktop"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <RiComputerLine className="size-3.5" />
              <span className="hidden xl:inline">Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport("tablet")}
              aria-label="Tablet viewport (768px)"
              title="Tablet (768px)"
              className={cn(
                "rounded-none px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer flex items-center gap-1",
                viewport === "tablet"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <RiTabletLine className="size-3.5" />
              <span className="hidden xl:inline">768px</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              aria-label="Mobile viewport (390px)"
              title="Mobile (390px)"
              className={cn(
                "rounded-none px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer flex items-center gap-1",
                viewport === "mobile"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <RiSmartphoneLine className="size-3.5" />
              <span className="hidden xl:inline">390px</span>
            </button>
          </div>

          {/* Canvas Light/Dark Toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5 font-mono text-[11px] gap-1.5"
            onClick={() =>
              setCanvasTheme((prev) => (prev === "dark" ? "light" : "dark"))
            }
          >
            {canvasTheme === "dark" ? (
              <>
                <RiMoonLine className="size-3.5 text-primary" />
                <span>Dark</span>
              </>
            ) : (
              <>
                <RiSunLine className="size-3.5 text-amber-500" />
                <span>Light</span>
              </>
            )}
          </Button>

          {/* Simulate Auth Methods Toggle */}
          <div className="flex items-center gap-2 rounded-none border border-border/60 bg-background px-2.5 py-1">
            <span className="font-mono text-[11px] text-muted-foreground">
              Simulate Auth
            </span>
            <Switch
              size="sm"
              aria-label="Simulate auth methods in preview"
              checked={simulateAuth}
              onCheckedChange={(checked) => setSimulateAuth(Boolean(checked))}
            />
          </div>

          <a
            href={`/login?template=${editingTemplate}&preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-none border border-border/60 bg-background px-2.5 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <span>Open Tab</span>
            <RiExternalLinkLine className="size-3" />
          </a>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasOverridesOnEditing || isSaving}
            onClick={handleResetTemplate}
            className="h-8 px-2.5 font-mono text-[11px] gap-1"
          >
            <RiRestartLine className="size-3.5" />
            <span>Reset</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={handleSavePublish}
            className="h-8 px-3 font-mono text-xs gap-1.5"
          >
            {isSaving ? (
              <>
                <RiLoader4Line className="size-3.5 animate-spin" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <RiSaveLine className="size-3.5" />
                <span>
                  {isDirty ? "Save & Publish *" : "Save & Publish"}
                </span>
              </>
            )}
          </Button>
        </div>
      </header>

      {saveFeedback && (
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-b px-4 py-2 font-mono text-xs",
            saveFeedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          )}
        >
          <span className="flex items-center gap-2">
            {saveFeedback.type === "success" ? (
              <RiCheckLine className="size-4 shrink-0" />
            ) : (
              <RiAlertLine className="size-4 shrink-0" />
            )}
            <span>{saveFeedback.message}</span>
          </span>
          <a
            href={`/login?template=${activeTemplate}&preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline hover:opacity-80"
          >
            <span>View /login</span>
            <RiExternalLinkLine className="size-3" />
          </a>
        </div>
      )}

      {/* Main Split Workspace: Left Inspector (~360px) + Right Live Canvas */}
      <div className="flex flex-1 flex-col lg:flex-row min-h-0">
        {/* Left Inspector */}
        <aside className="w-full lg:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-border/60 bg-card flex flex-col">
          <div className="border-b border-border/50 px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <h1 className="font-heading text-sm font-bold text-foreground">
                {editingTemplateMeta.name}
              </h1>
              <p className="font-mono text-[10px] text-muted-foreground">
                Drag blocks on canvas or sidebar to customize
              </p>
            </div>
            {selectedBlockId && (
              <Badge
                variant="secondary"
                className="font-mono text-[10px] shrink-0"
              >
                {BLOCK_CATALOG_ITEMS[selectedBlockId]?.label ?? selectedBlockId}
              </Badge>
            )}
          </div>

          <Tabs
            value={inspectorTab}
            onValueChange={(v) => setInspectorTab(v as InspectorTab)}
            className="flex flex-1 flex-col min-h-0"
          >
            <div className="px-4 pt-3">
              <TabsList className="w-full grid grid-cols-3 rounded-none">
                <TabsTrigger
                  value="blocks"
                  className="font-mono text-[11px] rounded-none gap-1.5"
                >
                  <RiDraggable className="size-3.5" />
                  <span>Blocks</span>
                </TabsTrigger>
                <TabsTrigger
                  value="style"
                  className="font-mono text-[11px] rounded-none gap-1.5"
                >
                  <RiPaletteLine className="size-3.5" />
                  <span>Style</span>
                </TabsTrigger>
                <TabsTrigger
                  value="copy"
                  className="font-mono text-[11px] rounded-none gap-1.5"
                >
                  <RiText className="size-3.5" />
                  <span>Text &amp; Copy</span>
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <TabsContent value="blocks" className="mt-0">
                <CustomizerBlocksTab
                  templateId={editingTemplate}
                  blockOrder={resolvedCurrent.blockOrder}
                  hiddenBlocks={resolvedCurrent.hiddenBlocks}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={setSelectedBlockId}
                  onReorderBlocks={handleReorderBlocks}
                  onToggleBlockVisibility={handleToggleBlockVisibility}
                  showcaseOrder={resolvedCurrent.showcaseOrder}
                  hiddenShowcaseBlocks={resolvedCurrent.hiddenShowcaseBlocks}
                  splitDirection={resolvedCurrent.splitDirection}
                  onChangeSplitDirection={(splitDirection) =>
                    updateCurrentTemplate((current) => ({
                      ...current,
                      splitDirection,
                    }))
                  }
                  onReorderShowcase={handleReorderShowcase}
                  onToggleShowcaseVisibility={handleToggleShowcaseVisibility}
                />
              </TabsContent>

              <TabsContent value="style" className="mt-0">
                <CustomizerStyleTab
                  style={resolvedCurrent.style}
                  onChange={updateActiveStyle}
                />
              </TabsContent>

              <TabsContent value="copy" className="mt-0">
                <CustomizerCopyTab
                  copy={resolvedCurrent.copy}
                  onChange={(patch) =>
                    updateCurrentTemplate((current) => ({
                      ...current,
                      copy: {
                        ...current.copy,
                        ...patch,
                      },
                    }))
                  }
                />
              </TabsContent>
            </div>
          </Tabs>
        </aside>

        {/* Right Live Interactive Canvas */}
        <main className="flex-1 overflow-auto bg-muted/30 p-4 sm:p-6 flex flex-col items-center">
          <div
            className={cn(
              "w-full transition-all duration-200 rounded-none border border-border/80 shadow-none overflow-hidden flex flex-col",
              viewport === "desktop" && "max-w-full",
              viewport === "tablet" && "max-w-[768px]",
              viewport === "mobile" && "max-w-[390px]"
            )}
          >
            {/* Browser Mockup Chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-card px-3 py-2">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-none bg-rose-500/70" />
                <span className="size-2.5 rounded-none bg-amber-500/70" />
                <span className="size-2.5 rounded-none bg-emerald-500/70" />
              </div>
              <div className="flex-1 max-w-md truncate rounded-none bg-muted/60 px-2.5 py-0.5 text-center font-mono text-[10px] text-muted-foreground">
                /login?template={editingTemplate}
              </div>
              <Badge
                variant="outline"
                className="font-mono text-[9px] px-1.5 py-0 h-4"
              >
                {viewport}
              </Badge>
            </div>

            {/* Scoped Theme Canvas */}
            <div
              className={cn(
                "min-h-[680px] w-full overflow-x-hidden",
                canvasTheme === "dark"
                  ? "dark bg-background text-foreground"
                  : "light bg-background text-foreground"
              )}
            >
              <React.Suspense
                fallback={
                  <div className="flex min-h-[680px] items-center justify-center font-mono text-xs text-muted-foreground">
                    Loading live canvas...
                  </div>
                }
              >
                <LoginForm
                  template={editingTemplate}
                  customizationOverride={
                    resolvedCurrent as AuthLoginTemplateCustomization
                  }
                  editorMode={editorMode}
                  branding={mergedBranding}
                  oauthProviders={effectiveOAuthProviders}
                  oauthBaseUrl={oauthBaseUrl}
                  oauthWebUrl={oauthWebUrl}
                  authMethods={effectiveAuthMethods}
                />
              </React.Suspense>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

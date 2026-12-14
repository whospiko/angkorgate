"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowUpLine,
  RiDraggable,
  RiEyeLine,
  RiEyeOffLine,
  RiLayoutLeftLine,
  RiLayoutRightLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import type {
  LoginCustomizationBlockId,
  LoginShowcaseBlockId,
  LoginSplitDirection,
  LoginTemplateId,
} from "../../types/branding.types"

export interface BlockMeta {
  id: LoginCustomizationBlockId
  label: string
  description: string
  isAddon?: boolean
  isAuthMethod?: boolean
}

export const BLOCK_CATALOG_ITEMS: Record<LoginCustomizationBlockId, BlockMeta> = {
  "org-badge": {
    id: "org-badge",
    label: "Organization Badge",
    description: "Tenant / organization status pill at the top of the card.",
  },
  "brand-header": {
    id: "brand-header",
    label: "Brand Logo & Heading",
    description: "Application logo, headline, and subtitle copy.",
  },
  announcement: {
    id: "announcement",
    label: "Announcement Banner",
    description: "Optional notice banner for maintenance or rollout alerts.",
    isAddon: true,
  },
  "credentials-form": {
    id: "credentials-form",
    label: "Email & Password Form",
    description: "Primary username/email + password sign-in fields.",
    isAuthMethod: true,
  },
  "alternative-auth": {
    id: "alternative-auth",
    label: "Passkeys & Passwordless",
    description: "WebAuthn passkey, magic link, and OTP sign-in options.",
    isAuthMethod: true,
  },
  "oauth-providers": {
    id: "oauth-providers",
    label: "OAuth / Social Providers",
    description: "External SSO buttons (Google, GitHub, OIDC, etc.).",
    isAuthMethod: true,
  },
  "security-badges": {
    id: "security-badges",
    label: "Security Trust Badges",
    description: "Optional OIDC / Passkey / Zero-Trust assurance strip.",
    isAddon: true,
  },
  "legal-footer": {
    id: "legal-footer",
    label: "Legal & Support Footer",
    description: "Copyright notice, privacy/terms, and support links.",
  },
}

export interface ShowcaseBlockMeta {
  id: LoginShowcaseBlockId
  label: string
  description: string
}

export const SHOWCASE_CATALOG_ITEMS: Record<
  LoginShowcaseBlockId,
  ShowcaseBlockMeta
> = {
  "hero-headline": {
    id: "hero-headline",
    label: "Hero Headline",
    description: "Editorial identity title and positioning statement.",
  },
  "pipeline-card": {
    id: "pipeline-card",
    label: "OIDC Pipeline Visual",
    description: "Identity gateway handshake & protocol telemetry tile.",
  },
  "auth-factors": {
    id: "auth-factors",
    label: "Auth Factors Strip",
    description: "Highlights enabled MFA, passkeys, and passwordless flows.",
  },
  "trust-posture": {
    id: "trust-posture",
    label: "Trust Posture Card",
    description: "Zero-trust session & cryptographic security summary.",
  },
  "custom-feature": {
    id: "custom-feature",
    label: "Platform Capability Tile",
    description: "Tenant isolation & developer-ready IAM highlight.",
  },
}

const AUTH_METHOD_BLOCK_IDS: readonly LoginCustomizationBlockId[] = [
  "credentials-form",
  "alternative-auth",
  "oauth-providers",
]

function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list
  }
  const next = [...list]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

export interface CustomizerBlocksTabProps {
  templateId: LoginTemplateId
  blockOrder: LoginCustomizationBlockId[]
  hiddenBlocks: LoginCustomizationBlockId[]
  selectedBlockId: LoginCustomizationBlockId | null
  onSelectBlock: (id: LoginCustomizationBlockId) => void
  onReorderBlocks: (nextOrder: LoginCustomizationBlockId[]) => void
  onToggleBlockVisibility: (id: LoginCustomizationBlockId) => void
  showcaseOrder: LoginShowcaseBlockId[]
  hiddenShowcaseBlocks: LoginShowcaseBlockId[]
  splitDirection: LoginSplitDirection
  onChangeSplitDirection: (dir: LoginSplitDirection) => void
  onReorderShowcase: (nextOrder: LoginShowcaseBlockId[]) => void
  onToggleShowcaseVisibility: (id: LoginShowcaseBlockId) => void
}

export function CustomizerBlocksTab({
  templateId,
  blockOrder,
  hiddenBlocks,
  selectedBlockId,
  onSelectBlock,
  onReorderBlocks,
  onToggleBlockVisibility,
  showcaseOrder,
  hiddenShowcaseBlocks,
  splitDirection,
  onChangeSplitDirection,
  onReorderShowcase,
  onToggleShowcaseVisibility,
}: CustomizerBlocksTabProps) {
  const [draggingBlock, setDraggingBlock] =
    React.useState<LoginCustomizationBlockId | null>(null)
  const [dragOverBlock, setDragOverBlock] =
    React.useState<LoginCustomizationBlockId | null>(null)
  const [draggingShowcase, setDraggingShowcase] =
    React.useState<LoginShowcaseBlockId | null>(null)
  const [dragOverShowcase, setDragOverShowcase] =
    React.useState<LoginShowcaseBlockId | null>(null)
  const [guardNotice, setGuardNotice] = React.useState<string | null>(null)

  const supportsShowcase =
    templateId === "split-editorial" || templateId === "enterprise-bento"

  const visibleAuthMethodCount = AUTH_METHOD_BLOCK_IDS.filter(
    (id) => !hiddenBlocks.includes(id)
  ).length

  const handleToggleVisibility = (id: LoginCustomizationBlockId) => {
    const isCurrentlyHidden = hiddenBlocks.includes(id)
    if (
      !isCurrentlyHidden &&
      AUTH_METHOD_BLOCK_IDS.includes(id) &&
      visibleAuthMethodCount <= 1
    ) {
      setGuardNotice(
        "At least one authentication method block must remain visible so users can sign in."
      )
      return
    }
    setGuardNotice(null)
    onToggleBlockVisibility(id)
  }

  const extraAddons: LoginCustomizationBlockId[] = [
    "announcement",
    "security-badges",
  ]

  return (
    <div className="space-y-5">
      {/* Main Reorderable Block List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-heading text-xs font-semibold text-foreground">
              Page Blocks
            </h3>
            <p className="font-mono text-[11px] text-muted-foreground">
              Drag rows or use arrows to reorder. Click a block to inspect.
            </p>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {blockOrder.length - hiddenBlocks.length}/{blockOrder.length} Active
          </Badge>
        </div>

        {guardNotice && (
          <div className="rounded-none border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 font-mono text-[11px] text-amber-600 dark:text-amber-400">
            {guardNotice}
          </div>
        )}

        <div className="space-y-1.5">
          {blockOrder.map((blockId, index) => {
            const meta = BLOCK_CATALOG_ITEMS[blockId]
            if (!meta) return null
            const isHidden = hiddenBlocks.includes(blockId)
            const isSelected = selectedBlockId === blockId
            const isDragTarget =
              dragOverBlock === blockId && draggingBlock !== blockId

            return (
              <div
                key={blockId}
                draggable
                onDragStart={(e) => {
                  setDraggingBlock(blockId)
                  e.dataTransfer.effectAllowed = "move"
                  e.dataTransfer.setData("text/plain", blockId)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = "move"
                  if (dragOverBlock !== blockId) {
                    setDragOverBlock(blockId)
                  }
                }}
                onDragLeave={() => {
                  if (dragOverBlock === blockId) {
                    setDragOverBlock(null)
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  const sourceId =
                    draggingBlock ??
                    (e.dataTransfer.getData(
                      "text/plain"
                    ) as LoginCustomizationBlockId)
                  const fromIdx = blockOrder.indexOf(sourceId)
                  const toIdx = blockOrder.indexOf(blockId)
                  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
                    onReorderBlocks(reorderArray(blockOrder, fromIdx, toIdx))
                  }
                  setDraggingBlock(null)
                  setDragOverBlock(null)
                }}
                onDragEnd={() => {
                  setDraggingBlock(null)
                  setDragOverBlock(null)
                }}
                className={cn(
                  "group flex items-center gap-2 rounded-none border px-2 py-2 transition-all",
                  isSelected
                    ? "border-primary bg-primary/8 ring-1 ring-primary/30"
                    : "border-border/60 bg-card hover:border-border",
                  isHidden && "opacity-55 bg-muted/20",
                  isDragTarget && "border-primary border-dashed bg-primary/10"
                )}
              >
                <span
                  title="Drag to reorder"
                  className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing shrink-0"
                >
                  <RiDraggable className="size-4" />
                </span>

                <button
                  type="button"
                  onClick={() => onSelectBlock(blockId)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-medium text-foreground truncate">
                      {meta.label}
                    </span>
                    {meta.isAddon && (
                      <Badge
                        variant="secondary"
                        className="font-mono text-[9px] px-1 py-0 h-3.5 shrink-0"
                      >
                        Add-on
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground truncate">
                    {meta.description}
                  </p>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    disabled={index === 0}
                    aria-label={`Move ${meta.label} up`}
                    onClick={() =>
                      onReorderBlocks(reorderArray(blockOrder, index, index - 1))
                    }
                  >
                    <RiArrowUpLine className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    disabled={index === blockOrder.length - 1}
                    aria-label={`Move ${meta.label} down`}
                    onClick={() =>
                      onReorderBlocks(reorderArray(blockOrder, index, index + 1))
                    }
                  >
                    <RiArrowDownLine className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "size-6",
                      isHidden ? "text-muted-foreground" : "text-primary"
                    )}
                    aria-label={
                      isHidden ? `Show ${meta.label}` : `Hide ${meta.label}`
                    }
                    onClick={() => handleToggleVisibility(blockId)}
                  >
                    {isHidden ? (
                      <RiEyeOffLine className="size-3.5" />
                    ) : (
                      <RiEyeLine className="size-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Add / Toggle Extra Blocks */}
      <div className="space-y-2 border-t border-border/50 pt-4">
        <h3 className="font-heading text-xs font-semibold text-foreground">
          Add / Toggle Extra Blocks
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {extraAddons.map((addonId) => {
            const meta = BLOCK_CATALOG_ITEMS[addonId]
            const isVisible =
              blockOrder.includes(addonId) && !hiddenBlocks.includes(addonId)
            return (
              <div
                key={addonId}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-none border px-2.5 py-2",
                  isVisible
                    ? "border-primary/40 bg-primary/5"
                    : "border-border/60 bg-muted/20"
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-medium text-foreground">
                    <RiShieldCheckLine className="size-3.5 text-primary shrink-0" />
                    <span className="truncate">{meta.label}</span>
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground truncate">
                    {meta.description}
                  </p>
                </div>
                <Button
                  type="button"
                  variant={isVisible ? "secondary" : "outline"}
                  size="sm"
                  className="h-7 px-2 font-mono text-[11px] shrink-0 gap-1"
                  onClick={() => {
                    if (!blockOrder.includes(addonId)) {
                      onReorderBlocks([addonId, ...blockOrder])
                    }
                    if (hiddenBlocks.includes(addonId) || isVisible) {
                      handleToggleVisibility(addonId)
                    }
                    onSelectBlock(addonId)
                  }}
                >
                  {isVisible ? (
                    <>
                      <RiEyeOffLine className="size-3" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <RiAddLine className="size-3" />
                      <span>Enable</span>
                    </>
                  )}
                </Button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Showcase Layout & Tiles (split-editorial & enterprise-bento) */}
      {supportsShowcase && (
        <div className="space-y-3 border-t border-border/50 pt-4">
          <div className="space-y-1">
            <h3 className="font-heading text-xs font-semibold text-foreground">
              Showcase Panel &amp; Tiles
            </h3>
            <p className="font-mono text-[11px] text-muted-foreground">
              Flip split orientation or reorder showcase tiles for{" "}
              <code className="text-foreground">{templateId}</code>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeSplitDirection("showcase-left")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-none border px-2.5 py-2 font-mono text-[11px] transition-colors cursor-pointer",
                splitDirection === "showcase-left"
                  ? "border-primary bg-primary/10 text-primary font-semibold"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <RiLayoutLeftLine className="size-3.5" />
              <span>Showcase Left</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSplitDirection("showcase-right")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-none border px-2.5 py-2 font-mono text-[11px] transition-colors cursor-pointer",
                splitDirection === "showcase-right"
                  ? "border-primary bg-primary/10 text-primary font-semibold"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <RiLayoutRightLine className="size-3.5" />
              <span>Showcase Right</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {showcaseOrder.map((tileId, index) => {
              const tileMeta = SHOWCASE_CATALOG_ITEMS[tileId]
              if (!tileMeta) return null
              const isHidden = hiddenShowcaseBlocks.includes(tileId)
              const isDragTarget =
                dragOverShowcase === tileId && draggingShowcase !== tileId

              return (
                <div
                  key={tileId}
                  draggable
                  onDragStart={(e) => {
                    setDraggingShowcase(tileId)
                    e.dataTransfer.effectAllowed = "move"
                    e.dataTransfer.setData("text/plain", tileId)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragOverShowcase !== tileId) {
                      setDragOverShowcase(tileId)
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverShowcase === tileId) {
                      setDragOverShowcase(null)
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const sourceId =
                      draggingShowcase ??
                      (e.dataTransfer.getData(
                        "text/plain"
                      ) as LoginShowcaseBlockId)
                    const fromIdx = showcaseOrder.indexOf(sourceId)
                    const toIdx = showcaseOrder.indexOf(tileId)
                    if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
                      onReorderShowcase(
                        reorderArray(showcaseOrder, fromIdx, toIdx)
                      )
                    }
                    setDraggingShowcase(null)
                    setDragOverShowcase(null)
                  }}
                  onDragEnd={() => {
                    setDraggingShowcase(null)
                    setDragOverShowcase(null)
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-none border px-2 py-1.5 transition-all",
                    isHidden
                      ? "border-border/50 bg-muted/20 opacity-55"
                      : "border-border/60 bg-card",
                    isDragTarget && "border-primary border-dashed bg-primary/10"
                  )}
                >
                  <RiDraggable className="size-3.5 shrink-0 cursor-grab text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-[11px] font-medium text-foreground block truncate">
                      {tileMeta.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      disabled={index === 0}
                      aria-label={`Move ${tileMeta.label} up`}
                      onClick={() =>
                        onReorderShowcase(
                          reorderArray(showcaseOrder, index, index - 1)
                        )
                      }
                    >
                      <RiArrowUpLine className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      disabled={index === showcaseOrder.length - 1}
                      aria-label={`Move ${tileMeta.label} down`}
                      onClick={() =>
                        onReorderShowcase(
                          reorderArray(showcaseOrder, index, index + 1)
                        )
                      }
                    >
                      <RiArrowDownLine className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "size-6",
                        isHidden ? "text-muted-foreground" : "text-primary"
                      )}
                      aria-label={
                        isHidden
                          ? `Show ${tileMeta.label}`
                          : `Hide ${tileMeta.label}`
                      }
                      onClick={() => onToggleShowcaseVisibility(tileId)}
                    >
                      {isHidden ? (
                        <RiEyeOffLine className="size-3" />
                      ) : (
                        <RiEyeLine className="size-3" />
                      )}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

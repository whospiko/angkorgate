"use client"

import { useState } from "react"
import { cn } from "cn"
import {
  RiArrowDownLine,
  RiArrowUpLine,
  RiDraggable,
  RiEyeOffLine,
} from "@remixicon/react"
import type {
  LoginBlockId,
  ShowcaseBlockId,
} from "../../types/login-customization"

export interface LoginEditorModeProps {
  enabled: boolean
  selectedBlockId?: LoginBlockId | null
  onSelectBlock?: (id: LoginBlockId) => void
  onReorderBlocks?: (nextOrder: LoginBlockId[]) => void
  onToggleBlock?: (id: LoginBlockId) => void
  onReorderShowcase?: (nextOrder: ShowcaseBlockId[]) => void
  onMoveCard?: (cardX: number, cardY: number) => void
}

function reorderList<T extends string>(
  order: readonly T[],
  draggedId: T,
  targetId: T,
  position: "before" | "after"
): T[] {
  const withoutDragged = order.filter((item) => item !== draggedId)
  const targetIndex = withoutDragged.indexOf(targetId)
  if (targetIndex === -1) return [...order]
  const insertAt = position === "after" ? targetIndex + 1 : targetIndex
  withoutDragged.splice(insertAt, 0, draggedId)
  return withoutDragged
}

interface DraggableItemProps<TId extends string> {
  id: TId
  label: string
  order: readonly TId[]
  mimeType: string
  enabled: boolean
  isSelected?: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onSelect?: (id: TId) => void
  onReorder?: (nextOrder: TId[]) => void
  onToggleHide?: (id: TId) => void
  darkSurface?: boolean
  children: React.ReactNode
}

function DraggableCanvasItem<TId extends string>({
  id,
  label,
  order,
  mimeType,
  enabled,
  isSelected = false,
  canMoveUp,
  canMoveDown,
  onSelect,
  onReorder,
  onToggleHide,
  darkSurface = false,
  children,
}: DraggableItemProps<TId>) {
  const [dropPosition, setDropPosition] = useState<"before" | "after" | null>(
    null
  )
  const [isDragging, setIsDragging] = useState(false)

  if (!enabled) {
    return <>{children}</>
  }

  const moveBy = (delta: -1 | 1) => {
    if (!onReorder) return
    const idx = order.indexOf(id)
    const targetIdx = idx + delta
    if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return
    const copy = [...order]
    const [removed] = copy.splice(idx, 1)
    copy.splice(targetIdx, 0, removed)
    onReorder(copy)
  }

  return (
    <div
      draggable
      data-editor-block={id}
      onDragStart={(e) => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData(mimeType, id)
        e.dataTransfer.setData("text/plain", id)
        setIsDragging(true)
      }}
      onDragEnd={() => {
        setIsDragging(false)
        setDropPosition(null)
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(mimeType)) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = "move"
        const rect = e.currentTarget.getBoundingClientRect()
        const midpoint = rect.top + rect.height / 2
        setDropPosition(e.clientY < midpoint ? "before" : "after")
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDropPosition(null)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const draggedId = e.dataTransfer.getData(mimeType) as TId
        const pos = dropPosition || "before"
        setDropPosition(null)
        if (!draggedId || draggedId === id || !onReorder) return
        if (!order.includes(draggedId)) return
        onReorder(reorderList(order, draggedId, id, pos))
      }}
      onClick={(e) => {
        e.stopPropagation()
        onSelect?.(id)
      }}
      onClickCapture={(e) => {
        // Prevent anchor links or submit buttons inside the live canvas from navigating away
        const target = e.target as HTMLElement | null
        if (target?.closest("[data-editor-control]")) return
        if (target?.closest("a, button")) {
          e.preventDefault()
        }
      }}
      className={cn(
        "group/editor relative cursor-grab rounded-xl transition-all active:cursor-grabbing",
        isDragging && "opacity-45 scale-[0.99]",
        isSelected
          ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
          : darkSurface
            ? "hover:ring-1 hover:ring-white/35"
            : "hover:ring-1 hover:ring-primary/50"
      )}
    >
      {dropPosition === "before" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 inset-x-0 z-30 h-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
        />
      )}
      {dropPosition === "after" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1.5 inset-x-0 z-30 h-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
        />
      )}

      {/* Floating WordPress-style Block Action Bar */}
      <div
        data-editor-control="true"
        className={cn(
          "absolute -top-3 right-1.5 z-20 flex items-center gap-0.5 rounded-full border border-border bg-card/95 px-1.5 py-0.5 font-mono text-[10px] text-foreground shadow-md backdrop-blur-sm transition-opacity",
          isSelected
            ? "opacity-100"
            : "opacity-0 group-hover/editor:opacity-100"
        )}
      >
        <span className="inline-flex items-center gap-1 pr-1 text-muted-foreground">
          <RiDraggable className="size-3 text-primary" />
          <span className="font-medium text-foreground">{label}</span>
        </span>
        {onReorder && (
          <>
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={(e) => {
                e.stopPropagation()
                moveBy(-1)
              }}
              aria-label={`Move ${label} up`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <RiArrowUpLine className="size-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={(e) => {
                e.stopPropagation()
                moveBy(1)
              }}
              aria-label={`Move ${label} down`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <RiArrowDownLine className="size-3" />
            </button>
          </>
        )}
        {onToggleHide && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleHide(id)
            }}
            aria-label={`Hide ${label}`}
            className="rounded-full p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
          >
            <RiEyeOffLine className="size-3" />
          </button>
        )}
      </div>

      {/* Block content: disable direct input focus while in drag-and-drop mode */}
      <div className={cn(enabled && "select-none [&_input]:pointer-events-none")}>
        {children}
      </div>
    </div>
  )
}

export function DraggableLoginBlock({
  id,
  label,
  order,
  editorMode,
  children,
}: {
  id: LoginBlockId
  label: string
  order: readonly LoginBlockId[]
  editorMode?: LoginEditorModeProps
  children: React.ReactNode
}) {
  const index = order.indexOf(id)
  return (
    <DraggableCanvasItem
      id={id}
      label={label}
      order={order}
      mimeType="application/x-angkorgate-login-block"
      enabled={Boolean(editorMode?.enabled)}
      isSelected={editorMode?.selectedBlockId === id}
      canMoveUp={index > 0}
      canMoveDown={index >= 0 && index < order.length - 1}
      onSelect={editorMode?.onSelectBlock}
      onReorder={editorMode?.onReorderBlocks}
      onToggleHide={editorMode?.onToggleBlock}
    >
      {children}
    </DraggableCanvasItem>
  )
}

export function DraggableShowcaseBlock({
  id,
  label,
  order,
  editorMode,
  darkSurface = false,
  children,
}: {
  id: ShowcaseBlockId
  label: string
  order: readonly ShowcaseBlockId[]
  editorMode?: LoginEditorModeProps
  darkSurface?: boolean
  children: React.ReactNode
}) {
  const index = order.indexOf(id)
  return (
    <DraggableCanvasItem
      id={id}
      label={label}
      order={order}
      mimeType="application/x-angkorgate-showcase-block"
      enabled={Boolean(editorMode?.enabled && editorMode?.onReorderShowcase)}
      canMoveUp={index > 0}
      canMoveDown={index >= 0 && index < order.length - 1}
      onReorder={editorMode?.onReorderShowcase}
      darkSurface={darkSurface}
    >
      {children}
    </DraggableCanvasItem>
  )
}

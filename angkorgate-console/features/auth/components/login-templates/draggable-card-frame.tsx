"use client"

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { cn } from "cn"
import { RiDragMove2Line } from "@remixicon/react"
import type { LoginEditorModeProps } from "./editor-block-wrapper"

export interface DraggableCardFrameProps {
  cardX: number
  cardY: number
  editorMode?: LoginEditorModeProps
  cardClassName?: string
  className?: string
  children: React.ReactNode
}

function clampAxis(value: number): number {
  if (!Number.isFinite(value)) return 50
  return Math.min(100, Math.max(0, value))
}

function snapAxisWithMagnet(raw: number): number {
  const clamped = Math.min(100, Math.max(0, raw))
  if (Math.abs(clamped - 50) <= 2.5) {
    return 50
  }
  return Math.round(clamped)
}

export function DraggableCardFrame({
  cardX,
  cardY,
  editorMode,
  cardClassName,
  className,
  children,
}: DraggableCardFrameProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const onMoveCardRef = useRef(editorMode?.onMoveCard)

  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    onMoveCardRef.current = editorMode?.onMoveCard
  }, [editorMode?.onMoveCard])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
    }
  }, [])

  const safeX = clampAxis(cardX)
  const safeY = clampAxis(cardY)
  const displayX = Math.round(safeX)
  const displayY = Math.round(safeY)
  const canDrag = Boolean(editorMode?.enabled && editorMode?.onMoveCard)

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canDrag) return
    if (e.pointerType === "mouse" && e.button !== 0) return

    const target = e.target as HTMLElement | null
    if (target?.closest("[data-center-btn]")) return

    const canvasEl = canvasRef.current
    const cardEl = cardRef.current
    if (!canvasEl || !cardEl) return

    e.preventDefault()
    e.stopPropagation()

    dragCleanupRef.current?.()

    const canvasRect = canvasEl.getBoundingClientRect()
    const cardRect = cardEl.getBoundingClientRect()
    const travelX = canvasRect.width - cardRect.width
    const travelY = canvasRect.height - cardRect.height

    const startClientX = e.clientX
    const startClientY = e.clientY
    const startX = safeX
    const startY = safeY
    let lastEmittedX = Math.round(startX)
    let lastEmittedY = Math.round(startY)

    setIsDragging(true)

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startClientX
      const dy = moveEvent.clientY - startClientY

      const nextX =
        travelX > 1
          ? snapAxisWithMagnet(startX + (dx / travelX) * 100)
          : Math.round(startX)

      const nextY =
        travelY > 1
          ? snapAxisWithMagnet(startY + (dy / travelY) * 100)
          : Math.round(startY)

      if (nextX !== lastEmittedX || nextY !== lastEmittedY) {
        lastEmittedX = nextX
        lastEmittedY = nextY
        onMoveCardRef.current?.(nextX, nextY)
      }
    }

    const stopDrag = () => {
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", stopDrag)
      window.removeEventListener("pointercancel", stopDrag)
      dragCleanupRef.current = null
      setIsDragging(false)
    }

    dragCleanupRef.current = stopDrag
    window.addEventListener("pointermove", handlePointerMove)
    window.addEventListener("pointerup", stopDrag)
    window.addEventListener("pointercancel", stopDrag)
  }

  return (
    <div
      ref={canvasRef}
      className={cn(
        "relative flex w-full flex-1 flex-col",
        isDragging && "select-none",
        className
      )}
    >
      {/* Magnetic Center Guide Lines (shown while dragging) */}
      {isDragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20"
        >
          <div
            className={cn(
              "absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed transition-opacity",
              displayX === 50
                ? "border-primary opacity-95"
                : "border-primary/45 opacity-70"
            )}
          />
          <div
            className={cn(
              "absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-dashed transition-opacity",
              displayY === 50
                ? "border-primary opacity-95"
                : "border-primary/45 opacity-70"
            )}
          />
        </div>
      )}

      {/* Top Vertical Spacer */}
      <div
        aria-hidden="true"
        style={{ "--card-y-top": String(safeY) } as CSSProperties}
        className="min-h-0 flex-1 md:[flex-grow:var(--card-y-top)]"
      />

      {/* Horizontal Positioning Row */}
      <div className="flex w-full min-w-0 items-stretch">
        {/* Left Horizontal Spacer */}
        <div
          aria-hidden="true"
          style={{ "--card-x-left": String(safeX) } as CSSProperties}
          className="min-w-0 flex-1 md:[flex-grow:var(--card-x-left)]"
        />

        {/* Card Wrapper */}
        <div
          ref={cardRef}
          className={cn("relative z-10 w-full min-w-0 shrink-0", cardClassName)}
        >
          {canDrag && (
            <div
              data-card-drag-handle="true"
              data-editor-control="true"
              onPointerDown={handlePointerDown}
              className={cn(
                "absolute -top-9 left-1/2 z-30 flex -translate-x-1/2 touch-none select-none items-center gap-1.5 whitespace-nowrap rounded-full border bg-card/95 px-2.5 py-1 font-mono text-[10px] text-foreground shadow-md backdrop-blur-sm transition-colors",
                isDragging
                  ? "cursor-grabbing border-primary ring-2 ring-primary/30"
                  : "cursor-grab border-border hover:border-primary/60"
              )}
            >
              <RiDragMove2Line className="size-3.5 shrink-0 text-primary" />
              <span className="font-medium">Move Card</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] tabular-nums text-muted-foreground">
                {displayX}% · {displayY}%
              </span>
              {(displayX !== 50 || displayY !== 50) && (
                <button
                  type="button"
                  data-center-btn="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    editorMode?.onMoveCard?.(50, 50)
                  }}
                  className="cursor-pointer rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  Center
                </button>
              )}
            </div>
          )}

          {children}
        </div>

        {/* Right Horizontal Spacer */}
        <div
          aria-hidden="true"
          style={{ "--card-x-right": String(100 - safeX) } as CSSProperties}
          className="min-w-0 flex-1 md:[flex-grow:var(--card-x-right)]"
        />
      </div>

      {/* Bottom Vertical Spacer */}
      <div
        aria-hidden="true"
        style={{ "--card-y-bottom": String(100 - safeY) } as CSSProperties}
        className="min-h-0 flex-1 md:[flex-grow:var(--card-y-bottom)]"
      />
    </div>
  )
}

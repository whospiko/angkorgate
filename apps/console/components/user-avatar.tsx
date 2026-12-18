"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { getUserInitials, resolveUserAvatarUrl } from "@/lib/avatar"

interface UserAvatarProps {
  src?: string | null
  fallbackSeed?: string | null
  name?: string | null
  email?: string | null
  size?: "sm" | "default" | "lg"
  className?: string
  fallbackClassName?: string
}

export function UserAvatar({
  src,
  fallbackSeed,
  name,
  email,
  size = "default",
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const resolvedSrc = resolveUserAvatarUrl(src, fallbackSeed)
  const displayName = name || email || "AngkorGate User"
  const initials = getUserInitials(name, email)

  return (
    <Avatar size={size} className={className}>
      {resolvedSrc ? (
        <AvatarImage
          src={resolvedSrc}
          alt={displayName}
          keepMounted
          className="data-[loading]:hidden data-[error]:hidden"
        />
      ) : null}
      <AvatarFallback className={fallbackClassName || "font-mono text-[10px]"}>
        {initials}
      </AvatarFallback>
    </Avatar>
  )
}

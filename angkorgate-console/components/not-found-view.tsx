"use client"

import { Suspense } from "react"
import { NotFoundExperience, type NotFoundExperienceProps } from "@/features/auth"

export type NotFoundViewProps = NotFoundExperienceProps

export function NotFoundView(props: NotFoundViewProps) {
  return (
    <Suspense fallback={null}>
      <NotFoundExperience {...props} />
    </Suspense>
  )
}

"use client"

import * as React from "react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type {
  LoginAnnouncementTone,
  LoginTemplateCopyConfig,
} from "../../types/branding.types"

const ANNOUNCEMENT_TONES: Array<{
  value: LoginAnnouncementTone
  label: string
}> = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "success", label: "Success" },
]

export interface CustomizerCopyTabProps {
  copy: Required<LoginTemplateCopyConfig>
  onChange: (patch: Partial<LoginTemplateCopyConfig>) => void
}

export function CustomizerCopyTab({ copy, onChange }: CustomizerCopyTabProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="customHeading" className="font-mono text-xs">
          Custom Headline
        </Label>
        <Input
          id="customHeading"
          type="text"
          maxLength={120}
          value={copy.customHeading ?? ""}
          onChange={(e) =>
            onChange({ customHeading: e.target.value || null })
          }
          placeholder="e.g. Sign in to Acme Identity"
          className="font-mono text-xs"
        />
        <p className="font-mono text-[10px] text-muted-foreground">
          Leave blank to use the default brand heading.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="customSubheading" className="font-mono text-xs">
          Custom Subheading
        </Label>
        <Textarea
          id="customSubheading"
          rows={2}
          maxLength={240}
          value={copy.customSubheading ?? ""}
          onChange={(e) =>
            onChange({ customSubheading: e.target.value || null })
          }
          placeholder="e.g. Single sign-on for engineering and internal teams"
          className="font-mono text-xs resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="submitLabel" className="font-mono text-xs">
          Submit Button Label
        </Label>
        <Input
          id="submitLabel"
          type="text"
          maxLength={60}
          value={copy.submitLabel ?? ""}
          onChange={(e) => onChange({ submitLabel: e.target.value || null })}
          placeholder="Sign In"
          className="font-mono text-xs"
        />
      </div>

      <div className="space-y-2 border-t border-border/50 pt-4">
        <Label htmlFor="announcementText" className="font-mono text-xs">
          Announcement Banner Text
        </Label>
        <Textarea
          id="announcementText"
          rows={2}
          maxLength={280}
          value={copy.announcementText ?? ""}
          onChange={(e) =>
            onChange({ announcementText: e.target.value || null })
          }
          placeholder="e.g. Hardware passkeys are now available for all workspace members."
          className="font-mono text-xs resize-none"
        />

        <div className="space-y-1.5">
          <Label className="font-mono text-[11px] text-muted-foreground">
            Announcement Tone
          </Label>
          <div className="grid grid-cols-3 gap-1.5">
            {ANNOUNCEMENT_TONES.map((tone) => {
              const active = copy.announcementTone === tone.value
              return (
                <button
                  key={tone.value}
                  type="button"
                  onClick={() => onChange({ announcementTone: tone.value })}
                  className={cn(
                    "rounded-none border px-2 py-1.5 font-mono text-[11px] transition-colors cursor-pointer",
                    active
                      ? "border-primary bg-primary/12 text-primary font-semibold"
                      : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tone.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-border/50 pt-4">
        <Label htmlFor="customFooterText" className="font-mono text-xs">
          Custom Footer Text
        </Label>
        <Input
          id="customFooterText"
          type="text"
          maxLength={240}
          value={copy.customFooterText ?? ""}
          onChange={(e) =>
            onChange({ customFooterText: e.target.value || null })
          }
          placeholder="Defaults to global branding footer"
          className="font-mono text-xs"
        />
      </div>

      <div className="flex items-center justify-between gap-3 rounded-none border border-border/60 bg-muted/20 px-3 py-2.5">
        <div className="space-y-0.5">
          <Label
            htmlFor="showForgotPassword"
            className="font-mono text-xs font-medium cursor-pointer"
          >
            Show Forgot Password Link
          </Label>
          <p className="font-mono text-[10px] text-muted-foreground">
            Toggle password recovery link visibility inside the credentials block.
          </p>
        </div>
        <Switch
          id="showForgotPassword"
          checked={copy.showForgotPassword !== false}
          onCheckedChange={(checked) =>
            onChange({ showForgotPassword: Boolean(checked) })
          }
        />
      </div>
    </div>
  )
}

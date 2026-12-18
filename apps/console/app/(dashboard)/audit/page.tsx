import Link from "next/link"
import {
  RiFileList3Line,
  RiHeartPulseLine,
  RiShieldKeyholeLine,
  RiUserLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getAuditLogs, AuditLogsTable } from "@/features/audit"

export const metadata = {
  title: "Audit Logs | AngkorGate",
}

export default async function AuditPage() {
  const auditData = await getAuditLogs()

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Audit Logs"
        subtitle="Immutable security audit logs of authentication, authorization, and administrative events."
        icon={<RiFileList3Line />}
        badge={
          <Badge
            variant="outline"
            className="rounded-none border-border font-mono text-[11px] shadow-none"
          >
            Immutable Stream
          </Badge>
        }
        meta={[
          { label: "Loaded", value: String(auditData.items.length), mono: true },
          { label: "Total Events", value: String(auditData.total), mono: true },
          { label: "Page", value: String(auditData.page), mono: true },
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/users" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiUserLine className="size-3.5" />
              All Users
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/rbac" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiShieldKeyholeLine className="size-3.5" />
              Roles &amp; Admins
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/system/health" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiHeartPulseLine className="size-3.5" />
              Core Health
            </Button>
          </>
        }
      />

      <AuditLogsTable logs={auditData.items} />
    </div>
  )
}

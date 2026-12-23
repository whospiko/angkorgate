"use client"

import * as React from "react"
import {
  RiAddLine,
  RiBuilding2Line,
  RiCheckDoubleLine,
  RiDeleteBinLine,
  RiEditLine,
  RiGroupLine,
  RiShieldUserLine,
} from "@remixicon/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  addTenantMemberAction,
  createTenantAction,
  deleteTenantAction,
  getTenantMembers,
  removeTenantMemberAction,
  updateTenantAction,
  updateTenantMemberRoleAction,
} from "../server/tenants-actions"
import {
  TENANT_MEMBER_ROLES,
  type TenantMemberItem,
  type TenantMemberRole,
  type TenantWorkspace,
} from "../types/tenants.types"
import { useTenantContext } from "./tenant-context"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface TenantsManagerProps {
  tenants: TenantWorkspace[]
  currentUserId?: string
}

export function TenantsManager({ tenants, currentUserId }: TenantsManagerProps) {
  const { activeTenantId, isPlatformAdmin, switchTenant } = useTenantContext()
  const [error, setError] = React.useState<string | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  // Create Dialog state
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createSlug, setCreateSlug] = React.useState("")
  const [createName, setCreateName] = React.useState("")
  const [createDesc, setCreateDesc] = React.useState("")
  const [createAllowReg, setCreateAllowReg] = React.useState(true)
  const [createSaving, setCreateSaving] = React.useState(false)

  // Edit Dialog state
  const [editTarget, setEditTarget] = React.useState<TenantWorkspace | null>(null)
  const [deleteTenantTarget, setDeleteTenantTarget] = React.useState<TenantWorkspace | null>(null)
  const [removeMemberTarget, setRemoveMemberTarget] = React.useState<TenantMemberItem | null>(null)
  const [editName, setEditName] = React.useState("")
  const [editDesc, setEditDesc] = React.useState("")
  const [editActive, setEditActive] = React.useState(true)
  const [editAllowReg, setEditAllowReg] = React.useState(true)
  const [editSaving, setEditSaving] = React.useState(false)

  // Members Dialog state
  const [membersTarget, setMembersTarget] = React.useState<TenantWorkspace | null>(null)
  const [members, setMembers] = React.useState<TenantMemberItem[]>([])
  const [membersLoading, setMembersLoading] = React.useState(false)
  const [memberEmail, setMemberEmail] = React.useState("")
  const [memberRole, setMemberRole] = React.useState<TenantMemberRole>("DEVELOPER")
  const [memberSaving, setMemberSaving] = React.useState(false)

  const handleNameChangeForCreate = (val: string) => {
    setCreateName(val)
    if (!createSlug || createSlug === slugify(createName)) {
      setCreateSlug(slugify(val))
    }
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setCreateSaving(true)
    try {
      const res = await createTenantAction({
        slug: createSlug.trim().toLowerCase(),
        name: createName.trim(),
        description: createDesc.trim() || undefined,
        allowSelfRegistration: createAllowReg,
      })
      if (!res.success || !res.tenant) {
        setError(res.error || "Failed to create workspace")
        return
      }
      setCreateOpen(false)
      setCreateName("")
      setCreateSlug("")
      setCreateDesc("")
      setCreateAllowReg(true)
      await switchTenant(res.tenant.id)
    } finally {
      setCreateSaving(false)
    }
  }

  const openEditDialog = (tenant: TenantWorkspace) => {
    setError(null)
    setEditTarget(tenant)
    setEditName(tenant.name)
    setEditDesc(tenant.description || "")
    setEditActive(tenant.isActive)
    setEditAllowReg(tenant.allowSelfRegistration ?? true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTarget) return
    setError(null)
    setEditSaving(true)
    try {
      const res = await updateTenantAction(editTarget.id, {
        name: editName.trim(),
        description: editDesc.trim() || null,
        isActive: editActive,
        allowSelfRegistration: editAllowReg,
      })
      if (!res.success) {
        setError(res.error || "Failed to update workspace")
        return
      }
      setEditTarget(null)
    } finally {
      setEditSaving(false)
    }
  }

  const handleConfirmDeleteTenant = async () => {
    if (!deleteTenantTarget) return { success: false, message: "No workspace selected." }
    const tenant = deleteTenantTarget
    setError(null)
    setBusyId(tenant.id)
    try {
      const res = await deleteTenantAction(tenant.id)
      if (!res.success) {
        return { success: false, message: res.error || "Failed to delete workspace" }
      }
      return { success: true }
    } finally {
      setBusyId(null)
    }
  }

  const openMembersDialog = async (tenant: TenantWorkspace) => {
    setError(null)
    setMembersTarget(tenant)
    setMembersLoading(true)
    try {
      const list = await getTenantMembers(tenant.id)
      setMembers(list)
    } finally {
      setMembersLoading(false)
    }
  }

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!membersTarget) return
    setError(null)
    setMemberSaving(true)
    try {
      const trimmed = memberEmail.trim()
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          trimmed
        )
      const res = await addTenantMemberAction(membersTarget.id, {
        ...(isUuid ? { userId: trimmed } : { email: trimmed }),
        role: memberRole,
      })
      if (!res.success) {
        setError(res.error || "Failed to add member")
        return
      }
      setMemberEmail("")
      const list = await getTenantMembers(membersTarget.id)
      setMembers(list)
    } finally {
      setMemberSaving(false)
    }
  }

  const handleUpdateMemberRole = async (userId: string, role: TenantMemberRole) => {
    if (!membersTarget) return
    setError(null)
    const res = await updateTenantMemberRoleAction(membersTarget.id, userId, role)
    if (!res.success) {
      setError(res.error || "Failed to update role")
      return
    }
    const list = await getTenantMembers(membersTarget.id)
    setMembers(list)
  }

  const handleConfirmRemoveMember = async () => {
    if (!membersTarget || !removeMemberTarget) {
      return { success: false, message: "No member selected." }
    }
    setError(null)
    const res = await removeTenantMemberAction(membersTarget.id, removeMemberTarget.userId)
    if (!res.success) {
      return { success: false, message: res.error || "Failed to remove member" }
    }
    const list = await getTenantMembers(membersTarget.id)
    setMembers(list)
    return { success: true }
  }

  const canManageWorkspace = (tenant: TenantWorkspace) =>
    isPlatformAdmin || tenant.memberRole === "OWNER" || tenant.memberRole === "ADMIN"

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="rounded-none border-border/70 shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Accessible Workspaces
            </CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-2xl font-bold">{tenants.length}</CardContent>
        </Card>
        <Card className="rounded-none border-border/70 shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Active Context
            </CardTitle>
          </CardHeader>
          <CardContent className="truncate font-heading text-lg font-semibold">
            {tenants.find((t) => t.id === activeTenantId)?.name ||
              (isPlatformAdmin ? "All Workspaces (Global)" : "Personal Scope")}
          </CardContent>
        </Card>
        <Card className="rounded-none border-border/70 shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Total Applications
            </CardTitle>
          </CardHeader>
          <CardContent className="font-heading text-2xl font-bold">
            {tenants.reduce((sum, t) => sum + (t.appCount ?? 0), 0)}
          </CardContent>
        </Card>
      </div>

      {error && (
        <div className="rounded-none border border-destructive/40 bg-destructive/10 px-4 py-2.5 font-mono text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-base font-semibold">Tenant Workspaces</h2>
          <p className="font-mono text-xs text-muted-foreground">
            Create isolated workspaces for independent teams or friend projects, and switch active context cleanly.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setError(null)
            setCreateOpen(true)
          }}
          className="h-9 gap-1.5 rounded-none text-xs"
        >
          <RiAddLine className="size-4" />
          New Workspace
        </Button>
      </div>

      <div className="rounded-none border border-border/70 bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="font-mono text-[11px] uppercase">Workspace</TableHead>
              <TableHead className="font-mono text-[11px] uppercase">Slug</TableHead>
              <TableHead className="font-mono text-[11px] uppercase">Your Role</TableHead>
              <TableHead className="font-mono text-[11px] uppercase">Apps / Members</TableHead>
              <TableHead className="font-mono text-[11px] uppercase">Status</TableHead>
              <TableHead className="text-right font-mono text-[11px] uppercase">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tenants.map((tenant) => {
              const isCurrent = activeTenantId === tenant.id
              const canEdit = canManageWorkspace(tenant)
              return (
                <TableRow key={tenant.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <RiBuilding2Line className="size-4 shrink-0 text-primary" />
                      <div>
                        <div className="flex items-center gap-1.5 font-medium text-sm">
                          {tenant.name}
                          {tenant.isDefault && (
                            <Badge variant="secondary" className="rounded-none px-1.5 py-0 font-mono text-[9px]">
                              DEFAULT
                            </Badge>
                          )}
                          {isCurrent && (
                            <Badge className="rounded-none px-1.5 py-0 font-mono text-[9px]">
                              ACTIVE
                            </Badge>
                          )}
                        </div>
                        {tenant.description && (
                          <div className="max-w-md truncate text-xs text-muted-foreground">
                            {tenant.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{tenant.slug}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="gap-1 rounded-none font-mono text-[10px]">
                      <RiShieldUserLine className="size-3" />
                      {tenant.memberRole}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {tenant.appCount ?? 0} apps · {tenant.memberCount ?? 0} members
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={tenant.isActive ? "default" : "destructive"}
                        className="rounded-none font-mono text-[10px]"
                      >
                        {tenant.isActive ? "ACTIVE" : "DISABLED"}
                      </Badge>
                      {tenant.allowSelfRegistration === false && (
                        <Badge
                          variant="outline"
                          className="rounded-none border-amber-500/40 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                        >
                          SIGN-UP OFF
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant={isCurrent ? "secondary" : "outline"}
                        size="sm"
                        disabled={isCurrent}
                        onClick={() => void switchTenant(tenant.id)}
                        className="h-7 gap-1 rounded-none px-2 font-mono text-[11px]"
                      >
                        <RiCheckDoubleLine className="size-3.5" />
                        {isCurrent ? "Active" : "Switch"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openMembersDialog(tenant)}
                        className="h-7 gap-1 rounded-none px-2 font-mono text-[11px]"
                      >
                        <RiGroupLine className="size-3.5" />
                        Members
                      </Button>
                      {canEdit && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(tenant)}
                          title="Edit workspace"
                          className="h-7 w-7 rounded-none"
                        >
                          <RiEditLine className="size-3.5" />
                        </Button>
                      )}
                      {canEdit && !tenant.isDefault && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busyId === tenant.id}
                          onClick={() => setDeleteTenantTarget(tenant)}
                          title="Delete workspace"
                          className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {tenants.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center font-mono text-xs text-muted-foreground">
                  No workspaces found. Click &quot;New Workspace&quot; to create your first isolated tenant.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create Workspace Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-none sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Tenant Workspace</DialogTitle>
            <DialogDescription>
              Each workspace isolates applications, RBAC roles, users, API keys, webhooks, and HR staff records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ws-name" className="text-xs font-medium">
                Workspace Name
              </Label>
              <Input
                id="ws-name"
                value={createName}
                onChange={(e) => handleNameChangeForCreate(e.target.value)}
                placeholder="Sokha Labs"
                required
                className="rounded-none"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ws-slug" className="text-xs font-medium">
                Workspace Slug
              </Label>
              <Input
                id="ws-slug"
                value={createSlug}
                onChange={(e) => setCreateSlug(e.target.value.toLowerCase())}
                placeholder="sokha-labs"
                required
                className="rounded-none font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ws-desc" className="text-xs font-medium">
                Description (Optional)
              </Label>
              <Input
                id="ws-desc"
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
                placeholder="Staging & production apps for Sokha team"
                className="rounded-none"
              />
            </div>
            <div className="flex items-center justify-between rounded-none border border-border/60 p-3">
              <div>
                <div className="text-xs font-medium">Allow App Self-Registration</div>
                <div className="font-mono text-[10px] text-muted-foreground">
                  When off, blocks customer sign-up across all apps in this workspace
                </div>
              </div>
              <Switch checked={createAllowReg} onCheckedChange={setCreateAllowReg} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="rounded-none"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createSaving} className="rounded-none">
                {createSaving ? "Creating..." : "Create Workspace"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Workspace Dialog */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="rounded-none sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Workspace</DialogTitle>
            <DialogDescription>
              Update settings for <span className="font-mono">{editTarget?.slug}</span>
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-ws-name" className="text-xs font-medium">
                Workspace Name
              </Label>
              <Input
                id="edit-ws-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="rounded-none"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ws-desc" className="text-xs font-medium">
                Description
              </Label>
              <Input
                id="edit-ws-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="rounded-none"
              />
            </div>
            <div className="flex items-center justify-between rounded-none border border-border/60 p-3">
              <div>
                <div className="text-xs font-medium">Workspace Active</div>
                <div className="font-mono text-[10px] text-muted-foreground">
                  Suspends self-registration when disabled
                </div>
              </div>
              <Switch checked={editActive} onCheckedChange={setEditActive} />
            </div>
            <div className="flex items-center justify-between rounded-none border border-border/60 p-3">
              <div>
                <div className="text-xs font-medium">Allow App Self-Registration</div>
                <div className="font-mono text-[10px] text-muted-foreground">
                  When off, blocks customer sign-up for all apps inside this workspace
                </div>
              </div>
              <Switch checked={editAllowReg} onCheckedChange={setEditAllowReg} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                className="rounded-none"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={editSaving} className="rounded-none">
                {editSaving ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Members Dialog */}
      <Dialog open={Boolean(membersTarget)} onOpenChange={(o) => !o && setMembersTarget(null)}>
        <DialogContent className="rounded-none sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Workspace Members — {membersTarget?.name}</DialogTitle>
            <DialogDescription>
              Collaborators added here can access applications and resources inside this workspace according to their role.
            </DialogDescription>
          </DialogHeader>

          {membersTarget && canManageWorkspace(membersTarget) && (
            <form onSubmit={handleAddMember} className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="friend@example.com or User UUID"
                required
                className="flex-1 rounded-none font-mono text-xs"
              />
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as TenantMemberRole)}
                className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs"
              >
                {TENANT_MEMBER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={memberSaving} className="h-9 rounded-none text-xs">
                {memberSaving ? "Adding..." : "Add Member"}
              </Button>
            </form>
          )}

          <div className="max-h-72 overflow-y-auto rounded-none border border-border/70">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-mono text-[10px] uppercase">User</TableHead>
                  <TableHead className="font-mono text-[10px] uppercase">Role</TableHead>
                  <TableHead className="text-right font-mono text-[10px] uppercase">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {membersLoading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center font-mono text-xs text-muted-foreground">
                      Loading members...
                    </TableCell>
                  </TableRow>
                ) : members.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center font-mono text-xs text-muted-foreground">
                      No members in this workspace yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  members.map((m) => {
                    const editable = membersTarget ? canManageWorkspace(membersTarget) : false
                    return (
                      <TableRow key={m.id}>
                        <TableCell>
                          <div className="text-xs font-medium">
                            {m.user?.fullName || m.user?.email || m.userId}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {m.user?.email || m.userId}
                          </div>
                        </TableCell>
                        <TableCell>
                          {editable ? (
                            <select
                              value={m.role}
                              onChange={(e) =>
                                void handleUpdateMemberRole(
                                  m.userId,
                                  e.target.value as TenantMemberRole
                                )
                              }
                              className="h-7 rounded-none border border-input bg-background px-2 font-mono text-[11px]"
                            >
                              {TENANT_MEMBER_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Badge variant="outline" className="rounded-none font-mono text-[10px]">
                              {m.role}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {editable && m.userId !== currentUserId && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setRemoveMemberTarget(m)}
                              className="h-7 w-7 rounded-none text-destructive"
                              title="Remove member"
                            >
                              <RiDeleteBinLine className="size-3.5" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTenantTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTenantTarget(null)
        }}
        title="Delete Workspace"
        description={
          <>
            Delete workspace{" "}
            <strong className="text-foreground">{deleteTenantTarget?.name}</strong> (
            <code className="font-mono text-foreground">{deleteTenantTarget?.slug}</code>)? Existing
            applications will stay decoupled unless reassigned.
          </>
        }
        confirmText={deleteTenantTarget?.slug || "DELETE"}
        confirmLabel="workspace slug"
        confirmButtonLabel="Delete Workspace"
        onConfirm={handleConfirmDeleteTenant}
      />

      <ConfirmDeleteDialog
        open={Boolean(removeMemberTarget)}
        onOpenChange={(next) => {
          if (!next) setRemoveMemberTarget(null)
        }}
        title="Remove Workspace Member"
        description={
          <>
            Remove{" "}
            <strong className="text-foreground">
              {removeMemberTarget?.user?.email ||
                removeMemberTarget?.user?.fullName ||
                removeMemberTarget?.userId}
            </strong>{" "}
            from <strong className="text-foreground">{membersTarget?.name}</strong>?
          </>
        }
        confirmText={
          removeMemberTarget?.user?.email || "REMOVE"
        }
        confirmLabel={removeMemberTarget?.user?.email ? "member email" : undefined}
        confirmButtonLabel="Remove Member"
        onConfirm={handleConfirmRemoveMember}
      />
    </div>
  )
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
}

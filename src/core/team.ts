import { api } from './api'
import type { Role } from './auth'

/** Client for the team endpoints (GapCorePlatformBackend internal/team). */
export interface Member {
  id: string
  email: string
  name: string
  picture?: string
  role: Role
  status: 'active' | 'disabled'
  createdAt: string
  lastLoginAt: string | null
}

export interface Invite {
  id: string
  email: string
  role: Role
  invitedBy?: string
  createdAt: string
  expiresAt: string
  expired: boolean
}

/** Creating or re-sending an invitation. The link is only ever returned here. */
export interface SentInvite {
  invite: Invite
  link: string
  emailSent: boolean
}

export interface ModuleAccess {
  module: string
  roles: Role[]
}

export const getTeam = () => api<{ members: Member[]; invites: Invite[] }>('/team')

export const inviteMember = (email: string, role: Role) => api<SentInvite>('/team/invites', { body: { email, role } })

export const resendInvite = (id: string) => api<SentInvite>(`/team/invites/${id}/resend`, { method: 'POST' })

export const revokeInvite = (id: string) => api<void>(`/team/invites/${id}`, { method: 'DELETE' })

export const updateMember = (id: string, change: { role?: Role; status?: Member['status'] }) =>
  api<{ member: Member }>(`/team/members/${id}`, { method: 'PATCH', body: change }).then((r) => r.member)

export const getModuleAccess = () => api<{ modules: ModuleAccess[] }>('/team/modules').then((r) => r.modules)

export const setModuleRoles = (module: string, roles: Role[]) =>
  api<{ module: ModuleAccess }>(`/team/modules/${module}`, { method: 'PUT', body: { roles } }).then((r) => r.module)

/** Public: what an invitation link is for, before accepting it. */
export interface InvitePreview {
  email: string
  role: Role
  company: string
  expiresAt: string
}

export const previewInvite = (token: string) =>
  api<{ invite: InvitePreview }>(`/invites/${encodeURIComponent(token)}`).then((r) => r.invite)

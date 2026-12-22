import { api } from '@/core/api'

/* Types mirror GapCorePlatformBackend/internal/crm (JSON). Money is in cents. */

export interface Person {
  id: string
  name: string
  picture?: string
}
export interface Ref {
  id: string
  name: string
}
export interface Stage {
  id: string
  name: string
  position: number
}
export interface Pipeline {
  id: string
  name: string
  position: number
  stages: Stage[]
}
export interface Bootstrap {
  pipelines: Pipeline[]
  sources: Ref[]
  lossReasons: Ref[]
  users: Person[]
  seesAll: boolean
  /** A WhatsApp connection is active: conversations can be sent from the CRM. */
  whatsapp: boolean
  /** E-mail can be sent from the CRM (SMTP configured on the server). */
  email: boolean
  fields: CustomField[]
  /** The signed-in user's id. */
  me: string
  /** My Google Agenda connection. */
  google: GoogleStatus
  /** Who in the team has Google Agenda connected (tasks can go to their agenda). */
  googleUsers: string[]
  /** The AI assistant is on for the company (the AI buttons show). */
  ai: boolean
  /** The server has the AI assistant, so an admin can turn it on. */
  aiAvailable: boolean
}

export interface GoogleStatus {
  available: boolean
  connected: boolean
  email?: string
  clientId?: string
  scope?: string
}

export type FieldType = 'text' | 'long_text' | 'number' | 'money' | 'date' | 'select' | 'boolean'
export interface CustomField {
  id: string
  entity: 'deal' | 'contact' | 'organization'
  key: string
  label: string
  type: FieldType
  options: string[]
  position: number
}
export type CustomValues = Record<string, string | number | boolean | null>

export interface TrashItem {
  entity: 'deals' | 'contacts' | 'organizations'
  id: string
  name: string
  deletedAt: string
}

export type TaskKind = 'task' | 'call' | 'whatsapp' | 'email' | 'meeting' | 'visit'
export interface Task {
  id: string
  kind: TaskKind
  title: string
  notes?: string
  dueAt: string
  durationMin: number | null
  doneAt: string | null
  deal: Ref | null
  contact: { id: string; name: string; phone?: string; email?: string } | null
  organization: Ref | null
  owner: Person | null
  createdAt: string
  /** The event in the owner's Google Agenda. */
  calendar: { userId: string; url?: string; meetUrl?: string; attendees: string[] } | null
  /** Saved, but something on the side (Google Agenda) didn't go through. */
  warning?: string
}
export type TaskFields = Partial<{
  kind: TaskKind
  title: string
  notes: string
  dueAt: string
  durationMin: number
  dealId: string
  contactId: string
  organizationId: string
  ownerId: string
  done: boolean
  /** Also in the owner's Google Agenda (false removes the event). */
  calendar: boolean
  meet: boolean
  inviteContact: boolean
  guests: string[]
}>
export type TaskWhen = 'open' | 'overdue' | 'today' | 'week' | 'upcoming' | 'done' | 'all'

export interface Product {
  id: string
  name: string
  code?: string
  description?: string
  priceCents: number
  active: boolean
  createdAt: string
}
export interface DealItem {
  id?: string
  productId?: string
  name: string
  quantity: number
  unitPriceCents: number
  discountCents: number
  totalCents?: number
}

export interface ReportRow {
  id: string
  name: string
  count: number
  value: number
  won: number
  wonValue: number
  lost: number
  open: number
  openValue: number
  tasksDone: number
}
export interface Report {
  created: { count: number; value: number }
  won: { count: number; value: number }
  lost: { count: number; value: number }
  open: { count: number; value: number }
  conversion: number
  avgTicket: number
  avgCycleDays: number
  stages: ReportRow[]
  owners: ReportRow[]
  sources: ReportRow[]
  lossReasons: ReportRow[]
  series: { date: string; created: number; won: number; lost: number }[]
  forecast: ReportRow[]
  tasks: { overdue: number; today: number; upcoming: number }
  tasksDone: number
}

export type Status = 'open' | 'won' | 'lost'

export interface Deal {
  id: string
  pipelineId: string
  stageId: string
  title: string
  valueCents: number
  contact: { id: string; name: string; phone?: string; email?: string } | null
  organization: Ref | null
  owner: Person | null
  source: Ref | null
  rating: number
  status: Status
  lossReason: Ref | null
  lostNote?: string
  expectedCloseOn: string | null
  position: number
  stageChangedAt: string
  closedAt: string | null
  createdAt: string
  updatedAt: string
  custom: CustomValues
  nextTask: { id: string; title: string; kind: TaskKind; dueAt: string } | null
  products: number
}

export interface Contact {
  id: string
  name: string
  email?: string
  phone?: string
  jobTitle?: string
  organization: Ref | null
  owner: Person | null
  openDeals: number
  filledBy: Record<string, string>
  custom: CustomValues
  createdAt: string
  updatedAt: string
}

export interface Organization {
  id: string
  name: string
  legalName?: string
  cnpj?: string
  email?: string
  phone?: string
  website?: string
  segment?: string
  address?: string
  city?: string
  state?: string
  owner: Person | null
  contacts: number
  openDeals: number
  filledBy: Record<string, string>
  custom: CustomValues
  enrichedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CrmEvent {
  id: number
  type: string
  actorKind: 'user' | 'integration' | 'system'
  actorName: string
  data: Record<string, unknown>
  createdAt: string
}
export interface Note {
  id: string
  body: string
  authorId?: string
  author: string
  source: string
  createdAt: string
}
export interface CnpjInfo {
  cnpj: string
  name: string
  legalName: string
  email?: string
  phone?: string
  segment?: string
  address?: string
  city?: string
  state?: string
  active: boolean
}

export type ContactFields = Partial<Record<'name' | 'email' | 'phone' | 'jobTitle' | 'organizationId' | 'ownerId', string>> & { custom?: CustomValues }
export type OrganizationFields = Partial<
  Record<'name' | 'legalName' | 'cnpj' | 'email' | 'phone' | 'website' | 'segment' | 'address' | 'city' | 'state' | 'ownerId', string>
> & { custom?: CustomValues }

export interface NewDeal {
  title?: string
  valueCents?: number
  pipelineId?: string
  stageId?: string
  contactId?: string
  contact?: ContactFields
  organizationId?: string
  organization?: OrganizationFields
  ownerId?: string
  sourceId?: string
  expectedCloseOn?: string
  rating?: number
  custom?: CustomValues
}

export type DealChange = Partial<{
  title: string
  valueCents: number
  stageId: string
  position: number
  contactId: string
  organizationId: string
  ownerId: string
  sourceId: string
  expectedCloseOn: string
  rating: number
  custom: CustomValues
}>

export interface DealQuery {
  pipelineId?: string
  status?: Status
  q?: string
  contactId?: string
  organizationId?: string
  ownerId?: string
  sourceId?: string
  minRating?: string
  attention?: '' | 'no_task' | 'overdue' | 'stale'
  limit?: string
}

type Entity = 'deals' | 'contacts' | 'organizations'

/** A business from GapCore World on its way to the CRM. */
export type WorldBusiness = { id: string; name: string } & Partial<Record<'kind' | 'phone' | 'website' | 'address' | 'city' | 'state', string>>

export interface WorldAdded {
  businessId: string
  organizationId: string
  dealId?: string
  /** It was in the CRM before this request. */
  already: boolean
}

const qs =(p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString()
  return s ? `?${s}` : ''
}

export const crm = {
  bootstrap: () => api<Bootstrap>('/crm/bootstrap'),

  worldAdded: () => api<{ added: WorldAdded[] }>('/crm/world').then((r) => r.added),
  worldAdd: (b: WorldBusiness) => api<{ added: WorldAdded }>('/crm/world', { body: b }).then((r) => r.added),

  deals:(f: DealQuery) => api<{ deals: Deal[] }>(`/crm/deals${qs(f as Record<string, string>)}`).then((r) => r.deals),
  deal: (id: string) => api<{ deal: Deal }>(`/crm/deals/${id}`).then((r) => r.deal),
  createDeal: (n: NewDeal) => api<{ deal: Deal }>('/crm/deals', { body: n }).then((r) => r.deal),
  updateDeal: (id: string, c: DealChange) => api<{ deal: Deal }>(`/crm/deals/${id}`, { method: 'PATCH', body: c }).then((r) => r.deal),
  win: (id: string) => api<{ deal: Deal }>(`/crm/deals/${id}/win`, { method: 'POST' }).then((r) => r.deal),
  lose: (id: string, lossReasonId: string, note: string) =>
    api<{ deal: Deal }>(`/crm/deals/${id}/lose`, { body: { lossReasonId, note } }).then((r) => r.deal),
  reopen: (id: string) => api<{ deal: Deal }>(`/crm/deals/${id}/reopen`, { method: 'POST' }).then((r) => r.deal),

  contacts: (q = '', more: { ownerId?: string; organizationId?: string; offset?: number; limit?: number } = {}) =>
    api<{ contacts: Contact[] }>(`/crm/contacts${qs({ q, ownerId: more.ownerId, organizationId: more.organizationId, offset: more.offset ? String(more.offset) : undefined, limit: more.limit ? String(more.limit) : undefined })}`).then(
      (r) => r.contacts,
    ),
  contact: (id: string) => api<{ contact: Contact }>(`/crm/contacts/${id}`).then((r) => r.contact),
  createContact: (f: ContactFields) => api<{ contact: Contact }>('/crm/contacts', { body: f }).then((r) => r.contact),
  updateContact: (id: string, f: ContactFields) =>
    api<{ contact: Contact }>(`/crm/contacts/${id}`, { method: 'PATCH', body: f }).then((r) => r.contact),

  organizations: (q = '', more: { ownerId?: string; offset?: number; limit?: number } = {}) =>
    api<{ organizations: Organization[] }>(
      `/crm/organizations${qs({ q, ownerId: more.ownerId, offset: more.offset ? String(more.offset) : undefined, limit: more.limit ? String(more.limit) : undefined })}`,
    ).then((r) => r.organizations),
  organization: (id: string) => api<{ organization: Organization }>(`/crm/organizations/${id}`).then((r) => r.organization),
  createOrganization: (f: OrganizationFields) =>
    api<{ organization: Organization }>('/crm/organizations', { body: f }).then((r) => r.organization),
  updateOrganization: (id: string, f: OrganizationFields) =>
    api<{ organization: Organization }>(`/crm/organizations/${id}`, { method: 'PATCH', body: f }).then((r) => r.organization),
  enrich: (id: string) =>
    api<{ organization: Organization; filled: Record<string, string[]> }>(`/crm/organizations/${id}/enrich`, { method: 'POST' }),

  cnpj: (cnpj: string) => api<{ company: CnpjInfo }>(`/crm/cnpj/${cnpj}`).then((r) => r.company),

  /** Moves to the trash ("Excluir") or back ("Desfazer"). */
  trash: (entity: Entity, id: string) => api<void>(`/crm/${entity}/${id}`, { method: 'DELETE' }),
  restore: (entity: Entity, id: string) => api<void>(`/crm/${entity}/${id}/restore`, { method: 'POST' }),

  timeline: (entity: Entity, id: string) => api<{ events: CrmEvent[]; notes: Note[] }>(`/crm/${entity}/${id}/timeline`),
  addNote: (entity: Entity, id: string, body: string) =>
    api<{ note: Note }>(`/crm/${entity}/${id}/notes`, { body: { body } }).then((r) => r.note),
  googleStatus: () => api<{ google: GoogleStatus }>('/crm/google').then((r) => r.google),
  connectGoogle: (code: string) => api<{ google: GoogleStatus }>('/crm/google', { body: { code } }).then((r) => r.google),
  disconnectGoogle: () => api<void>('/crm/google', { method: 'DELETE' }),
  trashList: () => api<{ items: TrashItem[] }>('/crm/trash').then((r) => r.items),
  editNote: (id: string, body: string) => api<void>(`/crm/notes/${id}`, { method: 'PATCH', body: { body } }),
  deleteNote: (id: string) => api<void>(`/crm/notes/${id}`, { method: 'DELETE' }),

  /* Tarefas */
  tasks: (f: { when?: TaskWhen; ownerId?: string; dealId?: string; contactId?: string; organizationId?: string }) =>
    api<{ tasks: Task[] }>(`/crm/tasks${qs(f)}`).then((r) => r.tasks),
  taskSummary: (ownerId?: string) => api<{ summary: { overdue: number; today: number; upcoming: number } }>(`/crm/tasks/summary${qs({ ownerId })}`).then((r) => r.summary),
  createTask: (f: TaskFields) => api<{ task: Task }>('/crm/tasks', { body: f }).then((r) => r.task),
  updateTask: (id: string, f: TaskFields) => api<{ task: Task }>(`/crm/tasks/${id}`, { method: 'PATCH', body: f }).then((r) => r.task),
  deleteTask: (id: string) => api<void>(`/crm/tasks/${id}`, { method: 'DELETE' }),
  restoreTask: (id: string) => api<void>(`/crm/tasks/${id}/restore`, { method: 'POST' }),

  /* Produtos */
  products: (q = '', activeOnly = false) => api<{ products: Product[] }>(`/crm/products${qs({ q, active: activeOnly ? '1' : undefined })}`).then((r) => r.products),
  createProduct: (p: Partial<Product>) => api<{ product: Product }>('/crm/products', { body: p }).then((r) => r.product),
  updateProduct: (id: string, p: Partial<Product>) => api<{ product: Product }>(`/crm/products/${id}`, { method: 'PATCH', body: p }).then((r) => r.product),
  deleteProduct: (id: string) => api<void>(`/crm/products/${id}`, { method: 'DELETE' }),
  dealItems: (id: string) => api<{ items: DealItem[] }>(`/crm/deals/${id}/items`).then((r) => r.items),
  setDealItems: (id: string, items: DealItem[]) => api<{ items: DealItem[]; deal: Deal }>(`/crm/deals/${id}/items`, { method: 'PUT', body: { items } }),

  /* Configurações */
  createPipeline: (name: string, stages: string[]) => api<{ pipeline: Pipeline }>('/crm/pipelines', { body: { name, stages } }).then((r) => r.pipeline),
  renamePipeline: (id: string, name: string) => api<{ pipeline: Pipeline }>(`/crm/pipelines/${id}`, { method: 'PATCH', body: { name } }).then((r) => r.pipeline),
  deletePipeline: (id: string) => api<void>(`/crm/pipelines/${id}`, { method: 'DELETE' }),
  createStage: (pipelineId: string, name: string) => api<{ pipeline: Pipeline }>(`/crm/pipelines/${pipelineId}/stages`, { body: { name } }).then((r) => r.pipeline),
  renameStage: (id: string, name: string) => api<void>(`/crm/stages/${id}`, { method: 'PATCH', body: { name } }),
  deleteStage: (id: string, moveTo?: string) => api<void>(`/crm/stages/${id}${qs({ moveTo })}`, { method: 'DELETE' }),
  reorder: (what: 'pipelines' | 'stages' | 'sources' | 'loss-reasons' | 'fields', ids: string[], pipelineId?: string) =>
    api<void>(`/crm/order/${what}`, { method: 'PUT', body: { ids, pipelineId: pipelineId ?? '' } }),
  addListItem: (list: 'sources' | 'loss-reasons', name: string) => api<{ item: Ref }>(`/crm/lists/${list}`, { body: { name } }).then((r) => r.item),
  renameListItem: (list: 'sources' | 'loss-reasons', id: string, name: string) => api<void>(`/crm/lists/${list}/${id}`, { method: 'PATCH', body: { name } }),
  archiveListItem: (list: 'sources' | 'loss-reasons', id: string) => api<void>(`/crm/lists/${list}/${id}`, { method: 'DELETE' }),
  createField: (f: { entity: CustomField['entity']; label: string; type: FieldType; options: string[] }) =>
    api<{ field: CustomField }>('/crm/fields', { body: f }).then((r) => r.field),
  updateField: (id: string, f: { label?: string; options?: string[] }) => api<{ field: CustomField }>(`/crm/fields/${id}`, { method: 'PATCH', body: f }).then((r) => r.field),
  deleteField: (id: string) => api<void>(`/crm/fields/${id}`, { method: 'DELETE' }),

  /* Relatórios, exportação e e-mail */
  report: (f: { from: string; to: string; pipelineId?: string; ownerId?: string }) => api<Report>(`/crm/reports${qs(f)}`),
  exportUrl: (entity: Entity) => `/api/crm/export/${entity}`,
  sendEmail: (contactId: string, subject: string, body: string) =>
    api<{ message: ChatMessage }>(`/crm/contacts/${contactId}/email`, { body: { subject, body } }).then((r) => r.message),
}

export const TASK_KIND_LABEL: Record<TaskKind, string> = {
  task: 'Tarefa',
  call: 'Ligação',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  meeting: 'Reunião',
  visit: 'Visita',
}

/** "hoje 14:30", "amanhã 09:00", "seg, 12/11 10:00", "atrasada há 2 dias". */
export function dueLabel(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(d) - day(now)) / 86_400_000)
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (diff === 0) return `hoje ${hm}`
  if (diff === 1) return `amanhã ${hm}`
  if (diff === -1) return `ontem ${hm}`
  if (diff > 1 && diff < 7) return `${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${hm}`
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hm}`
}

export const isOverdue = (iso: string) => Date.parse(iso) < Date.now()

/* ── Formatting ────────────────────────────────────────────────────────── */

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const moneyShort = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** 150000 → "R$ 1.500,00". */
export const brlCents = (cents: number) => money.format(cents / 100)
/** 150000 → "R$ 1.500". */
export const brlShort = (cents: number) => moneyShort.format(Math.round(cents / 100))

export const digits = (s: string) => s.replace(/\D/g, '')

/** "11988887777" → "(11) 98888-7777". Partial input is formatted as typed. */
export function formatPhone(raw = '') {
  let d = digits(raw)
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`
}

/** "00000000000191" → "00.000.000/0001-91". */
export function formatCnpj(raw = '') {
  const d = digits(raw).slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

/** wa.me link; Brazilian numbers without country code get 55. */
export function whatsappLink(phone?: string) {
  if (!phone) return null
  const d = digits(phone)
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`
}

/** Whole days since a date. */
export const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000))

/** What an integration's id is called on screen. */
export const SOURCE_LABEL: Record<string, string> = { receita: 'Receita Federal' }

/* ── Integrações ───────────────────────────────────────────────────────── */

export type IntegrationKind = 'webhook_in' | 'webhook_out' | 'import' | 'whatsapp' | 'meta_leads' | 'calendar' | 'gsheet' | 'notes_in' | 'email_in' | 'site'

export interface SiteStats {
  visits: number
  visitors: number
  leads: number
  days: { date: string; visits: number; visitors: number }[]
  pages: { name: string; count: number }[]
  sources: { name: string; count: number }[]
}
export type FieldTarget = 'name' | 'phone' | 'email' | 'company' | 'cnpj' | 'jobTitle' | 'title' | 'value' | 'note' | 'externalId' | 'ignore'

export interface Integration {
  id: string
  kind: IntegrationKind
  name: string
  status: 'active' | 'paused'
  config: {
    createDeal?: boolean
    stageId?: string
    sourceId?: string
    preset?: string
    fieldMap?: Record<string, FieldTarget>
    url?: string
    events?: string[]
    /** WhatsApp: waha (QR code) | meta (oficial) | custom (sua API) */
    provider?: 'waha' | 'meta' | 'custom'
    phoneNumberId?: string
    accessToken?: string
    appSecret?: string
    verifyToken?: string
    sendUrl?: string
    sendMethod?: string
    sendHeaders?: string
    sendBody?: string
    inPhone?: string
    inText?: string
    inName?: string
    /** Planilha: minutes between syncs. */
    intervalMin?: number
    /** Agenda: whose tasks (and the owner of the link). */
    scope?: 'mine' | 'team'
    ownerId?: string
    done?: boolean
    /** Métricas do site: the site's address. */
    site?: string
  }
  tokenHint?: string
  signingSecret?: string
  received: number
  sent: number
  failures: number
  lastEventAt: string | null
  lastError?: string
  lastSample?: Record<string, string>
  createdAt: string
}

export interface IntegrationLog {
  id: number
  direction: 'in' | 'out'
  ok: boolean
  summary: string
  detail?: Record<string, unknown>
  createdAt: string
}

export interface Hub {
  integrations: Integration[]
  receita: boolean
  hookBase: string
  /** WhatsApp by QR code available on this server. */
  waha: boolean
  events: { type: string; label: string; default: boolean }[]
  targets: FieldTarget[]
}

/** One spreadsheet row, already mapped to CRM fields. */
export type ImportRow = Partial<Record<'name' | 'phone' | 'email' | 'jobTitle' | 'company' | 'cnpj' | 'title' | 'value' | 'note' | 'externalId', string>>

export interface ImportSummary {
  total: number
  contactsCreated: number
  contactsUpdated: number
  organizationsCreated: number
  dealsCreated: number
  errors: { row: number; message: string }[]
}

export const integrations = {
  hub: () => api<Hub>('/crm/integrations'),
  create: (kind: IntegrationKind, name: string, config: Integration['config']) =>
    api<{ integration: Integration; link?: string }>('/crm/integrations', { body: { kind, name, config } }),
  update: (id: string, c: { name?: string; status?: 'active' | 'paused'; config?: Partial<Integration['config']> }) =>
    api<{ integration: Integration }>(`/crm/integrations/${id}`, { method: 'PATCH', body: c }).then((r) => r.integration),
  remove: (id: string) => api<void>(`/crm/integrations/${id}`, { method: 'DELETE' }),
  rotate: (id: string) => api<{ integration: Integration; link: string }>(`/crm/integrations/${id}/rotate`, { method: 'POST' }),
  test: (id: string) =>
    api<{ delivery: { ok: boolean; status: number; response?: string; error?: string } }>(`/crm/integrations/${id}/test`, { method: 'POST' }).then(
      (r) => r.delivery,
    ),
  logs: (id: string) => api<{ logs: IntegrationLog[] }>(`/crm/integrations/${id}/logs`).then((r) => r.logs),
  waState: (id: string) => api<{ state: WAState }>(`/crm/integrations/${id}/whatsapp`).then((r) => r.state),
  waConnect: (id: string) => api<{ state: WAState }>(`/crm/integrations/${id}/whatsapp/connect`, { method: 'POST' }).then((r) => r.state),
  waLogout: (id: string) => api<void>(`/crm/integrations/${id}/whatsapp/logout`, { method: 'POST' }),
  waTest: (id: string, phone: string, text: string) =>
    api<{ delivery: { ok: boolean; error?: string } }>(`/crm/integrations/${id}/whatsapp/test`, { body: { phone, text } }).then((r) => r.delivery),
  setReceita: (on: boolean) => api<void>('/crm/integrations/receita', { method: 'PUT', body: { on } }),
  sync: (id: string) =>
    api<{ sync: { rows: number; new: number; updated: number; skipped: number; errors: number } }>(`/crm/integrations/${id}/sync`, { method: 'POST' }).then((r) => r.sync),
  siteStats: (id: string) => api<{ stats: SiteStats }>(`/crm/integrations/${id}/site-stats`).then((r) => r.stats),
  /** How the server reads each field (same rules as the link and the import). */
  preview: (fields: Record<string, string>, map: Record<string, string> = {}) =>
    api<{ record: ImportRow; targets: Record<string, string> }>('/crm/preview-fields', { body: { fields, map } }),
  import: (req: { name: string; createDeal: boolean; stageId?: string; sourceId?: string; rows: ImportRow[] }) =>
    api<ImportSummary>('/crm/import', { body: req }),
}

export const TARGET_LABEL: Record<string, string> = {
  name: 'Nome',
  phone: 'Telefone / WhatsApp',
  email: 'E-mail',
  company: 'Empresa',
  cnpj: 'CNPJ',
  jobTitle: 'Cargo',
  title: 'O que quer comprar',
  value: 'Valor',
  note: 'Anotação',
  externalId: 'Código no outro sistema',
  firstName: 'Nome (primeiro)',
  lastName: 'Sobrenome',
  ignore: 'Não importar',
  '': 'Vai para a anotação',
}

export interface WAState {
  state: 'qr' | 'connecting' | 'connected' | 'disconnected' | 'configured' | 'error'
  qr?: string
  account?: string
  name?: string
  message?: string
}

/* ── Conversas (WhatsApp) ──────────────────────────────────────────────── */

export interface ChatMessage {
  id: string
  direction: 'in' | 'out'
  channel?: 'whatsapp' | 'email'
  subject?: string
  body: string
  status: 'received' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
  error?: string
  author?: string
  integration?: string
  sentAt: string
}

export const chat = {
  get: (contactId: string) =>
    api<{ messages: ChatMessage[]; canSend: boolean; phone: string; canEmail: boolean; email: string; with?: string }>(`/crm/contacts/${contactId}/messages`),
  send: (contactId: string, text: string) =>
    api<{ message: ChatMessage }>(`/crm/contacts/${contactId}/messages`, { body: { text } }).then((r) => r.message),
}

/* ── Caixa de entrada (Conversas) ──────────────────────────────────────── */

export type InboxView = 'mine' | 'unassigned' | 'waiting' | 'all' | 'resolved'

export interface InboxItem {
  contact: { id: string; name: string; phone?: string; email?: string }
  assignedTo: Person | null
  /** 'gone': the seller passed it to someone else and no longer sees it. */
  status: 'open' | 'resolved' | 'gone'
  lastMessageAt: string
  lastInAt: string | null
  lastOutAt: string | null
  lastDirection: 'in' | 'out'
  preview: string
  /** The client's first message still unanswered (null = answered). */
  waitingSince: string | null
  unread: number
  /** The contact's open negotiation, when the viewer can open it. */
  deal: Ref | null
  /** Who has the contact's negotiation, when a seller can't open it. */
  dealWith?: string
}

export interface InboxCounts {
  mine: number
  unassigned: number
  waiting: number
  all: number
  resolved: number
  /** Conversations with unread messages that are mine or nobody's. */
  unread: number
}

export const inbox = {
  list: (view: InboxView, q = '') => api<{ conversations: InboxItem[]; counts: InboxCounts }>(`/crm/inbox${qs({ view, q })}`),
  summary: () => api<{ counts: InboxCounts }>('/crm/inbox/summary').then((r) => r.counts),
  get: (contactId: string) => api<{ conversation: InboxItem }>(`/crm/inbox/${contactId}`).then((r) => r.conversation),
  read: (contactId: string) => api<void>(`/crm/inbox/${contactId}/read`, { method: 'POST' }),
  update: (contactId: string, c: { assignedTo?: string; status?: 'open' | 'resolved' }) =>
    api<{ conversation: InboxItem }>(`/crm/inbox/${contactId}`, { method: 'PATCH', body: c }).then((r) => r.conversation),
}

export interface CompanySettings {
  /** Minutes a client may wait before the bell rings (0 = off). */
  replyAlertMinutes: number
}

export const companySettings = {
  get: () => api<{ settings: CompanySettings }>('/crm/company-settings').then((r) => r.settings),
  update: (c: Partial<CompanySettings>) => api<{ settings: CompanySettings }>('/crm/company-settings', { method: 'PATCH', body: c }).then((r) => r.settings),
}

/** How long a client has waited: "5 min", "2 h", "3 dias". */
export function waitedLabel(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (m < 1) return 'menos de 1 min'
  if (m < 60) return `${m} min`
  if (m < 24 * 60) return `${Math.floor(m / 60)} h`
  const d = Math.floor(m / (24 * 60))
  return d === 1 ? '1 dia' : `${d} dias`
}

/* ── Automações ────────────────────────────────────────────────────────── */

export type TriggerType = 'stage_entered' | 'deal_created' | 'deal_stale' | 'deal_won' | 'deal_lost'
export interface AutomationTrigger {
  type: TriggerType
  stageId?: string
  by?: 'any' | 'integration' | 'person'
  days?: number
  /** The ready-made rule it came from. */
  template?: string
}
export type ActionType = 'create_task' | 'send_whatsapp' | 'assign' | 'notify'
export interface AutomationAction {
  type: ActionType
  kind?: TaskKind
  title?: string
  dueInMinutes?: number
  /** 'deal_owner' or a user id. */
  owner?: string
  text?: string
  mode?: 'fixed' | 'round_robin'
  userId?: string
  userIds?: string[]
  /** 'deal_owner' | 'managers' | a user id. */
  to?: string
}
export interface Automation {
  id: string
  name: string
  trigger: AutomationTrigger
  action: AutomationAction
  active: boolean
  createdAt: string
  runs: number
  failures: number
  lastRunAt: string | null
  lastError?: string
}
export interface AutomationRun {
  id: number
  deal: Ref | null
  status: 'pending' | 'ok' | 'skipped' | 'failed'
  error?: string
  createdAt: string
  finishedAt: string | null
}

export const automations = {
  list: () => api<{ automations: Automation[] }>('/crm/automations').then((r) => r.automations),
  create: (a: { name: string; trigger: AutomationTrigger; action: AutomationAction; active?: boolean }) =>
    api<{ automation: Automation }>('/crm/automations', { body: a }).then((r) => r.automation),
  update: (id: string, a: Partial<{ name: string; trigger: AutomationTrigger; action: AutomationAction; active: boolean }>) =>
    api<{ automation: Automation }>(`/crm/automations/${id}`, { method: 'PATCH', body: a }).then((r) => r.automation),
  remove: (id: string) => api<void>(`/crm/automations/${id}`, { method: 'DELETE' }),
  runs: (id: string) => api<{ runs: AutomationRun[] }>(`/crm/automations/${id}/runs`).then((r) => r.runs),
}

/* ── Assistente de IA ──────────────────────────────────────────────────── */

export interface AISettings {
  available: boolean
  enabled: boolean
  acceptedBy?: string
  acceptedAt: string | null
  monthlyLimit: number
  usedThisMonth: number
}
export interface AISummary {
  summary: string
  wants: string
  mood: 'interessado' | 'em dúvida' | 'insatisfeito' | 'aguardando' | 'neutro'
}
export interface AISuggestion {
  id: 'stage' | 'value' | 'products' | 'task' | 'email' | 'company'
  label: string
  reason?: string
  stageId?: string
  valueCents?: number
  products?: DealItem[]
  taskKind?: TaskKind
  taskTitle?: string
  taskDueAt?: string
  email?: string
  company?: string
}

export const ai = {
  settings: () => api<{ ai: AISettings }>('/crm/ai').then((r) => r.ai),
  update: (c: { enabled?: boolean; monthlyLimit?: number }) => api<{ ai: AISettings }>('/crm/ai', { method: 'PATCH', body: c }).then((r) => r.ai),
  summary: (contactId: string) => api<{ summary: AISummary }>(`/crm/contacts/${contactId}/ai/summary`, { method: 'POST' }).then((r) => r.summary),
  replies: (contactId: string) => api<{ replies: string[] }>(`/crm/contacts/${contactId}/ai/replies`, { method: 'POST' }).then((r) => r.replies),
  suggest: (contactId: string, dealId?: string) =>
    api<{ update: { deal: Ref | null; suggestions: AISuggestion[] } }>(`/crm/contacts/${contactId}/ai/update${qs({ dealId })}`, { method: 'POST' }).then((r) => r.update),
  apply: (contactId: string, dealId: string | undefined, suggestion: AISuggestion) =>
    api<void>(`/crm/contacts/${contactId}/ai/apply`, { body: { dealId: dealId ?? '', suggestion } }),
}

/* ── Propostas e identidade da empresa ─────────────────────────────────── */

export interface CompanyProfile {
  /** The company's name in GapCore (used when there is no trade name). */
  name: string
  tradeName: string
  legalName: string
  cnpj: string
  address: string
  phone: string
  email: string
  website: string
  /** Data URL (PNG, JPEG or WebP). */
  logo: string
}

export interface ProposalItem {
  name: string
  description?: string
  quantity: number
  unitPriceCents: number
  discountCents: number
  totalCents: number
}

export type ProposalStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'declined' | 'expired'

export interface Proposal {
  id: string
  dealId?: string
  number: number
  title: string
  clientName: string
  clientEmail?: string
  clientPhone?: string
  status: ProposalStatus
  /** YYYY-MM-DD */
  validUntil: string
  paymentTerms?: string
  notes?: string
  totalCents: number
  items: ProposalItem[]
  sentAt: string | null
  viewedAt: string | null
  acceptedAt: string | null
  acceptedName?: string
  acceptedDoc?: string
  declinedAt: string | null
  declineReason?: string
  createdAt: string
  /** A link was generated: the client can open it. */
  hasLink: boolean
}

export type PublicProposal = Proposal & { company: CompanyProfile }

export const PROPOSAL_STATUS: Record<ProposalStatus, string> = {
  draft: 'Rascunho',
  sent: 'Enviada',
  viewed: 'Vista pelo cliente',
  accepted: 'Aceita',
  declined: 'Recusada',
  expired: 'Vencida',
}

export const proposals = {
  profile: () => api<{ profile: CompanyProfile }>('/crm/company-profile').then((r) => r.profile),
  saveProfile: (p: Partial<CompanyProfile>) => api<{ profile: CompanyProfile }>('/crm/company-profile', { method: 'PUT', body: p }).then((r) => r.profile),
  list: (dealId: string) => api<{ proposals: Proposal[] }>(`/crm/deals/${dealId}/proposals`).then((r) => r.proposals),
  create: (dealId: string, n: { validDays?: number; paymentTerms?: string; notes?: string }) =>
    api<{ proposal: Proposal }>(`/crm/deals/${dealId}/proposals`, { body: n }).then((r) => r.proposal),
  get: (id: string) => api<{ proposal: Proposal }>(`/crm/proposals/${id}`).then((r) => r.proposal),
  update: (id: string, c: { validUntil?: string; paymentTerms?: string; notes?: string }) =>
    api<{ proposal: Proposal }>(`/crm/proposals/${id}`, { method: 'PATCH', body: c }).then((r) => r.proposal),
  remove: (id: string) => api<void>(`/crm/proposals/${id}`, { method: 'DELETE' }),
  send: (id: string, channel: 'link' | 'whatsapp' | 'email') =>
    api<{ link: string; proposal: Proposal; message?: ChatMessage; warning?: string }>(`/crm/proposals/${id}/send`, { body: { channel } }),
  /** The client's page (no sign-in). */
  open: (token: string) => api<{ proposal: PublicProposal }>(`/public/proposals/${encodeURIComponent(token)}`).then((r) => r.proposal),
  answer: (token: string, a: { accept: boolean; name?: string; document?: string; terms?: boolean; reason?: string }) =>
    api<{ proposal: PublicProposal }>(`/public/proposals/${encodeURIComponent(token)}/answer`, { body: a }).then((r) => r.proposal),
}

/* ── Metas ─────────────────────────────────────────────────────────────── */

export interface GoalCell {
  /** Goal (cents for revenue, sales for deals); 0 = none. */
  target: number
  achieved: number
  /** Where the month ends at the current pace. */
  projected: number
  percent: number
  projectedPercent: number
}
export interface GoalRow {
  /** null = the team. */
  user: Person | null
  revenue: GoalCell
  deals: GoalCell
}
export interface Goals {
  month: string
  daysInMonth: number
  daysElapsed: number
  rows: GoalRow[]
}
export type GoalMetric = 'revenue' | 'deals'

export const goals = {
  get: (month?: string) => api<{ goals: Goals }>(`/crm/goals${qs({ month })}`).then((r) => r.goals),
  set: (c: { month: string; userId: string; metric: GoalMetric; target: number }) =>
    api<{ goals: Goals }>('/crm/goals', { method: 'PUT', body: c }).then((r) => r.goals),
}

/** "2026-11" for a date (local time, which is Brasília for the users). */
export const monthOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  const s = new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number)
  return monthOf(new Date(y, mo - 1 + n, 1))
}

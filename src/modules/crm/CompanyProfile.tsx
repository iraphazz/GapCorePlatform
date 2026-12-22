import { useEffect, useRef, useState } from 'react'
import { Building2, Check, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useShell } from '@/core/shell'
import { formatCnpj, formatPhone, proposals, type CompanyProfile } from './api'
import { errMessage, Input } from './ui'

const MAX_SIDE = 480
const MAX_BYTES = 290_000

/** Shrinks the picked image to at most 480 px and returns a data URL. */
async function toLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use uma imagem PNG, JPG ou WebP.')
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  let url = canvas.toDataURL('image/png')
  if (url.length > MAX_BYTES * 1.37) url = canvas.toDataURL('image/webp', 0.9)
  if (url.length > MAX_BYTES * 1.37) throw new Error('A imagem ficou grande demais. Tente uma mais simples.')
  return url
}

/** Configurações → Empresa: the identity on proposals (and, later, billing). */
export function CompanyProfileSettings() {
  const { toast } = useShell()
  const [p, setP] = useState<CompanyProfile | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    proposals
      .profile()
      .then(setP)
      .catch((err) => toast(errMessage(err)))
  }, [toast])

  if (!p) return <Loader2 size={16} className="crm-spin" />
  const set = (k: keyof CompanyProfile) => (v: string) => setP((x) => (x ? { ...x, [k]: v } : x))
  const err = (f: string) => (error?.field === f ? error.message : undefined)

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      setP(await proposals.saveProfile(p))
      toast('Dados da empresa salvos', { tone: 'success' })
    } catch (e) {
      const field = (e as { field?: string }).field
      setError({ field, message: errMessage(e) })
      if (!field) toast(errMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="crm-set__grid crm-company">
      <div className="crm-set__box">
        <div className="crm-set__head">
          <Building2 size={15} />
          <b>Identidade da empresa</b>
        </div>
        <p className="crm-muted">Aparece no topo das propostas que seus clientes recebem.</p>
        <div className="crm-company__logo">
          {p.logo ? <img src={p.logo} alt="Logo da empresa" /> : <span className="crm-company__nologo">Sem logo</span>}
          <div>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  set('logo')(await toLogo(f))
                } catch (x) {
                  toast(x instanceof Error ? x.message : 'Não foi possível usar essa imagem.')
                }
              }}
            />
            <button className="glass-btn" onClick={() => file.current?.click()}>
              <ImagePlus size={14} /> {p.logo ? 'Trocar logo' : 'Enviar logo'}
            </button>
            {p.logo && (
              <button className="glass-btn glass-btn--icon" onClick={() => set('logo')('')} aria-label="Tirar o logo" title="Tirar o logo">
                <Trash2 size={14} />
              </button>
            )}
            <small className="crm-muted">PNG, JPG ou WebP. Fundo transparente fica melhor.</small>
          </div>
        </div>
        <div className="crm-form">
          <Input label="Nome da empresa (como aparece para o cliente)" value={p.tradeName} onChange={set('tradeName')} placeholder={p.name} maxLength={120} error={err('tradeName')} />
          <Input label="Razão social" value={p.legalName} onChange={set('legalName')} maxLength={160} error={err('legalName')} />
          <Input label="CNPJ" value={formatCnpj(p.cnpj)} onChange={(v) => set('cnpj')(v.replace(/\D/g, '').slice(0, 14))} inputMode="numeric" error={err('cnpj')} />
          <Input label="Endereço" value={p.address} onChange={set('address')} maxLength={300} error={err('address')} />
          <div className="crm-form__row">
            <Input label="Telefone" value={formatPhone(p.phone)} onChange={(v) => set('phone')(v.replace(/\D/g, '').slice(0, 13))} inputMode="tel" error={err('phone')} />
            <Input label="E-mail" value={p.email} onChange={set('email')} type="email" maxLength={254} error={err('email')} />
          </div>
          <Input label="Site" value={p.website} onChange={set('website')} maxLength={200} placeholder="www.suaempresa.com.br" error={err('website')} />
          {error && !error.field && <p className="crm-field__error">{error.message}</p>}
          <button className="glass-btn glass-btn--primary crm-company__save" onClick={save} disabled={busy}>
            {busy ? <Loader2 size={14} className="crm-spin" /> : <Check size={14} />} Salvar
          </button>
        </div>
      </div>
    </div>
  )
}

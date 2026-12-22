import { useState } from 'react'
import { CalendarCheck2, CalendarPlus, Loader2, LogOut } from 'lucide-react'
import { AuthError } from '@/core/auth'
import { requestGoogleCode } from '@/core/googleAuth'
import { useShell } from '@/core/shell'
import { crm, type GoogleStatus } from './api'
import { errMessage } from './ui'

/** Tells the CRM screen to reload its bootstrap (who has Google Agenda connected changed). */
export const notifyBootChanged = () => window.dispatchEvent(new Event('crm:boot'))

/** Connects (or disconnects) the signed-in person's Google Agenda. */
export function useGoogleAgenda(status: GoogleStatus | undefined, onChange?: (s: GoogleStatus) => void) {
  const { toast } = useShell()
  const [busy, setBusy] = useState(false)
  const connect = async () => {
    if (!status?.available || !status.clientId || !status.scope) return toast('O Google Agenda não está configurado no servidor.')
    setBusy(true)
    try {
      const code = await requestGoogleCode(status.clientId, status.scope, status.email)
      const s = await crm.connectGoogle(code)
      onChange?.(s)
      notifyBootChanged()
      toast(`Google Agenda conectado (${s.email}) 🎉`, { tone: 'success', icon: CalendarCheck2 })
      return s
    } catch (err) {
      toast(err instanceof AuthError ? err.message : errMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const disconnect = async () => {
    setBusy(true)
    try {
      await crm.disconnectGoogle()
      const s = { ...status!, connected: false, email: undefined }
      onChange?.(s)
      notifyBootChanged()
      toast('Google Agenda desconectado. As tarefas novas ficam só no CRM.', { icon: LogOut })
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, connect, disconnect }
}

/** "Sua agenda": connect / disconnect the person's own Google Agenda. */
export function GoogleAgendaCard({ status, onChange }: { status: GoogleStatus; onChange?: (s: GoogleStatus) => void }) {
  const g = useGoogleAgenda(status, onChange)
  if (!status.available) {
    return <p className="crm-hint">Para criar eventos no Google Agenda, o servidor precisa do login com Google configurado (GOOGLE_CLIENT_ID).</p>
  }
  return (
    <div className={`crm-gcal glass ${status.connected ? 'is-on' : ''}`}>
      <span className="crm-gcal__icon">
        <CalendarPlus size={20} />
      </span>
      <div className="crm-gcal__text">
        <b>{status.connected ? 'Seu Google Agenda está conectado' : 'Crie eventos no seu Google Agenda'}</b>
        <small>
          {status.connected
            ? `${status.email} · cada tarefa pode entrar na sua agenda, com link do Meet e convite para o cliente.`
            : 'Ao agendar uma tarefa, ela vai também para a sua agenda — e o cliente pode receber o convite por e-mail.'}
        </small>
      </div>
      {status.connected ? (
        <button className="glass-btn" disabled={g.busy} onClick={g.disconnect}>
          {g.busy ? <Loader2 size={14} className="crm-spin" /> : <LogOut size={14} />} Desconectar
        </button>
      ) : (
        <button className="glass-btn glass-btn--primary" disabled={g.busy} onClick={g.connect}>
          {g.busy ? <Loader2 size={14} className="crm-spin" /> : <CalendarPlus size={14} />} Conectar Google Agenda
        </button>
      )}
    </div>
  )
}

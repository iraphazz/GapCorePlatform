import { useEffect, useState } from 'react'
import { Building2, Handshake, RotateCcw, Trash2, UserRound } from 'lucide-react'
import { ago } from '@/core/format'
import { useShell } from '@/core/shell'
import { crm, type TrashItem } from './api'
import { errMessage, Modal } from './ui'

const ICON = { deals: Handshake, contacts: UserRound, organizations: Building2 }
const LABEL = { deals: 'Negociação', contacts: 'Contato', organizations: 'Empresa' }

/** Lixeira: what was deleted in the last 30 days, one tap to bring back. */
export function TrashDialog({ open, onClose, onRestored }: { open: boolean; onClose: () => void; onRestored: () => void }) {
  const { toast } = useShell()
  const [items, setItems] = useState<TrashItem[] | null>(null)
  useEffect(() => {
    if (!open) return
    setItems(null)
    crm
      .trashList()
      .then(setItems)
      .catch((err) => {
        toast(errMessage(err))
        setItems([])
      })
  }, [open, toast])

  return (
    <Modal open={open} onClose={onClose} title="Lixeira" subtitle="O que foi excluído nos últimos 30 dias. Toque em “Restaurar” para trazer de volta.">
      {items === null && <p className="crm-muted">Carregando…</p>}
      {items?.length === 0 && <p className="crm-hint">A lixeira está vazia.</p>}
      <div className="crm-trash">
        {items?.map((t) => {
          const Icon = ICON[t.entity]
          return (
            <div key={t.entity + t.id} className="crm-set__item">
              <Icon size={14} />
              <span className="crm-set__name">
                <b>{t.name}</b>
                <small>
                  {LABEL[t.entity]} · excluído {ago(t.deletedAt)}
                </small>
              </span>
              <button
                className="glass-btn"
                onClick={async () => {
                  try {
                    await crm.restore(t.entity, t.id)
                    setItems((l) => l?.filter((x) => x !== t) ?? null)
                    toast(`“${t.name}” foi restaurado`, { tone: 'success', icon: RotateCcw })
                    onRestored()
                  } catch (err) {
                    toast(errMessage(err))
                  }
                }}
              >
                <RotateCcw size={13} /> Restaurar
              </button>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

export const TrashIcon = Trash2

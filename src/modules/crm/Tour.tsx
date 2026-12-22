import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'

export interface TourStep {
  /** CSS selector of what to highlight; none = a centered card. */
  target?: string
  title: string
  body: string
}

const KEY = (id: string) => `gapcore.tour.${id}.v1`
const seen = (id: string) => {
  try {
    return localStorage.getItem(KEY(id)) === 'done'
  } catch {
    return true
  }
}
const markSeen = (id: string) => {
  try {
    localStorage.setItem(KEY(id), 'done')
  } catch {
    /* private mode: the tour just shows again next time */
  }
}

/**
 * Guided tour for a screen. Starts by itself the first time, can always be
 * skipped, and `replay()` (the "?" button) shows it again.
 */
export function useTour(id: string, ready = true) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (ready && !seen(id)) {
      const t = window.setTimeout(() => setOpen(true), 600)
      return () => window.clearTimeout(t)
    }
  }, [id, ready])
  const close = useCallback(() => {
    markSeen(id)
    setOpen(false)
  }, [id])
  return { open, close, replay: () => setOpen(true) }
}

export function Tour({ steps, open, onClose }: { steps: TourStep[]; open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const step = steps[i]

  useEffect(() => {
    if (open) setI(0)
  }, [open])

  useLayoutEffect(() => {
    if (!open || !step) return
    const measure = () => {
      const el = step.target ? document.querySelector<HTMLElement>(step.target) : null
      setRect(el ? el.getBoundingClientRect() : null)
    }
    const el = step.target ? document.querySelector<HTMLElement>(step.target) : null
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
    measure()
    const t = window.setTimeout(measure, 350)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, step])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((x) => Math.min(x + 1, steps.length - 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(x - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, steps.length])

  if (!step) return null
  const last = i === steps.length - 1
  const pad = 8
  const hole = rect && { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }

  // Card below the target when there's room, else above; centered without a target.
  const W = 340
  let cardStyle: React.CSSProperties = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
  if (hole) {
    const below = hole.top + hole.height + 14
    const fitsBelow = below + 220 < window.innerHeight
    const left = Math.min(Math.max(16, hole.left + hole.width / 2 - W / 2), window.innerWidth - W - 16)
    cardStyle = fitsBelow ? { top: below, left } : { top: Math.max(16, hole.top - 14), left, transform: 'translateY(-100%)' }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="crm-tour" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal aria-label="Tutorial">
          {hole ? (
            <motion.div className="crm-tour__hole" animate={hole} transition={{ type: 'spring', stiffness: 300, damping: 32 }} />
          ) : (
            <div className="crm-tour__dim" />
          )}
          <motion.div key={i} className="crm-tour__card glass glass--strong" style={{ ...cardStyle, width: W }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <small className="crm-tour__count">
              {i + 1} de {steps.length}
            </small>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
            <div className="crm-tour__dots" aria-hidden>
              {steps.map((_, n) => (
                <span key={n} className={n === i ? 'is-on' : ''} />
              ))}
            </div>
            <div className="crm-tour__actions">
              <button className="crm-link" onClick={onClose}>
                Pular tutorial
              </button>
              <span className="crm-grow" />
              {i > 0 && (
                <button className="glass-btn glass-btn--icon" onClick={() => setI(i - 1)} aria-label="Voltar">
                  <ArrowLeft size={15} />
                </button>
              )}
              <button className="glass-btn glass-btn--primary" onClick={() => (last ? onClose() : setI(i + 1))}>
                {last ? (
                  <>
                    <Check size={15} /> Entendi
                  </>
                ) : (
                  <>
                    Próximo <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export const BOARD_TOUR: TourStep[] = [
  {
    title: 'Bem-vindo ao CRM 👋',
    body: 'Aqui você acompanha cada venda, do primeiro contato até o fechamento. São só 5 dicas rápidas — pode pular quando quiser.',
  },
  { target: '[data-tour="new"]', title: 'Comece por aqui', body: 'Cadastre uma negociação em segundos: quem é o cliente e, se quiser, o valor. O resto é opcional.' },
  {
    target: '[data-tour="columns"]',
    title: 'Cada coluna é uma etapa',
    body: 'Conforme o cliente avança, arraste o cartão para a direita. Cartões parados há muito tempo ficam amarelos e depois vermelhos.',
  },
  {
    target: '[data-tour="status"]',
    title: 'Vendeu? Perdeu?',
    body: 'Ao arrastar um cartão aparecem “Marcar venda” e “Marcar perda” embaixo da tela. As finalizadas ficam guardadas aqui.',
  },
  {
    target: '[data-tour="tabs"]',
    title: 'Contatos e empresas',
    body: 'Todos os seus clientes ficam aqui. Com o CNPJ, os dados da empresa se preenchem sozinhos.',
  },
  { target: '[data-tour="help"]', title: 'Esqueceu algo?', body: 'Clique neste botão e o tutorial da tela aparece de novo.' },
]

export const INBOX_TOUR: TourStep[] = [
  {
    title: 'Conversas: o WhatsApp da empresa num lugar só',
    body: 'Toda mensagem que os clientes mandam aparece aqui. Cliente sem resposta é venda perdida — o selo amarelo mostra há quanto tempo cada um espera.',
  },
  {
    target: '[data-tour="inbox-filters"]',
    title: 'Comece pelas suas',
    body: '“Minhas” são as conversas com você; “Sem responsável” são as que ninguém pegou ainda. Responder uma delas já deixa a conversa com você.',
  },
  {
    target: '[data-tour="inbox-list"]',
    title: 'Abra e responda',
    body: 'Dentro da conversa você passa para outra pessoa, abre a negociação, agenda uma tarefa ou marca como resolvida.',
  },
  { target: '[data-tour="help"]', title: 'Precisa rever?', body: 'O botão “?” mostra este tutorial de novo.' },
]

export const INTEGRATIONS_TOUR: TourStep[] = [
  {
    title: 'Integrações: o CRM se preenche sozinho',
    body: 'Conecte planilhas, formulários do site, outros CRMs e sistemas. Os dados entram nos lugares certos e clientes repetidos não duplicam.',
  },
  {
    target: '[data-tour="int-catalog"]',
    title: 'Escolha o que conectar',
    body: 'Cada opção tem um passo a passo simples, com botão de teste para ver funcionando na hora.',
  },
  { target: '[data-tour="help"]', title: 'Ficou com dúvida?', body: 'O botão “?” mostra este tutorial de novo.' },
]

export const PEOPLE_TOUR: TourStep[] = [
  { target: '[data-tour="people-new"]', title: 'Cadastre clientes', body: 'Para empresas, digite o CNPJ e o nome, o endereço e o telefone aparecem sozinhos.' },
  {
    target: '[data-tour="people-list"]',
    title: 'Tudo sobre cada cliente',
    body: 'Clique em alguém para ver e editar os dados, as negociações e o histórico. O que você muda é salvo na hora.',
  },
  { target: '[data-tour="help"]', title: 'Precisa rever?', body: 'O botão “?” mostra este tutorial de novo.' },
]

export const TASKS_TOUR: TourStep[] = [
  {
    title: 'Tarefas: seus próximos passos',
    body: 'Ligações, mensagens, reuniões e visitas que você combinou com cada cliente. As atrasadas ficam no topo, em vermelho.',
  },
  { target: '[data-tour="task-new"]', title: 'Agende em 2 toques', body: 'Escolha o tipo, toque em “Amanhã 9h” e pronto. Dá para agendar também de dentro de cada negociação.' },
  { target: '[data-tour="help"]', title: 'Precisa rever?', body: 'O botão “?” mostra este tutorial de novo.' },
]

export const REPORTS_TOUR: TourStep[] = [
  { title: 'Relatórios', body: 'Quanto você vendeu, quanto perdeu e por quê, quem vende mais e de onde vêm os clientes.' },
  { target: '[data-tour="report-period"]', title: 'Escolha o período', body: 'Últimos 30 dias, este mês, mês passado… Os números mudam na hora.' },
  { target: '[data-tour="help"]', title: 'Precisa rever?', body: 'O botão “?” mostra este tutorial de novo.' },
]

export const SETTINGS_TOUR: TourStep[] = [
  {
    title: 'Configurações do CRM',
    body: 'Deixe o CRM com a cara da sua empresa: funis e etapas, fontes, motivos de perda, produtos, campos extras, o aviso de cliente sem resposta e as automações.',
  },
  { target: '[data-tour="settings-nav"]', title: 'Uma coisa de cada vez', body: 'Escolha o que quer mudar. Tudo é salvo na hora — nomes se editam clicando no lápis.' },
  { target: '[data-tour="help"]', title: 'Precisa rever?', body: 'O botão “?” mostra este tutorial de novo.' },
]

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardPaste, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { Toggle } from '@/shell/login/controls'
import { GlassSelect } from '@/ui/GlassSelect'
import { integrations, TARGET_LABEL, type Bootstrap, type FieldTarget, type ImportRow, type ImportSummary } from './api'
import { ChipPicker, errMessage, Modal } from './ui'

type Step = 'source' | 'map' | 'running' | 'done'

/* ── CSV / pasted cells ────────────────────────────────────────────────── */

/** Splits CSV/TSV text, honoring quotes; the delimiter is guessed from the header. */
export function parseTable(text: string): string[][] {
  const clean = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim()
  if (!clean) return []
  const head = clean.split('\n', 1)[0]
  const counts: [string, number][] = [
    ['\t', head.split('\t').length],
    [';', head.split(';').length],
    [',', head.split(',').length],
  ]
  const delim = counts.sort((a, b) => b[1] - a[1])[0][0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) {
      row.push(cell.trim())
      cell = ''
    } else if (c === '\n') {
      row.push(cell.trim())
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  row.push(cell.trim())
  rows.push(row)
  return rows.filter((r) => r.some((c) => c !== ''))
}

/** Excel in Brazil often saves CSV as Windows-1252; fall back when UTF-8 looks broken. */
async function readFile(f: File) {
  const buf = await f.arrayBuffer()
  const utf8 = new TextDecoder('utf-8').decode(buf)
  return utf8.includes('�') ? new TextDecoder('windows-1252').decode(buf) : utf8
}

const CHOICES: FieldTarget[] = ['name', 'phone', 'email', 'company', 'cnpj', 'jobTitle', 'title', 'value', 'note', 'externalId', 'ignore']

/**
 * "Planilha ou outro CRM": send a file or paste the cells; we recognize each
 * column, show how it will be read, and import in batches.
 */
export function ImportWizard({ open, onClose, boot, onDone }: { open: boolean; onClose: () => void; boot: Bootstrap; onDone: () => void }) {
  const [step, setStep] = useState<Step>('source')
  const [fileName, setFileName] = useState('')
  const [text, setText] = useState('')
  const [table, setTable] = useState<string[][]>([])
  const [map, setMap] = useState<string[]>([])
  const [createDeal, setCreateDeal] = useState(false)
  const [stageId, setStageId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setStep('source')
    setFileName('')
    setText('')
    setTable([])
    setMap([])
    setCreateDeal(false)
    setError('')
    setSummary(null)
  }, [open])

  const header = table[0] ?? []
  const body = table.slice(1)
  const stages = boot.pipelines[0]?.stages ?? []

  const load = async (raw: string, name: string) => {
    setError('')
    const t = parseTable(raw)
    if (t.length < 2) {
      setError('Precisamos da linha de títulos (Nome, Telefone…) e de pelo menos uma linha de dados.')
      return
    }
    if (t.length > 5001) {
      setError('Envie até 5.000 linhas por vez.')
      return
    }
    setTable(t)
    setFileName(name)
    // The server tells how each column reads (same rules as the link).
    try {
      const sample = Object.fromEntries(t[0].map((h, i) => [h || `Coluna ${i + 1}`, t[1][i] ?? '']))
      const { targets } = await integrations.preview(sample)
      setMap(t[0].map((h, i) => targets[h || `Coluna ${i + 1}`] ?? ''))
    } catch {
      setMap(t[0].map(() => ''))
    }
    setStep('map')
  }

  const rowsOut = useMemo(() => {
    return body.map((r) => {
      const out: Record<string, string> = {}
      const extra: string[] = []
      let first = ''
      let last = ''
      header.forEach((h, i) => {
        const v = (r[i] ?? '').trim()
        const t = map[i]
        if (!v || t === 'ignore') return
        if (t === 'firstName') first = v
        else if (t === 'lastName') last = v
        else if (!t) extra.push(`${h || `Coluna ${i + 1}`}: ${v}`)
        else out[t] = out[t] ? `${out[t]}${t === 'note' ? '\n' : ' '}${v}` : v
      })
      if (!out.name && (first || last)) out.name = `${first} ${last}`.trim()
      if (extra.length) out.note = [out.note, extra.join('\n')].filter(Boolean).join('\n\n')
      return out as ImportRow
    })
  }, [body, header, map])

  const hasIdentity = map.some((t) => ['name', 'firstName', 'phone', 'email', 'company', 'cnpj'].includes(t))

  const run = async () => {
    setStep('running')
    setProgress(0)
    const total: ImportSummary = { total: 0, contactsCreated: 0, contactsUpdated: 0, organizationsCreated: 0, dealsCreated: 0, errors: [] }
    try {
      for (let i = 0; i < rowsOut.length; i += 200) {
        const batch = rowsOut.slice(i, i + 200)
        const s = await integrations.import({ name: fileName || 'Planilha colada', createDeal, stageId: createDeal ? stageId : '', sourceId, rows: batch })
        total.total += s.total
        total.contactsCreated += s.contactsCreated
        total.contactsUpdated += s.contactsUpdated
        total.organizationsCreated += s.organizationsCreated
        total.dealsCreated += s.dealsCreated
        total.errors.push(...s.errors.map((e) => ({ ...e, row: e.row + i + 1 })))
        setProgress(Math.min(1, (i + batch.length) / rowsOut.length))
      }
      setSummary(total)
      setStep('done')
      onDone()
    } catch (err) {
      setError(errMessage(err))
      setStep('map')
    }
  }

  return (
    <Modal
      open={open}
      onClose={step === 'running' ? () => {} : onClose}
      wide
      backdropCloses={false}
      title={step === 'done' ? 'Importação concluída' : 'Importar planilha ou outro CRM'}
      subtitle={
        step === 'source'
          ? 'Excel, Google Planilhas, ou a exportação de outro CRM (RD Station, HubSpot, Pipedrive, Agendor…).'
          : step === 'map'
            ? `${body.length} ${body.length === 1 ? 'linha encontrada' : 'linhas encontradas'}${fileName ? ` em ${fileName}` : ''}. Confira se entendemos cada coluna.`
            : undefined
      }
      footer={
        step === 'map' ? (
          <>
            <button className="glass-btn" onClick={() => setStep('source')}>
              <ArrowLeft size={15} /> Voltar
            </button>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" disabled={!hasIdentity} onClick={run} title={hasIdentity ? undefined : 'Marque ao menos a coluna de nome, telefone ou e-mail'}>
              <Upload size={15} /> Importar {body.length} {body.length === 1 ? 'linha' : 'linhas'}
            </button>
          </>
        ) : step === 'done' ? (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" onClick={onClose}>
              <Check size={15} /> Pronto
            </button>
          </>
        ) : null
      }
    >
      {error && <p className="crm-alert">{error}</p>}

      {step === 'source' && (
        <div className="crm-form">
          <button
            className="crm-drop"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault()
              const f = e.dataTransfer.files[0]
              if (f) load(await readFile(f), f.name)
            }}
          >
            <FileSpreadsheet size={28} />
            <b>Escolha o arquivo ou arraste aqui</b>
            <small>Arquivo .csv (no Excel: Arquivo › Salvar como › CSV)</small>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              if (/\.xlsx?$/i.test(f.name)) {
                setError('Esse é um arquivo do Excel. Salve como CSV, ou abra a planilha, copie as células e cole no campo abaixo.')
                return
              }
              load(await readFile(f), f.name)
              e.target.value = ''
            }}
          />
          <div className="crm-or">
            <span>ou</span>
          </div>
          <div className="crm-field">
            <span className="crm-field__label">
              <ClipboardPaste size={14} /> Copie as linhas da sua planilha (com os títulos) e cole aqui
            </span>
            <div className="crm-field__box crm-field__box--area">
              <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Nome\tTelefone\tE-mail\nMaria Souza\t(11) 98888-7777\tmaria@email.com'} />
            </div>
          </div>
          <button className="glass-btn glass-btn--primary crm-save" disabled={!text.trim()} onClick={() => load(text, 'Planilha colada')}>
            Continuar <ArrowRight size={15} />
          </button>
        </div>
      )}

      {step === 'map' && (
        <div className="crm-form">
          <div className="crm-map">
            <div className="crm-map__head">
              <span>Coluna da planilha</span>
              <span>Exemplo</span>
              <span>Vai para</span>
            </div>
            {header.map((h, i) => (
              <div key={i} className={`crm-map__row ${map[i] === 'ignore' ? 'is-off' : ''}`}>
                <b>{h || `Coluna ${i + 1}`}</b>
                <span className="crm-map__sample">{body.find((r) => r[i])?.[i] ?? '—'}</span>
                <GlassSelect
                  variant="chip"
                  value={map[i] ?? ''}
                  onChange={(v) => setMap((m) => m.map((x, j) => (j === i ? v : x)))}
                  aria-label={`Destino da coluna ${h}`}
                  options={[
                    { value: '', label: TARGET_LABEL[''] },
                    ...(['firstName', 'lastName'].includes(map[i]) ? [{ value: map[i], label: TARGET_LABEL[map[i]] }] : []),
                    ...CHOICES.map((t) => ({ value: t, label: TARGET_LABEL[t] })),
                  ]}
                />
              </div>
            ))}
          </div>
          {!hasIdentity && <p className="crm-alert crm-alert--soft">Marque pelo menos a coluna do nome, do telefone ou do e-mail.</p>}
          <p className="crm-hint">Clientes que já existem (mesmo telefone, e-mail ou CNPJ) são atualizados, não duplicados — e só os campos vazios são completados.</p>
          <Toggle checked={createDeal} onChange={setCreateDeal} label="Criar uma negociação para cada linha" />
          {createDeal && (
            <ChipPicker label="Em que etapa elas entram?" value={stageId || stages[0]?.id || ''} allowNone={false} onChange={setStageId} options={stages.map((s) => ({ value: s.id, label: s.name }))} />
          )}
          <ChipPicker label="De onde vieram esses clientes? (opcional)" value={sourceId} onChange={setSourceId} options={boot.sources.map((s) => ({ value: s.id, label: s.name }))} />
        </div>
      )}

      {step === 'running' && (
        <div className="crm-progress">
          <Loader2 size={26} className="crm-spin" />
          <b>Importando… {Math.round(progress * 100)}%</b>
          <div className="crm-progress__bar">
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <small>Não feche esta janela.</small>
        </div>
      )}

      {step === 'done' && summary && (
        <div className="crm-done">
          <CheckCircle2 size={34} />
          <ul>
            <li>
              <b>{summary.contactsCreated}</b> {summary.contactsCreated === 1 ? 'contato novo' : 'contatos novos'}
            </li>
            <li>
              <b>{summary.contactsUpdated}</b> {summary.contactsUpdated === 1 ? 'contato já existia (completado)' : 'contatos já existiam (completados)'}
            </li>
            <li>
              <b>{summary.organizationsCreated}</b> {summary.organizationsCreated === 1 ? 'empresa nova' : 'empresas novas'}
            </li>
            {summary.dealsCreated > 0 && (
              <li>
                <b>{summary.dealsCreated}</b> {summary.dealsCreated === 1 ? 'negociação criada' : 'negociações criadas'}
              </li>
            )}
          </ul>
          {summary.errors.length > 0 && (
            <div className="crm-alert crm-alert--soft">
              <b>
                {summary.errors.length} {summary.errors.length === 1 ? 'linha não entrou' : 'linhas não entraram'}:
              </b>
              <ul className="crm-done__errors">
                {summary.errors.slice(0, 8).map((e) => (
                  <li key={e.row}>
                    Linha {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

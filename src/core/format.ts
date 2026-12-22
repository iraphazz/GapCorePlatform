export const brl = (n: number) =>
  n >= 1_000_000
    ? `R$ ${(n / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`
    : n >= 1000
      ? `R$ ${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
      : `R$ ${Math.round(n)}`

export const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

export const int = (n: number) => Math.round(n).toLocaleString('pt-BR')

/** "agora", "há 5 min", "há 3 h", "há 2 dias", or a date. */
export function ago(iso: string | Date, now = Date.now()) {
  const t = typeof iso === 'string' ? Date.parse(iso) : iso.getTime()
  const s = Math.round((now - t) / 1000)
  if (s < 45) return 'agora'
  if (s < 3600) return `há ${Math.round(s / 60)} min`
  if (s < 86_400) return `há ${Math.round(s / 3600)} h`
  if (s < 30 * 86_400) {
    const d = Math.round(s / 86_400)
    return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
  }
  return new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "em 6 dias", "amanhã", "hoje". */
export function until(iso: string, now = Date.now()) {
  const d = Math.ceil((Date.parse(iso) - now) / 86_400_000)
  if (d <= 0) return 'hoje'
  if (d === 1) return 'amanhã'
  return `em ${d} dias`
}

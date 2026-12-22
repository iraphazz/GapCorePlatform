# GapCore Platform

Plataforma modular que une **CRM**, **Prospecção** e uma **rede Social** interna sob um único
shell em estética *Liquid Glass* (inspirada no Apple macOS 27 UI Kit), com roxo como cor da marca.

- 🗂️ **CRM completo** — funis, negociações, contatos e empresas, com quadro arrastável
- 📇 **Prospecção e importação** de leads por planilha ou link
- 💬 **Rede social interna** e chat por contato/negociação
- 🔐 **Login seguro** por sessão em cookie `HttpOnly`, com entrada opcional pelo Google
- 🧩 **Módulos plugáveis** — cada extensão se registra sozinha, sem tocar no shell
- ✨ **Interface "Liquid Glass"** — refração real de borda e tema que se adapta por módulo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## Login e backend

O login usa a API do repositório **GapCorePlatformBackend** (Go + PostgreSQL). Em desenvolvimento,
o Vite encaminha `/api` para `http://localhost:8080` (`vite.config.ts`), então o cookie de sessão
é first-party, `HttpOnly` e `SameSite` — o JavaScript nunca vê o token.

1. Suba o backend (veja o README dele): `docker compose up -d db` e `go run ./cmd/api`.
2. `npm run dev` aqui.

**Sem o backend:** em `npm run dev`, se a API não estiver rodando, você entra direto como um usuário
de teste (*Dev Local*, admin, com todos os módulos) e o aviso de "servidor fora do ar" fica
desligado. Com a API no ar, vale o login de verdade. Para forçar um dos dois, crie um `.env.local`
com `VITE_DEV_SESSION=1` (sempre o usuário de teste) ou `VITE_DEV_SESSION=0` (sempre o login real)
— veja `.env.example`. O build de produção sempre usa o login real.

- `src/core/api.ts` — cliente da API (JSON, cookies, erros padronizados). Toda chamada alimenta
  dois sinais globais: **API fora do ar** e **sessão expirada**.
- `src/core/auth.ts` — quem está logado, a **empresa**, o **papel** (admin, gestor, vendedor) e os
  **módulos** que esse papel pode abrir — tudo vem de `/api/auth/me`. Se qualquer chamada responder
  `401`, volta ao login com o aviso "Sua sessão expirou" (a URL é mantida, então a pessoa continua de
  onde parou). A sessão é revalidada ao voltar para a aba.
- `src/core/connection.ts` + `shell/ConnectionBanner.tsx` — quando a API (ou o banco dela) não
  responde, um aviso aparece no topo e o app tenta `/api/health` a cada 4 s até voltar.
- `src/core/googleAuth.ts` — botão do Google: abre o popup oficial, recebe um código de uso
  único e envia para a API, que valida no servidor. O Client ID vem do backend
  (`/api/auth/config`), então o Google é configurado só no `.env` do backend.

Em produção, sirva o front e a API no mesmo domínio (ex.: proxy reverso com `/api` → API).

## Equipe, papéis e módulos

- **Equipe** (`#/equipe`, ícone na dock, menu do perfil, engrenagem ou Ctrl+K): admins convidam
  por e-mail, mudam o papel e desativam pessoas; gestores só veem. A aba **Módulos** define quais
  papéis veem cada módulo da empresa.
- **Convite** (`#/convite/<token>`): a pessoa convidada cria nome e senha (ou entra com o Google do
  e-mail convidado) e já cai na home.
- A dock, os cards, a paleta, os widgets da home e as rotas usam `useAvailableModules()`
  (`core/modules/access.ts`): um módulo que a empresa não tem ou que o papel não pode usar
  simplesmente não aparece; abrir a URL direto mostra "Sem acesso".

## Dados da home

Nada na home é inventado. Os números vêm de `GET /api/home?range=…` (`core/home.ts`): uma entrada
por módulo liberado. Enquanto um módulo não existe no backend, a entrada é `null` e os widgets
mostram **"Sem dados ainda"** (`ui/EmptyState.tsx`, `StatCard` sem `metric`). O formato que cada
módulo vai mandar está tipado em `src/modules/<id>/home.ts` — quando o CRM chegar no backend, ele
preenche `pipeline`, `conversion`, `funnel`, `agenda` e os widgets acendem sozinhos. Campos comuns a
todos os módulos (`highlights` do card, `badge` da dock, `activity` do feed) estão em `ModuleHome`.

## Arquitetura

```
src/
  app/App.tsx              shell: fundo vivo, top bar, dock, palco com transições
  core/
    modules/types.ts       contrato GapModule (o que toda extensão implementa)
    modules/registry.ts    registro + descoberta automática + registro em runtime
    motion/pointer.ts      estado global do ponteiro (um único listener)
    motion/proximity.ts    motor de proximidade: ilumina/inclina superfícies conforme o mouse
    glass/refraction.ts    refração real de borda (SVG displacement map, Chromium)
    shell.tsx              API do shell (navigate, toast, paleta, período)
    router.ts              roteador por hash (#/crm)
  core/auth.ts             sessão: usuário, empresa, papel, módulos; expiração → login com aviso
  core/connection.ts       API no ar / fora do ar (banner + reconexão)
  core/home.ts             dados reais da home (GET /api/home)
  core/team.ts             cliente da API de equipe e convites
  shell/                   TopBar, Dock, CommandPalette, Background, Home, Login, ProfileMenu,
                           team/ (Equipe), invite/ (aceitar convite), ConnectionBanner
  ui/                      Glass, Widget, StatCard, EmptyState, Sparkline, Segmented, Magnetic…
  modules/
    crm/        CRM (modelo RD Station): View (abas Negociações/Contatos/Empresas), Board (quadro
                com arrastar no mouse e no toque), QuickCreate (cadastro rápido + "quer completar?"),
                DealPanel, People, History, Tour (tutorial pulável, "?" mostra de novo), api.ts,
                Integrations (central: receber por link, avisar outro sistema, Receita liga/desliga,
                mapeamento de campos, logs), ImportWizard (CSV ou células coladas do Excel/Sheets),
                WhatsApp (QR code, API oficial da Meta ou API própria) e Chat (conversa no contato/negociação)
    prospect/   manifest.tsx + View + widgets
    social/     manifest.tsx + View
    world/      manifest.tsx + View + CityPanel + map/ (globo e mapa de ruas com MapLibre)
  styles/                  tokens.css (cores, receita do vidro), glass.css, app.css
```

## Criando uma nova extensão

Crie `src/modules/<id>/manifest.tsx`. Ela é descoberta automaticamente (sem tocar no shell)
e aparece na dock, no launcher da home, na paleta de comandos (Ctrl/⌘+K) e no roteamento.

```tsx
import { lazy } from 'react'
import { Calendar } from 'lucide-react'
import { defineModule } from '@/core/modules/types'

export default defineModule({
  id: 'agenda',
  name: 'Agenda',
  tagline: 'Reuniões e compromissos da equipe',
  icon: Calendar,
  hue: 200,              // matiz que tinge o módulo dentro do sistema roxo
  status: 'beta',        // 'active' | 'beta' | 'soon'
  order: 40,             // posição na dock/launcher
  view: lazy(() => import('./View')),   // tela cheia, carregada sob demanda
  widgets: [
    // slot: 'kpi' (linha de indicadores) | 'main' (grade 12 col) | 'side' (coluna lateral)
    { id: 'agenda.next', slot: 'side', component: NextMeetings },
  ],
  commands: [
    { id: 'new', label: 'Novo compromisso', run: (shell) => shell.toast('…') },
  ],
})
```

Extensões externas também podem entrar em tempo de execução com `registerModule(manifest)`.

O módulo só aparece para quem tem acesso: o `id` precisa existir no backend (`company_modules`) e o
papel do usuário precisa estar liberado. Os números dos widgets vêm da entrada do módulo em
`/api/home` (veja "Dados da home"); widgets mostram `EmptyState` enquanto ela for `null`.

## Desempenho

O vidro (`backdrop-filter`) é recalculado sempre que o que está atrás dele muda, então o
fundo foi feito para ser barato de compor:

- aurora + vinheta num canvas a 1/6 da resolução, a 30 fps (gradientes suaves, a GPU amplia de graça);
- grade e spotlight pré-renderizados num único canvas, redesenhado só quando o mouse se move;
- o brilho que segue o mouse são camadas compostas que só recebem `translate`/`opacity`
  (nunca repintam o painel) e existem só nos painéis próximos do cursor;
- refração SVG apenas na dock/busca e nos cards sob o mouse.

**Qualidade adaptativa** (`src/core/perf/quality.ts`): `high` → `balanced` → `low`.
Começa por um palpite do hardware e desce sozinha se o fps ficar baixo. Para fixar:
`?quality=high|balanced|low` na URL ou `setQuality('balanced')` (salvo no navegador).

Para medir, use o build de produção (`npm run build && npm run preview`): o modo dev do
React/Vite é bem mais pesado.

## Sistema visual

- `--brand-h` em `styles/tokens.css` re-tinge toda a plataforma.
- `<Glass>` é a superfície base: brilho especular e borda iluminada seguem o ponteiro,
  `tilt` dá inclinação 3D, `refract` liga a refração de borda.
- Tudo respeita `prefers-reduced-motion`.

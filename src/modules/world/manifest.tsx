import { lazyView } from '@/core/lazyView'
import { Earth } from 'lucide-react'
import { defineModule } from '@/core/modules/types'

export default defineModule({
  id: 'world',
  name: 'World',
  tagline: 'Encontre empresas e potenciais clientes no mapa',
  icon: Earth,
  hue: 270,
  status: 'beta',
  order: 25,
  view: lazyView(() => import('./View')),
  commands: [
    { id: 'open', label: 'Abrir o globo', icon: Earth, keywords: ['mapa', 'globo', 'empresas', 'clientes'], run: (s) => s.navigate('world') },
  ],
})

import { useEffect } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft } from 'lucide-react'
import { useSession } from '@/core/auth'
import { navigate, useRoute } from '@/core/router'
import { Glass } from '@/ui/Glass'
import { Segmented } from '@/ui/Segmented'
import { Logo } from '../Logo'

/**
 * Who answers for the platform. Fill in before the first contract: the legal
 * name, CNPJ and address appear in both documents as soon as they are set.
 * Both texts are a solid starting point, not legal advice: have them reviewed.
 */
export const LEGAL = {
  name: 'GapCore',
  legalName: '', // razão social
  cnpj: '',
  address: '',
  privacyEmail: 'privacidade@gapcore.com',
  supportEmail: 'suporte@gapcore.com',
  forum: '', // comarca do foro, ex.: "São Paulo/SP"
  updatedAt: '08/11/2026',
}

/** " (Razão Social, CNPJ …, endereço)" once those are filled in; empty until then. */
const who = () => {
  const parts = [LEGAL.legalName, LEGAL.cnpj && `CNPJ ${LEGAL.cnpj}`, LEGAL.address].filter(Boolean)
  return parts.length ? ` (${parts.join(', ')})` : ''
}

type Doc = 'termos' | 'privacidade'

/** `#/termos` and `#/privacidade`: open signed in or out. */
export default function LegalView() {
  const route = useRoute() as Doc
  const session = useSession()
  // The page scrolls as a whole: start each document at the top, not where
  // the previous screen was left.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  return (
    <motion.div className="login legal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
      <header className="login__top">
        <div className="login__brand">
          <Logo size={38} />
          <span>GapCore</span>
        </div>
        <button className="glass-btn" onClick={() => navigate('home')}>
          <ArrowLeft size={15} /> {session ? 'Voltar ao GapCore' : 'Voltar ao login'}
        </button>
      </header>

      <main className="legal__main">
        <Glass as="article" className="legal__card" strong radius={30}>
          <div className="legal__tabs">
            <Segmented
              value={route}
              onChange={(v) => navigate(v)}
              options={[
                { value: 'termos', label: 'Termos de uso' },
                { value: 'privacidade', label: 'Privacidade' },
              ]}
            />
          </div>
          {route === 'termos' ? <Terms /> : <Privacy />}
          <p className="legal__updated">Última atualização: {LEGAL.updatedAt}</p>
        </Glass>
      </main>
    </motion.div>
  )
}

function Terms() {
  return (
    <div className="legal__doc">
      <h1>Termos de uso</h1>
      <p>
        Estes termos valem para quem usa a plataforma GapCore{who()}. Ao criar seu acesso ou usar a plataforma, você e a
        empresa que contratou o GapCore (o “Cliente”) concordam com eles.
      </p>

      <h2>1. O que é o GapCore</h2>
      <p>
        Uma plataforma on-line de gestão comercial: CRM (negociações, contatos, empresas, tarefas e relatórios), conversas por
        WhatsApp, integrações com outros sistemas e recursos relacionados. Funcionalidades podem ser melhoradas, adicionadas ou
        retiradas com o tempo; mudanças que tirem algo essencial do plano contratado são avisadas com antecedência.
      </p>

      <h2>2. Contas e acesso</h2>
      <ul>
        <li>O acesso é pessoal: cada pessoa entra com o próprio e-mail, por convite do administrador do Cliente.</li>
        <li>Guarde sua senha e não a compartilhe. Avise-nos em {LEGAL.supportEmail} se suspeitar de uso indevido.</li>
        <li>O administrador do Cliente decide quem entra, o papel de cada um e pode desativar acessos a qualquer momento.</li>
      </ul>

      <h2>3. Responsabilidades do Cliente</h2>
      <ul>
        <li>
          Ter base legal (LGPD) para cadastrar e contatar as pessoas que coloca no GapCore — por exemplo, consentimento ou
          legítimo interesse — e atender aos pedidos delas.
        </li>
        <li>
          Seguir as regras do WhatsApp e da Meta ao conectar um número, incluindo não enviar mensagens em massa não solicitadas.
          Conexões não oficiais (por QR code) podem ser bloqueadas pelo WhatsApp; o risco é do Cliente.
        </li>
        <li>Não usar a plataforma para spam, fraude, conteúdo ilegal ou para tentar acessar dados de outros clientes.</li>
        <li>Manter os dados de cadastro e pagamento atualizados.</li>
      </ul>

      <h2>4. Os dados são do Cliente</h2>
      <p>
        Tudo o que o Cliente cadastra continua sendo dele. O GapCore trata esses dados apenas para prestar o serviço, como
        operador, conforme a <a href="#/privacidade">Política de privacidade</a>. O Cliente pode exportar seus dados (planilhas)
        a qualquer momento pela própria plataforma.
      </p>

      <h2>5. Planos e pagamento</h2>
      <p>
        Preços, período e forma de pagamento estão na proposta ou contrato comercial aceito pelo Cliente. Atraso superior a 15
        dias pode levar à suspensão do acesso, depois de aviso por e-mail; os dados ficam preservados durante a suspensão.
      </p>

      <h2>6. Disponibilidade e suporte</h2>
      <p>
        Trabalhamos para manter a plataforma disponível o tempo todo, com cópias de segurança diárias. Manutenções programadas
        são avisadas com antecedência sempre que possível. Suporte por {LEGAL.supportEmail}, em dias úteis.
      </p>

      <h2>7. Integrações de terceiros</h2>
      <p>
        Recursos como Google Agenda, WhatsApp, Meta e outros sistemas dependem desses fornecedores e dos termos deles. O GapCore
        não responde por indisponibilidade ou mudanças feitas por eles.
      </p>

      <h2>8. Limitação de responsabilidade</h2>
      <p>
        O GapCore não responde por lucros cessantes, perda de negócios ou danos indiretos. A responsabilidade total do GapCore,
        em qualquer caso, fica limitada ao valor pago pelo Cliente nos 12 meses anteriores ao fato.
      </p>

      <h2>9. Cancelamento</h2>
      <p>
        O Cliente pode cancelar conforme o contrato comercial. Depois do cancelamento, os dados ficam disponíveis para exportação
        por 30 dias e então são apagados, salvo o que a lei obrigar a guardar.
      </p>

      <h2>10. Mudanças e foro</h2>
      <p>
        Podemos atualizar estes termos; mudanças relevantes são avisadas por e-mail ou na plataforma com pelo menos 15 dias de
        antecedência. Vale a lei brasileira, e fica eleito o foro {LEGAL.forum ? `da comarca de ${LEGAL.forum}` : 'da comarca da sede do GapCore'}.
      </p>
    </div>
  )
}

function Privacy() {
  return (
    <div className="legal__doc">
      <h1>Política de privacidade</h1>
      <p>
        Esta política explica como o GapCore{who()} trata dados pessoais, de acordo com a Lei Geral de Proteção de Dados
        (Lei 13.709/2018, LGPD).
      </p>

      <h2>1. Papéis</h2>
      <ul>
        <li>
          <b>Dados de quem usa a plataforma</b> (nome, e-mail, foto do Google, registros de acesso): o GapCore é o controlador.
        </li>
        <li>
          <b>Dados que o Cliente cadastra</b> (os clientes e contatos dele, conversas, negociações): o Cliente é o controlador e o
          GapCore é o operador — tratamos esses dados só para prestar o serviço e seguindo as instruções do Cliente.
        </li>
      </ul>

      <h2>2. Que dados tratamos</h2>
      <ul>
        <li>Conta: nome, e-mail, senha (guardada só como hash Argon2id, nunca em texto), papel na equipe.</li>
        <li>Acesso: data e hora, endereço IP e navegador de cada sessão, para segurança e auditoria.</li>
        <li>Conteúdo do Cliente: contatos, empresas, negociações, tarefas, anotações e mensagens de WhatsApp conectado.</li>
        <li>Integrações autorizadas: por exemplo, eventos da Google Agenda de quem conectar a própria conta.</li>
      </ul>

      <h2>3. Para que e com qual base legal</h2>
      <ul>
        <li>Prestar o serviço contratado e dar suporte — execução de contrato (art. 7º, V).</li>
        <li>Segurança, prevenção a fraudes e registros de acesso — obrigação legal (Marco Civil) e legítimo interesse.</li>
        <li>Avisos sobre a conta, lembretes de tarefas e mudanças no serviço — execução de contrato.</li>
        <li>
          Assistente de IA (resumo de conversas, sugestões de resposta e de atualização do CRM), só quando um administrador do
          Cliente liga o recurso: as últimas mensagens da conversa, sem senhas e códigos, são enviadas ao provedor de IA para
          gerar a sugestão — execução de contrato, por instrução do Cliente. Nada é enviado ao cliente final sem o clique de uma
          pessoa, e o provedor não usa esses dados para treinar modelos.
        </li>
      </ul>
      <p>Não vendemos dados pessoais e não usamos o conteúdo do Cliente para publicidade.</p>

      <h2>4. Com quem compartilhamos</h2>
      <p>
        Só com fornecedores necessários para o serviço (suboperadores), sob contrato e com segurança: hospedagem e banco de
        dados, envio de e-mail, o provedor de IA (Anthropic, PBC, nos Estados Unidos — só quando o Cliente liga o assistente de
        IA) e os serviços que o próprio Cliente conectar (Google, Meta/WhatsApp e outros). Alguns ficam
        fora do Brasil; nesses casos a transferência segue o art. 33 da LGPD. Também podemos compartilhar dados por ordem
        judicial ou exigência legal.
      </p>

      <h2>5. Cookies</h2>
      <p>
        Usamos apenas um cookie essencial, de sessão, para manter você conectado (HttpOnly e seguro). Não usamos cookies de
        publicidade nem rastreadores de terceiros.
      </p>

      <h2>6. Por quanto tempo</h2>
      <p>
        Enquanto o contrato estiver ativo. Depois do cancelamento, os dados ficam 30 dias para exportação e então são apagados,
        exceto registros que a lei manda guardar (por exemplo, registros de acesso por 6 meses). Itens na lixeira são apagados
        de vez após o prazo mostrado na plataforma.
      </p>

      <h2>7. Segurança</h2>
      <p>
        Conexões criptografadas (HTTPS), senhas com hash forte, separação dos dados de cada empresa, controle de acesso por papel
        e cópias de segurança. Em caso de incidente que possa causar risco relevante, avisamos o Cliente e a ANPD conforme a lei.
      </p>

      <h2>8. Seus direitos</h2>
      <p>
        Você pode pedir confirmação de tratamento, acesso, correção, anonimização, portabilidade, exclusão, informação sobre
        compartilhamento e revisão de decisões automatizadas (art. 18 da LGPD). Se os seus dados foram cadastrados por um
        Cliente do GapCore, fale primeiro com ele; nós ajudamos no que for preciso.
      </p>

      <h2>9. Encarregado (DPO)</h2>
      <p>
        Pedidos e dúvidas sobre privacidade: <a href={`mailto:${LEGAL.privacyEmail}`}>{LEGAL.privacyEmail}</a>. Respondemos em
        até 15 dias.
      </p>

      <h2>10. Mudanças</h2>
      <p>Quando esta política mudar de forma relevante, avisamos por e-mail ou na plataforma.</p>
    </div>
  )
}

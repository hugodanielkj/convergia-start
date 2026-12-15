import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

/**
 * Clientes de exemplo da demonstração (modo visitante), cada um parado numa fase do onboarding,
 * para o painel não abrir vazio. São criados pelas **mesmas rotas** que a agência e o cliente
 * usam (cadastro, termo, formulário, acessos, agendamento): status, etapas, prazo e avisos
 * ficam coerentes com o produto real, sem gravar nada "por fora".
 */

type Fase = 'convite' | 'formulario' | 'acessos' | 'agendado';

interface Exemplo {
  readonly nomeEmpresa: string;
  readonly nomeContato: string;
  readonly email: string;
  readonly fase: Fase;
}

/** Do mais avançado ao mais recente: a lista do painel (mais novo primeiro) começa pelo convite. */
export const EXEMPLOS: readonly Exemplo[] = [
  {
    nomeEmpresa: 'Pet Shop Amigo Fiel',
    nomeContato: 'Carla Mendes',
    email: 'carla@amigofiel.exemplo',
    fase: 'agendado',
  },
  {
    nomeEmpresa: 'Ótica Visão Clara',
    nomeContato: 'Rafael Souza',
    email: 'rafael@visaoclara.exemplo',
    fase: 'acessos',
  },
  {
    nomeEmpresa: 'Studio Bela Forma',
    nomeContato: 'Juliana Rocha',
    email: 'juliana@belaforma.exemplo',
    fase: 'formulario',
  },
  {
    nomeEmpresa: 'Café Aurora',
    nomeContato: 'Marcos Lima',
    email: 'marcos@cafeaurora.exemplo',
    fase: 'convite',
  },
];

/** Respostas do formulário padrão; campos que não estejam aqui recebem um valor pelo tipo. */
const RESPOSTAS_PADRAO: Readonly<Record<string, string>> = {
  segmento: 'Comércio local',
  publico_alvo: 'Moradores do bairro, de 25 a 45 anos, que valorizam atendimento próximo.',
  concorrentes: 'Duas lojas da mesma rua e as grandes redes do shopping.',
  tom_de_voz: 'Leve, próximo e bem-humorado.',
  redes_sociais: 'Instagram com 2 mil seguidores; Facebook pouco usado.',
  objetivos: 'Atrair clientes novos e lembrar os antigos das novidades.',
  restricoes: 'Não citar preços de concorrentes.',
  datas_e_produtos: 'Aniversário da loja em março e Black Friday.',
};

const esquemaCadastro = z.object({
  cliente: z.object({ onboarding: z.object({ id: z.string() }).nullable() }),
  link: z.object({ token: z.string() }),
});
const esquemaTermo = z.object({ termo: z.object({ versao: z.string() }) });
const esquemaFormulario = z.object({
  campos: z.array(
    z.object({
      chave: z.string(),
      tipo: z.string(),
      opcoes: z.array(z.string()).nullish(),
    }),
  ),
});
const esquemaAcessos = z.object({
  plataformas: z.array(z.object({ plataforma: z.string() })),
});
const esquemaSlots = z.object({
  dias: z.array(z.object({ slots: z.array(z.object({ inicio: z.string() })) })),
});

type Campo = z.infer<typeof esquemaFormulario>['campos'][number];

function valorDoCampo(
  campo: Campo,
  nomeEmpresa: string,
  contato: string,
): string | number | string[] {
  if (campo.chave === 'nome_empresa') return nomeEmpresa;
  if (campo.chave === 'contato_aprovacao') return contato;
  const padrao = RESPOSTAS_PADRAO[campo.chave];
  if (padrao) return padrao;
  const primeira = campo.opcoes?.[0] ?? '';
  switch (campo.tipo) {
    case 'numero':
      return 1;
    case 'data':
      return '2027-03-01';
    case 'url':
      return 'https://exemplo.com';
    case 'selecao_unica':
      return primeira;
    case 'multipla_escolha':
      return [primeira];
    default:
      return 'Exemplo';
  }
}

class FalhaExemplo extends Error {}

/** Cria os exemplos na agência da sessão. Falha num exemplo não impede o visitante de entrar. */
export async function criarExemplos(app: FastifyInstance, sessao: string): Promise<number> {
  async function chamar(metodo: 'GET' | 'POST' | 'PUT', url: string, corpo?: object) {
    const r = await app.inject({
      method: metodo,
      url,
      cookies: { sessao },
      ...(corpo ? { payload: corpo } : {}),
    });
    if (r.statusCode >= 400) {
      throw new FalhaExemplo(
        `${metodo} ${url.replace(/onboardings\/[^/]+/, 'onboardings/…')} → ${String(r.statusCode)}`,
      );
    }
    return r.json<unknown>();
  }

  async function primeiroHorario(base: string, tipo: 'reuniao' | 'captacao'): Promise<string> {
    const { dias } = esquemaSlots.parse(await chamar('GET', `${base}/slots?tipo=${tipo}`));
    const inicio = dias.flatMap((d) => d.slots)[0]?.inicio;
    if (!inicio) throw new FalhaExemplo(`sem horário de ${tipo}`);
    return inicio;
  }

  async function criar(exemplo: Exemplo): Promise<void> {
    const cadastro = esquemaCadastro.parse(
      await chamar('POST', '/clientes', {
        nomeEmpresa: exemplo.nomeEmpresa,
        nomeContato: exemplo.nomeContato,
        email: exemplo.email,
      }),
    );
    if (exemplo.fase === 'convite') return;

    const base = `/publico/onboardings/${cadastro.link.token}`;
    await chamar('POST', `${base}/abrir`);
    const { termo } = esquemaTermo.parse(await chamar('GET', `${base}/consentimento`));
    await chamar('POST', `${base}/consentimento`, { versao: termo.versao });

    const { campos } = esquemaFormulario.parse(await chamar('GET', `${base}/formulario`));
    const respostas = Object.fromEntries(
      campos.map((c) => [c.chave, valorDoCampo(c, exemplo.nomeEmpresa, exemplo.nomeContato)]),
    );
    if (exemplo.fase === 'formulario') {
      // Começou e parou no meio: rascunho só com as duas primeiras respostas.
      const parcial = Object.fromEntries(Object.entries(respostas).slice(0, 2));
      await chamar('PUT', `${base}/formulario/rascunho`, { respostas: parcial });
      return;
    }
    await chamar('POST', `${base}/formulario/enviar`, { respostas });

    const { plataformas } = esquemaAcessos.parse(await chamar('GET', `${base}/acessos`));
    for (const { plataforma } of plataformas) {
      await chamar('POST', `${base}/acessos/${plataforma}/informar`);
    }
    if (exemplo.fase === 'acessos') return;

    // A agência confirma os acessos (RN-28) e o cliente agenda reunião e captação (RN-79).
    const onboardingId = cadastro.cliente.onboarding?.id;
    if (!onboardingId) throw new FalhaExemplo('cliente sem onboarding');
    for (const { plataforma } of plataformas) {
      await chamar('PUT', `/onboardings/${onboardingId}/acessos/${plataforma}`, {
        status: 'concedido',
      });
    }
    await chamar('POST', `${base}/agendamentos`, {
      tipo: 'reuniao',
      inicio: await primeiroHorario(base, 'reuniao'),
    });
    await chamar('POST', `${base}/agendamentos`, {
      tipo: 'captacao',
      inicio: await primeiroHorario(base, 'captacao'),
      captacao: { presencial: true, local: 'Rua das Flores, 100 - Centro' },
    });
  }

  let criados = 0;
  for (const exemplo of EXEMPLOS) {
    try {
      await criar(exemplo);
      criados += 1;
    } catch (erro) {
      app.log.warn({ err: erro, fase: exemplo.fase }, 'visitante: exemplo não criado');
    }
  }
  return criados;
}

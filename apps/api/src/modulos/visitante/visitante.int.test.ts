import { randomUUID } from 'node:crypto';
import { relogioFixo } from '@convergia/core/base';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { MensageriaEmMemoria } from '../../adapters/mensageria/em-memoria.js';
import { construirApp } from '../../app.js';
import { criarPrisma } from '../../base/prisma.js';
import { AGORA_TESTE, URL_BANCO_TESTE, dependenciasDeTeste } from '../../testes/dependencias.js';
import { hashToken, resolvedorSessaoCookie } from '../auth/sessoes.js';
import { processarNotificacao } from '../notificacoes/envio/processar.js';
import { apagarDemonstracoesVencidas, DURACAO_DEMONSTRACAO_HORAS } from './demonstracao.js';
import { EXEMPLOS } from './exemplos.js';

const prisma = criarPrisma(URL_BANCO_TESTE);
const criadas: string[] = [];
const DEPOIS_DE_VENCER = new Date(
  AGORA_TESTE.getTime() + (DURACAO_DEMONSTRACAO_HORAS + 1) * 3_600_000,
);

afterAll(async () => {
  await apagarDemonstracoesVencidas(prisma, new Date('2100-01-01T00:00:00Z'));
  await prisma.agencia.deleteMany({ where: { id: { in: criadas } } });
  await prisma.$disconnect();
});

function criarAppTeste(mensageria = new MensageriaEmMemoria()) {
  const base = dependenciasDeTeste({ prisma, relogio: relogioFixo(AGORA_TESTE), mensageria });
  return construirApp(
    { LOG_LEVEL: 'silent' },
    { ...base, resolverSessao: resolvedorSessaoCookie(prisma, base.relogio) },
  );
}

/** Entra como visitante e devolve o cookie de sessão. IP próprio para não cair no limite. */
async function entrarComoVisitante(app: ReturnType<typeof criarAppTeste>, ip = randomUUID()) {
  const resposta = await app.inject({
    method: 'POST',
    url: '/visitante/entrar',
    remoteAddress: ip,
    // Como o navegador envia o botão "Conhecer como visitante": formulário sem campos.
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: '',
  });
  const sessao = resposta.cookies.find((c) => c.name === 'sessao')?.value ?? '';
  return { resposta, sessao };
}

// Cada entrada cria uma demonstração com 4 clientes de exemplo pelas rotas reais: no CI, com
// cobertura, isso passa dos 5 s padrão quando o teste entra várias vezes.
describe('modo visitante', { timeout: 30_000 }, () => {
  it('cria uma agência de demonstração só do visitante e já entra no painel', async () => {
    const app = criarAppTeste();
    const { resposta, sessao } = await entrarComoVisitante(app);

    expect(resposta.statusCode).toBe(303);
    expect(resposta.headers.location).toBe('http://localhost:3000/');
    const eu = await app.inject({ url: '/auth/eu', cookies: { sessao } });
    expect(eu.json()).toMatchObject({
      nome: 'Visitante',
      papel: 'admin',
      visitante: {
        expiraEm: new Date(
          AGORA_TESTE.getTime() + DURACAO_DEMONSTRACAO_HORAS * 3_600_000,
        ).toISOString(),
      },
    });
    const disponibilidades = await app.inject({
      url: '/agenda/disponibilidades',
      cookies: { sessao },
    });
    expect(
      disponibilidades.json<{ disponibilidades: unknown[] }>().disponibilidades.length,
    ).toBeGreaterThan(0);
    await app.close();
  });

  it('o visitante não vê dados de outra agência (RN-75)', async () => {
    const real = await prisma.agencia.create({ data: { nome: 'Real' } });
    criadas.push(real.id);
    await prisma.cliente.create({
      data: { agenciaId: real.id, nomeEmpresa: 'Cliente Real', nomeContato: 'Fulana' },
    });
    const app = criarAppTeste();
    const { sessao } = await entrarComoVisitante(app);

    const lista = await app.inject({ url: '/clientes', cookies: { sessao } });
    const nomes = lista
      .json<{ clientes: { nomeEmpresa: string }[] }>()
      .clientes.map((c) => c.nomeEmpresa);
    expect(nomes).not.toContain('Cliente Real');
    expect(nomes.sort()).toEqual(EXEMPLOS.map((e) => e.nomeEmpresa).sort());
    await app.close();
  });

  it('já vem com clientes de exemplo, cada um numa fase do onboarding', async () => {
    const app = criarAppTeste();
    const { sessao } = await entrarComoVisitante(app);
    const { agenciaId } = await prisma.sessao.findUniqueOrThrow({
      where: { id: hashToken(sessao) },
    });

    const onboardings = await prisma.onboarding.findMany({
      where: { agenciaId },
      select: {
        statusGeral: true,
        cliente: { select: { nomeEmpresa: true } },
        etapas: { select: { tipo: true, status: true } },
        prazo: { select: { id: true } },
      },
    });
    const porEmpresa = new Map(onboardings.map((o) => [o.cliente.nomeEmpresa, o]));
    const etapa = (empresa: string, tipo: string) =>
      porEmpresa.get(empresa)?.etapas.find((e) => e.tipo === tipo)?.status;

    expect(onboardings).toHaveLength(EXEMPLOS.length);
    expect(etapa('Café Aurora', 'formulario')).toBe('pendente');
    expect(etapa('Studio Bela Forma', 'formulario')).toBe('em_andamento');
    expect(etapa('Ótica Visão Clara', 'formulario')).toBe('concluida');
    expect(etapa('Ótica Visão Clara', 'reuniao')).not.toBe('concluida');
    for (const tipo of ['formulario', 'acessos', 'reuniao', 'captacao']) {
      expect(etapa('Pet Shop Amigo Fiel', tipo)).toBe('concluida');
    }
    // Com a captação marcada, o prazo dos primeiros conteúdos já está calculado (RN-43).
    expect(porEmpresa.get('Pet Shop Amigo Fiel')?.prazo).not.toBeNull();
    await app.close();
  });

  it('limita quantas demonstrações o mesmo IP abre por hora', async () => {
    const app = criarAppTeste();
    const ip = randomUUID();
    for (let i = 0; i < 5; i += 1) {
      expect((await entrarComoVisitante(app, ip)).sessao).not.toBe('');
    }
    const { resposta, sessao } = await entrarComoVisitante(app, ip);
    expect(sessao).toBe('');
    expect(resposta.headers.location).toBe('http://localhost:3000/entrar?erro=visitante-limite');
    await app.close();
  });

  it('cadastra cliente com link, mas nenhuma mensagem sai: o envio é simulado', async () => {
    const mensageria = new MensageriaEmMemoria();
    const app = criarAppTeste(mensageria);
    const { sessao } = await entrarComoVisitante(app);

    const cadastro = await app.inject({
      method: 'POST',
      url: '/clientes',
      cookies: { sessao },
      payload: { nomeEmpresa: 'Padaria Teste', nomeContato: 'Ana', whatsapp: '31999998888' },
    });
    expect(cadastro.statusCode).toBe(201);
    const criado = cadastro.json<{ cliente: { id: string }; link: { token: string } }>();
    expect(criado.link.token).toBeTruthy();

    const { agenciaId } = await prisma.cliente.findUniqueOrThrow({
      where: { id: criado.cliente.id },
    });
    const pendente = await prisma.notificacao.findFirstOrThrow({
      where: { agenciaId, onboarding: { clienteId: criado.cliente.id } },
    });
    // O worker do próprio app pode pegar a mensagem antes: tanto faz quem processa, o resultado
    // tem de ser o envio simulado.
    await processarNotificacao(prisma, mensageria, app.deps.eventos, pendente.id, AGORA_TESTE);
    await vi.waitFor(async () => {
      const convite = await prisma.notificacao.findUniqueOrThrow({ where: { id: pendente.id } });
      expect(convite).toMatchObject({ status: 'enviada', idExterno: 'demonstracao' });
    });
    expect(mensageria.enviadas).toEqual([]);
    await app.close();
  });

  it('apaga a demonstração vencida com tudo dentro, e nunca uma agência real', async () => {
    const real = await prisma.agencia.create({ data: { nome: 'Real que fica' } });
    criadas.push(real.id);
    const app = criarAppTeste();
    const { sessao } = await entrarComoVisitante(app);
    await app.inject({
      method: 'POST',
      url: '/clientes',
      cookies: { sessao },
      payload: { nomeEmpresa: 'Some Junto', nomeContato: 'Bia', email: 'bia@exemplo.com' },
    });
    await app.close();
    const { agenciaId } = await prisma.cliente.findFirstOrThrow({
      where: { nomeEmpresa: 'Some Junto' },
      orderBy: { criadoEm: 'desc' },
    });

    await apagarDemonstracoesVencidas(prisma, DEPOIS_DE_VENCER);

    expect(await prisma.agencia.findUnique({ where: { id: agenciaId } })).toBeNull();
    expect(await prisma.cliente.count({ where: { agenciaId } })).toBe(0);
    expect(await prisma.agencia.findUnique({ where: { id: real.id } })).not.toBeNull();
  });
});

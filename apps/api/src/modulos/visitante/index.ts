import type { FastifyInstance } from 'fastify';
import { registrarAuditoria } from '../../base/auditoria.js';
import { ContadorEmMemoria } from '../../base/http/contador-janela.js';
import { COOKIE_SESSAO, criarSessao } from '../auth/sessoes.js';
import {
  MAXIMO_DEMONSTRACOES_ATIVAS,
  apagarDemonstracoesVencidas,
  contarDemonstracoesAtivas,
  criarDemonstracao,
} from './demonstracao.js';
import { criarExemplos } from './exemplos.js';

/** Quantas demonstrações um mesmo IP abre por hora: evita encher o banco por script. */
const DEMONSTRACOES_POR_IP_HORA = 5;
const UMA_HORA_MS = 3_600_000;
/** De quanto em quanto tempo a limpeza procura demonstrações vencidas. */
const INTERVALO_LIMPEZA_MS = 15 * 60_000;

function ligarLimpeza(app: FastifyInstance): void {
  const { prisma, relogio } = app.deps;
  let emAndamento = false;
  async function limpar(): Promise<void> {
    if (emAndamento) return;
    emAndamento = true;
    try {
      let apagadas: number;
      do {
        apagadas = await apagarDemonstracoesVencidas(prisma, relogio.agora());
        if (apagadas > 0) app.log.info({ apagadas }, 'demonstrações vencidas apagadas');
      } while (apagadas > 0);
    } catch (erro) {
      app.log.error({ err: erro }, 'falha ao apagar demonstrações vencidas');
    } finally {
      emAndamento = false;
    }
  }
  const temporizador = setInterval(() => void limpar(), INTERVALO_LIMPEZA_MS);
  temporizador.unref();
  app.addHook('onClose', () => {
    clearInterval(temporizador);
    return Promise.resolve();
  });
}

/**
 * Modo visitante: quem não tem conta conhece o sistema numa agência de demonstração só sua,
 * apagada em 24 horas. Nada sai para fora (mensagens e calendário são simulados).
 * Responde com redirecionamento porque a tela de login envia um formulário comum.
 */
export default function visitante(app: FastifyInstance): Promise<void> {
  const { auth } = app.deps;
  const contador = new ContadorEmMemoria(() => app.deps.relogio.agora().getTime());

  // O botão é um formulário HTML sem campos: o corpo vem vazio e é ignorado. Vale só neste módulo.
  app.addContentTypeParser('application/x-www-form-urlencoded', (_request, _corpo, feito) => {
    feito(null, {});
  });

  app.post('/visitante/entrar', async (request, reply) => {
    const agora = app.deps.relogio.agora();
    const tentativas = await contador.incrementar(`visitante:${request.ip}`, UMA_HORA_MS);
    if (tentativas.total > DEMONSTRACOES_POR_IP_HORA) {
      return reply.redirect(`${auth.urlApp}/entrar?erro=visitante-limite`, 303);
    }
    if ((await contarDemonstracoesAtivas(app.deps.prisma, agora)) >= MAXIMO_DEMONSTRACOES_ATIVAS) {
      request.log.warn('visitante: teto de demonstrações ativas atingido');
      return reply.redirect(`${auth.urlApp}/entrar?erro=visitante-limite`, 303);
    }

    const demonstracao = await criarDemonstracao(app.deps.prisma, agora);
    // A sessão acaba junto com a demonstração.
    const horas = (demonstracao.expiraEm.getTime() - agora.getTime()) / UMA_HORA_MS;
    const { token, expiraEm } = await criarSessao(
      app.deps.prisma,
      demonstracao.usuario,
      agora,
      horas,
    );
    await registrarAuditoria(app.deps.prisma, {
      agenciaId: demonstracao.agenciaId,
      ator: `usuario:${demonstracao.usuario.id}`,
      acao: 'login',
      entidade: 'Usuario',
      entidadeId: demonstracao.usuario.id,
    });
    // Painel já com clientes em fases diferentes do onboarding, para o visitante explorar.
    await criarExemplos(app, token);
    reply.setCookie(COOKIE_SESSAO, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: auth.urlApp.startsWith('https://'),
      path: '/',
      expires: expiraEm,
    });
    return reply.redirect(`${auth.urlApp}/`, 303);
  });

  ligarLimpeza(app);
  return Promise.resolve();
}

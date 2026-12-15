import { randomUUID } from 'node:crypto';
import { CONFIG_PADRAO } from '@convergia/core/base';
import type { PrismaClient } from '../../base/prisma.js';

/** Por quanto tempo a demonstração de um visitante existe antes de ser apagada (decisão do PO). */
export const DURACAO_DEMONSTRACAO_HORAS = 24;
/** Teto de demonstrações vivas ao mesmo tempo: protege o banco de quem cria muitas em sequência. */
export const MAXIMO_DEMONSTRACOES_ATIVAS = 500;

const MS_POR_HORA = 3_600_000;
/** Segunda a sábado, para o visitante sempre achar horário nos próximos dias. */
const DIAS_ATENDIMENTO = [1, 2, 3, 4, 5, 6];
const JANELAS = [
  { tipo: 'reuniao', horaInicio: '09:00', horaFim: '12:00' },
  { tipo: 'captacao', horaInicio: '14:00', horaFim: '18:00' },
] as const;

export interface Demonstracao {
  readonly agenciaId: string;
  readonly usuario: { readonly id: string; readonly agenciaId: string };
  readonly expiraEm: Date;
}

/**
 * Modo visitante: cria uma agência de demonstração só deste visitante, isolada das reais pelo
 * escopo de agência (RN-75), com a configuração padrão, uma pessoa admin e horários de
 * atendimento. Tudo some depois de `DURACAO_DEMONSTRACAO_HORAS` (ver `apagarVencidas`).
 * O e-mail da pessoa usa o domínio reservado `.invalid`: nunca recebe mensagem nem faz login.
 */
export async function criarDemonstracao(prisma: PrismaClient, agora: Date): Promise<Demonstracao> {
  const expiraEm = new Date(agora.getTime() + DURACAO_DEMONSTRACAO_HORAS * MS_POR_HORA);
  const agencia = await prisma.agencia.create({
    data: {
      nome: 'Agência Demonstração',
      demonstracaoExpiraEm: expiraEm,
      config: {
        create: {
          ...CONFIG_PADRAO,
          // Na demonstração o visitante agenda já para amanhã, sem esperar dias.
          antecedenciaMinimaHoras: 2,
        },
      },
      usuarios: {
        create: {
          nome: 'Visitante',
          email: `visitante-${randomUUID()}@demonstracao.invalid`,
          papel: 'admin',
        },
      },
      disponibilidades: {
        create: DIAS_ATENDIMENTO.flatMap((diaSemana) =>
          JANELAS.map((janela) => ({ ...janela, diaSemana })),
        ),
      },
    },
    select: { id: true, usuarios: { select: { id: true, agenciaId: true } } },
  });
  const usuario = agencia.usuarios[0];
  if (!usuario) throw new Error('Demonstração criada sem usuário');
  return { agenciaId: agencia.id, usuario, expiraEm };
}

/** Quantas demonstrações ainda estão no ar. */
export function contarDemonstracoesAtivas(prisma: PrismaClient, agora: Date): Promise<number> {
  return prisma.agencia.count({ where: { demonstracaoExpiraEm: { gt: agora } } });
}

/**
 * Apaga as demonstrações vencidas, com tudo o que o visitante criou. Algumas tabelas não apagam
 * em cascata (onboarding → responsável, respostas → versão do formulário), então elas saem antes,
 * na mesma transação. Agências reais (`demonstracaoExpiraEm` nulo) nunca entram no filtro.
 */
export async function apagarDemonstracoesVencidas(
  prisma: PrismaClient,
  agora: Date,
): Promise<number> {
  const vencidas = await prisma.agencia.findMany({
    where: { demonstracaoExpiraEm: { not: null, lte: agora } },
    select: { id: true },
    take: 50,
  });
  for (const { id } of vencidas) {
    await prisma.$transaction([
      prisma.respostaFormulario.deleteMany({ where: { agenciaId: id } }),
      prisma.versaoFormularioCliente.deleteMany({ where: { agenciaId: id } }),
      prisma.onboarding.deleteMany({ where: { agenciaId: id } }),
      prisma.agencia.deleteMany({ where: { id, demonstracaoExpiraEm: { not: null } } }),
    ]);
  }
  return vencidas.length;
}

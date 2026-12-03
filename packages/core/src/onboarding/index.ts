/** Etapas do onboarding, na ordem em que o cliente as vê (RN-06). */
export const ETAPAS_ONBOARDING = ['formulario', 'acessos', 'reuniao', 'captacao'] as const;
export type TipoEtapa = (typeof ETAPAS_ONBOARDING)[number];

/** Estados de uma etapa (seção 7 da spec). As transições ficam com a máquina de estados (S4-1). */
export type StatusEtapa = 'pendente' | 'em_andamento' | 'concluida' | 'bloqueada';

/** Status geral do onboarding, na ordem da jornada seguido dos laterais (RN-49). */
export const STATUS_ONBOARDING = [
  'criado',
  'convite_enviado',
  'em_andamento',
  'aguardando_agendamentos',
  'aguardando_reuniao',
  'aguardando_captacao',
  'em_producao',
  'primeiro_conteudo_entregue',
  'concluido',
  'pausado',
  'cancelado',
] as const;
export type StatusOnboarding = (typeof STATUS_ONBOARDING)[number];

export interface EtapaInicial {
  readonly tipo: TipoEtapa;
  readonly status: 'pendente';
}

/**
 * Etapas de um onboarding novo, todas pendentes (RN-06). Por padrão são as quatro; a agência pode
 * tirar algumas no cadastro (decisão 2026-12-02-a-etapas-escolhidas-no-cadastro).
 */
export function criarEtapasIniciais(
  etapas: readonly TipoEtapa[] = ETAPAS_ONBOARDING,
): EtapaInicial[] {
  return ETAPAS_ONBOARDING.filter((tipo) => etapas.includes(tipo)).map((tipo) => ({
    tipo,
    status: 'pendente',
  }));
}

export type EtapasEscolhidas =
  | { readonly ok: true; readonly etapas: TipoEtapa[] }
  | { readonly ok: false; readonly mensagem: string };

const ehTipoEtapa = (valor: string): valor is TipoEtapa =>
  (ETAPAS_ONBOARDING as readonly string[]).includes(valor);

/**
 * Etapas que a agência escolheu no cadastro: sem escolha, as quatro; ao menos uma; sem repetir;
 * sempre na ordem da jornada, seja qual for a ordem recebida.
 */
export function validarEtapasEscolhidas(
  escolhidas: readonly string[] | undefined,
): EtapasEscolhidas {
  if (escolhidas === undefined) return { ok: true, etapas: [...ETAPAS_ONBOARDING] };
  const desconhecida = escolhidas.find((e) => !ehTipoEtapa(e));
  if (desconhecida !== undefined)
    return { ok: false, mensagem: `Etapa desconhecida: ${desconhecida}` };
  const etapas = ETAPAS_ONBOARDING.filter((tipo) => escolhidas.includes(tipo));
  if (etapas.length === 0) {
    return { ok: false, mensagem: 'Escolha pelo menos uma etapa para o onboarding' };
  }
  return { ok: true, etapas };
}

const STATUS_ENCERRADOS: ReadonlySet<StatusOnboarding> = new Set(['concluido', 'cancelado']);

/**
 * Onboarding ativo é o que ainda não terminou nem foi cancelado (RN-07). Pausado conta como ativo:
 * o cliente só pode ter um onboarding em andamento por vez, e pausar não libera outro.
 */
export function onboardingAtivo(status: StatusOnboarding): boolean {
  return !STATUS_ENCERRADOS.has(status);
}

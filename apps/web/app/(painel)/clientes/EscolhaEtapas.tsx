'use client';

import estilos from './clientes.module.css';
import { ETAPAS_ONBOARDING, type TipoEtapa } from './processar';

const NOME: Record<TipoEtapa, string> = {
  formulario: 'Perguntas sobre a empresa',
  acessos: 'Liberar acessos',
  reuniao: 'Reunião inicial',
  captacao: 'Captação',
};

interface Props {
  readonly etapas: readonly TipoEtapa[];
  readonly aoMudar: (etapas: TipoEtapa[]) => void;
}

/**
 * Etapas que o cliente vai ter no onboarding (decisão 2026-12-02-etapas-escolhidas-no-cadastro).
 * Começa com as quatro; a agência remove o que não quer e pode incluir de volta. Ao menos uma.
 */
export function EscolhaEtapas({ etapas, aoMudar }: Props) {
  const alternar = (tipo: TipoEtapa) => {
    aoMudar(
      etapas.includes(tipo)
        ? etapas.filter((e) => e !== tipo)
        : ETAPAS_ONBOARDING.filter((e) => e === tipo || etapas.includes(e)),
    );
  };

  return (
    <fieldset className={estilos.etapasEscolha}>
      <legend>Etapas do onboarding</legend>
      <p className={estilos.ajuda}>O cliente faz só as etapas que ficarem aqui, nesta ordem.</p>
      <ul>
        {ETAPAS_ONBOARDING.map((tipo) => {
          const incluida = etapas.includes(tipo);
          const ultima = incluida && etapas.length === 1;
          return (
            <li key={tipo} className={incluida ? undefined : estilos.etapaRemovida}>
              {incluida && <input type="hidden" name="etapas" value={tipo} />}
              <span>{NOME[tipo]}</span>
              <button
                type="button"
                className={estilos.botaoSecundario}
                onClick={() => {
                  alternar(tipo);
                }}
                disabled={ultima}
                aria-label={`${incluida ? 'Remover' : 'Incluir de volta'} ${NOME[tipo]}`}
              >
                {incluida ? 'Remover' : 'Incluir'}
              </button>
            </li>
          );
        })}
      </ul>
      {etapas.length === 1 && (
        <p className={estilos.ajuda}>O onboarding precisa de pelo menos uma etapa.</p>
      )}
      {etapas.includes('captacao') && !etapas.includes('reuniao') && (
        <p className={estilos.ajuda}>
          Sem reunião, a captação fica liberada logo depois das etapas anteriores.
        </p>
      )}
    </fieldset>
  );
}

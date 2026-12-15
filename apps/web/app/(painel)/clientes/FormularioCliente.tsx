'use client';

import Link from 'next/link';
import { useActionState, useState, type ReactNode } from 'react';
import { cadastrarClienteAction } from './actions';
import { EscolhaEtapas } from './EscolhaEtapas';
import { textoDoConvite } from './formatar';
import { LinkParaCopiar } from './LinkParaCopiar';
import { ETAPAS_ONBOARDING, type EstadoCadastro, type TipoEtapa } from './processar';
import estilos from './clientes.module.css';

const INICIAL: EstadoCadastro = { tipo: 'inicial' };

interface Props {
  /** Escolha do responsável (RN-08), antes das etapas. */
  readonly children?: ReactNode;
  /** Personalização das perguntas (S6-2): some se a etapa formulário for removida. */
  readonly secaoPerguntas?: ReactNode;
  /** Personalização dos acessos (S6-3): some se a etapa acessos for removida. */
  readonly secaoAcessos?: ReactNode;
  /** Modo visitante: o link pode ser aberto aqui mesmo para ver a experiência do cliente. */
  readonly visitante?: boolean;
}

export function FormularioCliente({ children, secaoPerguntas, secaoAcessos, visitante }: Props) {
  const [estado, enviar, pendente] = useActionState(cadastrarClienteAction, INICIAL);
  const [etapas, setEtapas] = useState<TipoEtapa[]>([...ETAPAS_ONBOARDING]);

  if (estado.tipo === 'criado') {
    return (
      <section className={estilos.sucesso} aria-live="polite">
        <h2>{estado.nomeEmpresa} foi cadastrado</h2>
        <p>{textoDoConvite(estado.convite, new Date())}</p>
        {estado.aviso && (
          <p role="alert" className={estilos.erroGeral}>
            {estado.aviso}
          </p>
        )}
        <LinkParaCopiar caminho={estado.link.caminho} expiraEm={estado.link.expiraEm} />
        {visitante && (
          <>
            <p className={estilos.ajuda}>
              Na demonstração nenhuma mensagem sai de verdade. Abra o link para ver o onboarding
              como o seu cliente vai ver.
            </p>
            <a
              href={estado.link.caminho}
              target="_blank"
              rel="noopener noreferrer"
              className={estilos.botao}
            >
              Abrir o link do cliente
            </a>
          </>
        )}
        <p className={estilos.aviso}>
          Depois, o link fica em “Copiar link”, no detalhe do onboarding.
        </p>
        <div className={estilos.acoes}>
          {/* Link comum, não do Next: recarrega a página e zera o formulário. */}
          <a href="/clientes/novo" className={estilos.botaoSecundario}>
            Cadastrar outro
          </a>
          <Link href="/clientes" className={estilos.botao}>
            Ver clientes
          </Link>
        </div>
      </section>
    );
  }

  const valores = estado.tipo === 'inicial' ? undefined : estado.valores;
  const erros = estado.tipo === 'invalido' ? estado.erros : {};

  return (
    <form action={enviar} noValidate className={estilos.formulario}>
      {estado.tipo === 'falha' && (
        <p role="alert" className={estilos.erroGeral}>
          {estado.mensagem}
        </p>
      )}

      <Campo
        nome="nomeEmpresa"
        rotulo="Nome da empresa"
        valor={valores?.nomeEmpresa}
        erro={erros['nomeEmpresa']}
        obrigatorio
      />
      <Campo
        nome="nomeContato"
        rotulo="Nome do contato"
        valor={valores?.nomeContato}
        erro={erros['nomeContato']}
        obrigatorio
      />
      <p className={estilos.ajuda}>Informe pelo menos um canal de contato.</p>
      {erros['contato'] && (
        <p role="alert" className={estilos.erroCampo}>
          {erros['contato']}
        </p>
      )}
      <Campo
        nome="whatsapp"
        rotulo="WhatsApp"
        tipo="tel"
        valor={valores?.whatsapp}
        erro={erros['whatsapp']}
        dica="(31) 99999-8888"
      />
      <Campo
        nome="email"
        rotulo="E-mail"
        tipo="email"
        valor={valores?.email}
        erro={erros['email']}
        dica="contato@empresa.com.br"
      />

      {children}

      <EscolhaEtapas etapas={etapas} aoMudar={setEtapas} />
      {/* `hidden` em vez de tirar da tela: incluir a etapa de volta mantém o que foi personalizado. */}
      <div hidden={!etapas.includes('formulario')}>{secaoPerguntas}</div>
      <div hidden={!etapas.includes('acessos')}>{secaoAcessos}</div>

      <label className={estilos.opcao}>
        <input
          type="checkbox"
          name="enviarConviteDepois"
          defaultChecked={valores?.enviarConviteDepois ?? false}
        />
        Enviar convite depois
      </label>
      <p className={estilos.ajuda}>
        Sem marcar, o convite sai na hora pelo WhatsApp ou e-mail (no horário permitido de envio).
      </p>

      {estado.tipo === 'duplicado' && (
        <div role="alert" className={estilos.alertaDuplicidade}>
          <strong>Este cliente parece já estar cadastrado.</strong>
          <ul>
            {estado.avisos.map((aviso) => (
              <li key={aviso}>{aviso}</li>
            ))}
          </ul>
          <p>Confira a lista de clientes antes de continuar.</p>
        </div>
      )}

      <div className={estilos.acoes}>
        <button type="submit" disabled={pendente} className={estilos.botao}>
          {pendente ? 'Cadastrando…' : 'Cadastrar cliente'}
        </button>
        {estado.tipo === 'duplicado' && (
          <button
            type="submit"
            name="confirmarDuplicidade"
            value="true"
            disabled={pendente}
            className={estilos.botaoSecundario}
          >
            Cadastrar mesmo assim
          </button>
        )}
      </div>
    </form>
  );
}

interface CampoProps {
  readonly nome: string;
  readonly rotulo: string;
  readonly valor: string | undefined;
  readonly erro: string | undefined;
  readonly tipo?: 'text' | 'tel' | 'email';
  readonly dica?: string;
  readonly obrigatorio?: boolean;
}

function Campo({
  nome,
  rotulo,
  valor,
  erro,
  tipo = 'text',
  dica,
  obrigatorio = false,
}: CampoProps) {
  const idErro = `${nome}-erro`;
  return (
    <div className={estilos.campo}>
      <label htmlFor={nome}>
        {rotulo}
        {obrigatorio && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={nome}
        name={nome}
        type={tipo}
        defaultValue={valor}
        placeholder={dica}
        required={obrigatorio}
        maxLength={tipo === 'email' ? 320 : 200}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? idErro : undefined}
        autoComplete="off"
      />
      {erro && (
        <p id={idErro} role="alert" className={estilos.erroCampo}>
          {erro}
        </p>
      )}
    </div>
  );
}

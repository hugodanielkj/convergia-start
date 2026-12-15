import estilos from './visitante.module.css';

/**
 * Entra no modo visitante: a API cria uma demonstração temporária e já abre o painel.
 * Formulário comum (sem JavaScript): a resposta é um redirecionamento com o cookie de sessão.
 */
export function BotaoVisitante() {
  return (
    <form action="/api/visitante/entrar" method="post" className={estilos.formulario}>
      <button type="submit" className={estilos.botao}>
        Conhecer como visitante
      </button>
    </form>
  );
}

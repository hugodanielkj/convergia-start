import type { Metadata } from 'next';
import { BotaoVisitante } from './BotaoVisitante';
import estilos from './visitante.module.css';

export const metadata: Metadata = { title: 'Conhecer o Convergia Start' };

/** Página pública do modo visitante, para divulgar: explica a demonstração e abre uma nova. */
export default function PaginaVisitante() {
  return (
    <main className={estilos.pagina}>
      <h1>Convergia Start</h1>
      <p className={estilos.subtitulo}>
        Conheça o onboarding de clientes da agência por dentro, sem criar conta.
      </p>
      <ul className={estilos.lista}>
        <li>Cadastre um cliente de teste e receba o link do onboarding.</li>
        <li>Abra o link e veja, como o cliente, o formulário, os acessos e os agendamentos.</li>
        <li>Acompanhe tudo pelo painel da agência.</li>
      </ul>
      <BotaoVisitante />
      <p className={estilos.nota}>
        É uma demonstração: nenhuma mensagem é enviada de verdade e tudo é apagado em 24 horas.
      </p>
      <a href="/entrar" className={estilos.secundario}>
        Já tenho conta
      </a>
    </main>
  );
}

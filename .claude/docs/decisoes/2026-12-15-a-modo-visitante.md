# Modo visitante (demonstração sem conta)

- **Data / trilha:** 2026-12-15 / A (PO faz as duas trilhas)
- **Pedido do PO:** quem não tem conta entra como visitante, percorre o sistema, cadastra um cliente de teste, recebe o link e vê o onboarding como o cliente.
- **Decisões do PO:** sandbox temporário (não simulação só no navegador); link só mostrado na tela, sem envio real; demonstração apagada em **24 horas**; botão na tela de login e endereço próprio `/visitante`.
- **Decisão técnica:**
  - Cada visitante ganha uma **agência de demonstração** própria (`Agencia.demonstracaoExpiraEm` preenchido; agência real = `null`), com a configuração padrão, uma pessoa admin "Visitante" e horários de reunião (9h–12h) e captação (14h–18h) de segunda a sábado. Antecedência mínima de 2h, para agendar já no dia seguinte. O isolamento é o mesmo das agências reais (RN-75).
  - `POST /visitante/entrar` cria a demonstração e a sessão (que vence junto com ela) e abre o painel. Limites: 5 demonstrações por IP por hora e no máximo 500 ativas ao mesmo tempo; passou disso, volta para `/entrar?erro=visitante-limite`.
  - **Nada sai para fora:** mensagens da fila são marcadas como enviadas sem chamar WhatsApp/e-mail (`idExterno = "demonstracao"`), sem esperar a janela de envio; avisos internos não mandam e-mail; o calendário não recebe evento.
  - A pessoa "Visitante" tem e-mail no domínio reservado `.invalid`, e o login com Google ignora pessoas de agências de demonstração (um visitante não consegue cadastrar o e-mail de alguém e atrapalhar o login dessa pessoa).
  - Limpeza a cada 15 min apaga as demonstrações vencidas com tudo dentro, numa transação. Agência real nunca entra no filtro.
  - Os limites (24h, 5/h, 500) ficam como constantes do módulo `visitante`, não em `ConfigAgencia`: são do produto, não de uma agência.
- **Clientes de exemplo (pedido do PO, mesmo dia):** a demonstração nasce com 4 clientes, um por fase: convite enviado (Café Aurora), formulário pela metade (Studio Bela Forma), formulário enviado e acessos aguardando a agência (Ótica Visão Clara) e reunião e captação marcadas, com prazo calculado (Pet Shop Amigo Fiel). São criados pelas mesmas rotas da agência e do cliente (`modulos/visitante/exemplos.ts`), para status, etapas, prazo e avisos ficarem coerentes. Se um exemplo falhar, o visitante entra assim mesmo.
- **De passagem:** o botão "Sair" do painel respondia 415 (formulário HTML sem corpo JSON). Corrigido no módulo `auth` aceitando formulário vazio só ali.
- **Motivo:** reaproveita as telas e regras reais (a demonstração é o produto de verdade) sem risco de spam nem de misturar dados com agências reais.

# Etapas escolhidas no cadastro do cliente

- **Data / trilha:** 2026-12-02 / A e B (o PO faz as duas)
- **Contexto:** nem todo cliente precisa das quatro etapas (formulário, acessos, reunião, captação). O PO pediu para escolher, no cadastro, quais ficam no onboarding.
- **Decisão (PO):**
  - No cadastro, as quatro etapas vêm marcadas; cada uma tem um botão "Remover" (e "Incluir" para voltar). Ao menos uma etapa fica.
  - A escolha é só no cadastro (e no novo onboarding de um cliente que já existe). Depois de criado, não muda.
  - Sem captação, o prazo dos primeiros conteúdos (RN-43) conta da **reunião**; sem reunião nem captação, do dia em que o cliente conclui a **última etapa**.
  - Sem reunião, a captação é liberada assim que a etapa anterior termina, **sem** o intervalo mínimo da RN-39.
- **Decisão (técnica):**
  - Não há coluna nova: o onboarding só ganha as linhas de `etapas_onboarding` escolhidas. "Ter a etapa" = ter a linha. Sem linha nenhuma (dado antigo inesperado), valem as quatro.
  - `core`: `validarEtapasEscolhidas`, `criarEtapasIniciais(etapas)`, `liberacaoEtapas(fatos, etapas)` (a seguinte depende da anterior que ficou), `derivarStatus` com `etapas` (sem captação, `em_producao` com a reunião realizada; sem as duas, ao concluir o resto), `baseDoPrazo` e `removerLinhasCom` (a confirmação tira as linhas de reunião/captação que não existem).
  - `PrazoLiberacao.captacaoData` passa a guardar a data de partida do prazo, qualquer que seja. O módulo prazo também reage à reunião e a `onboarding.etapas_mudaram` (o recálculo é idempotente).
  - Reservar numa etapa que o onboarding não tem é recusado (422, RN-06).
- **Pendente:** sem a etapa captação, o cliente não vê o prazo na página (ele aparece só na etapa captação); recebe pela confirmação final.
- **Substitui:** a parte "quatro etapas" da RN-06 e, quando falta a etapa, a base da RN-43 e o bloqueio da RN-39.

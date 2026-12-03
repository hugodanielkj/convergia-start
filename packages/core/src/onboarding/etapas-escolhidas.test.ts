import { describe, expect, it } from 'vitest';
import { baseDoPrazo } from '../prazo/index.js';
import { removerLinhasCom } from '../templates/index.js';
import { criarEtapasIniciais, validarEtapasEscolhidas } from './index.js';

describe('Etapas escolhidas no cadastro (decisão 2026-12-02)', () => {
  it('sem escolha, valem as quatro etapas', () => {
    expect(validarEtapasEscolhidas(undefined)).toEqual({
      ok: true,
      etapas: ['formulario', 'acessos', 'reuniao', 'captacao'],
    });
  });

  it('põe na ordem da jornada e ignora repetidas', () => {
    expect(validarEtapasEscolhidas(['captacao', 'formulario', 'captacao'])).toEqual({
      ok: true,
      etapas: ['formulario', 'captacao'],
    });
  });

  it('exige pelo menos uma etapa', () => {
    expect(validarEtapasEscolhidas([])).toMatchObject({ ok: false });
  });

  it('recusa etapa desconhecida', () => {
    expect(validarEtapasEscolhidas(['formulario', 'contrato'])).toMatchObject({ ok: false });
  });

  it('cria só as etapas escolhidas, todas pendentes', () => {
    expect(criarEtapasIniciais(['acessos', 'reuniao'])).toEqual([
      { tipo: 'acessos', status: 'pendente' },
      { tipo: 'reuniao', status: 'pendente' },
    ]);
  });

  it('RN-43 adaptada: o prazo conta da captação, senão da reunião, senão da conclusão', () => {
    expect(baseDoPrazo(['formulario', 'reuniao', 'captacao'])).toBe('captacao');
    expect(baseDoPrazo(['formulario', 'reuniao'])).toBe('reuniao');
    expect(baseDoPrazo(['formulario', 'acessos'])).toBe('conclusao');
  });

  it('a confirmação tira as linhas das etapas que o onboarding não tem', () => {
    const texto =
      'Oi!\nReunião: {{data_reuniao}}.\nCaptação: {{data_captacao}} ({{local_captacao}}).\nPrazo: {{prazo_liberacao}}';
    expect(removerLinhasCom(texto, ['data_captacao', 'hora_captacao', 'local_captacao'])).toBe(
      'Oi!\nReunião: {{data_reuniao}}.\nPrazo: {{prazo_liberacao}}',
    );
  });
});

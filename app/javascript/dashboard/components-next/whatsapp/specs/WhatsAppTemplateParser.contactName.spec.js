import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import WhatsAppTemplateParser from '../WhatsAppTemplateParser.vue';

const modelo = text => ({
  name: 'retomada',
  language: 'pt_BR',
  category: 'UTILITY',
  components: [{ type: 'BODY', text }],
});
const COM_NOME = 'Olá, {{1}}! Aqui é {{2}} da imobiliária.';
const SEM_NOME = 'Seu boleto vence em {{1}}.';

const montar = async (text, props = {}) => {
  const w = mount(WhatsAppTemplateParser, {
    props: {
      template: modelo(text),
      prefill: { contactName: '', agentName: 'Larissa' },
      askContactName: true,
      ...props,
    },
    slots: {
      actions: `<template #actions="{ sendMessage, disabled, missing }">
        <span data-test-id="falta">{{ missing }}</span>
        <button data-test-id="enviar" :disabled="disabled" @click="sendMessage" />
      </template>`,
    },
  });
  await nextTick();
  return w;
};

const el = (w, id) => w.find(`[data-test-id="${id}"]`);
const enviar = w => el(w, 'enviar');
const desabilitado = w => enviar(w).attributes('disabled') !== undefined;

describe('WhatsAppTemplateParser: nome do contato novo', () => {
  it('a variável do cliente vira o nome do contato', async () => {
    const w = await montar(COM_NOME);
    const campo = el(w, 'pending-variable');
    expect(campo.text()).toContain('Customer name');
    expect(campo.text()).toContain('This will be the contact name');
    expect(el(w, 'extra-contact-name').exists()).toBe(false);
    expect(el(w, 'falta').text()).toBe('Fill in the customer name');
    expect(desabilitado(w)).toBe(true);

    await campo.find('input').setValue('4399');
    expect(desabilitado(w)).toBe(true);

    await campo.find('input').setValue('Maria Souza');
    expect(w.emitted('contactNameInput').at(-1)).toEqual(['Maria Souza']);
    expect(el(w, 'falta').text()).toBe('');
    await enviar(w).trigger('click');
    expect(w.emitted('sendMessage')[0][0].message).toBe(
      'Olá, Maria Souza! Aqui é Larissa da imobiliária.'
    );
  });

  it('sem variável de nome, pede à parte e não entra na mensagem', async () => {
    const w = await montar(SEM_NOME);
    await el(w, 'pending-variable').find('input').setValue('10/12');
    expect(desabilitado(w)).toBe(true);
    expect(el(w, 'falta').text()).toBe('Fill in the customer name');

    const extra = el(w, 'extra-contact-name');
    expect(extra.text()).toContain('Not part of the message');
    await extra.find('input').setValue('Maria');
    expect(w.emitted('contactNameInput').at(-1)).toEqual(['Maria']);
    await enviar(w).trigger('click');
    const enviado = w.emitted('sendMessage')[0][0];
    expect(enviado.message).toBe('Seu boleto vence em 10/12.');
    expect(enviado.templateParams.processed_params.body).toEqual({
      1: '10/12',
    });
  });

  it('modelo sem variáveis também pede o nome', async () => {
    const w = await montar('Temos novidades!');
    expect(el(w, 'extra-contact-name').exists()).toBe(true);
    expect(desabilitado(w)).toBe(true);
  });

  it('traz o nome já digitado, inteiro', async () => {
    const w = await montar(COM_NOME, {
      prefill: { contactName: 'Maria Souza', agentName: 'Larissa' },
    });
    expect(el(w, 'pending-variable').find('input').element.value).toBe(
      'Maria Souza'
    );
    expect(desabilitado(w)).toBe(false);
  });

  it('contato já cadastrado: nada muda', async () => {
    const w = await montar(COM_NOME, {
      askContactName: false,
      prefill: { contactName: 'Maria Souza', agentName: 'Larissa' },
    });
    expect(el(w, 'pending-variable').exists()).toBe(false);
    expect(el(w, 'extra-contact-name').exists()).toBe(false);
    expect(desabilitado(w)).toBe(false);
    expect(w.emitted('contactNameInput')).toBeUndefined();
  });
});

import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import WhatsAppTemplateParser from '../WhatsAppTemplateParser.vue';

const buildTemplate = (text, extraComponents = []) => ({
  name: 'atualizacao_do_processo',
  language: 'pt_BR',
  category: 'UTILITY',
  namespace: 'ns',
  components: [{ type: 'BODY', text }, ...extraComponents],
});

const MIXED_BODY =
  'Olá, {{1}}! Aqui é {{2}}, da Imobiliária Exemplo. Etapa atual do processo: {{3}}';
const AUTO_BODY = 'Olá, {{1}}! Aqui é {{2}}, da Imobiliária Exemplo.';

const PREFILL = { contactName: 'maria souza', agentName: 'Ana Costa' };

const mountParser = async (template, prefill) => {
  const wrapper = mount(WhatsAppTemplateParser, {
    props: { template, ...(prefill ? { prefill } : {}) },
    slots: {
      actions: `<template #actions="{ disabled, sendMessage }">
        <button data-test-id="send" :disabled="disabled" @click="sendMessage">Enviar</button>
      </template>`,
    },
  });
  await nextTick();
  return wrapper;
};

const sendButton = wrapper => wrapper.find('[data-test-id="send"]');

describe('WhatsAppTemplateParser', () => {
  describe('com preenchimento automático (conversa)', () => {
    it('preenche contato e atendente e deixa a etapa vazia', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY), PREFILL);

      expect(wrapper.vm.processedParams.body).toEqual({
        1: 'Maria',
        2: 'Ana',
        3: '',
      });
      expect(wrapper.vm.autoFilledRoles).toEqual({
        1: 'contact',
        2: 'agent',
      });
    });

    it('mostra só o campo que falta, com o trecho do texto como rótulo', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY), PREFILL);

      const pending = wrapper.findAll('[data-test-id="pending-variable"]');
      expect(pending).toHaveLength(1);
      expect(pending[0].text()).toContain('Etapa atual do processo:');
      expect(wrapper.text()).not.toContain('{{1}}');
      expect(
        wrapper.findAll('[data-test-id="auto-filled-variable"]')
      ).toHaveLength(0);
    });

    it('mostra a prévia com os valores aplicados', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY), PREFILL);
      const preview = wrapper.find('[data-test-id="template-preview"]');

      expect(preview.text()).toContain(
        'Olá, Maria! Aqui é Ana, da Imobiliária'
      );
      expect(preview.text()).toContain('{{3}}');
    });

    it('expande os campos automáticos pelo link e permite editar', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY), PREFILL);
      const toggle = wrapper.find('[data-test-id="toggle-auto-filled"]');

      expect(toggle.text()).toBe('Change customer/agent name');
      await toggle.trigger('click');

      const autoFields = wrapper.findAll(
        '[data-test-id="auto-filled-variable"]'
      );
      expect(autoFields).toHaveLength(2);
      await autoFields[0].find('input').setValue('Mariana');
      expect(wrapper.vm.processedParams.body['1']).toBe('Mariana');
    });

    it('habilita Enviar quando tudo foi preenchido sozinho', async () => {
      const wrapper = await mountParser(buildTemplate(AUTO_BODY), PREFILL);

      expect(wrapper.vm.isFormInvalid).toBe(false);
      expect(sendButton(wrapper).attributes('disabled')).toBeUndefined();
    });

    it('envia o payload no mesmo formato, só com os valores preenchidos', async () => {
      const wrapper = await mountParser(buildTemplate(AUTO_BODY), PREFILL);

      await sendButton(wrapper).trigger('click');

      expect(wrapper.emitted('sendMessage')[0][0]).toEqual({
        message: 'Olá, Maria! Aqui é Ana, da Imobiliária Exemplo.',
        templateParams: {
          name: 'atualizacao_do_processo',
          category: 'UTILITY',
          language: 'pt_BR',
          namespace: 'ns',
          processed_params: { body: { 1: 'Maria', 2: 'Ana' } },
        },
      });
    });

    it('mantém Enviar desabilitado enquanto falta variável', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY), PREFILL);

      expect(sendButton(wrapper).attributes('disabled')).toBeDefined();

      await wrapper
        .find('[data-test-id="pending-variable"] input')
        .setValue('Documentação');
      await nextTick();
      expect(sendButton(wrapper).attributes('disabled')).toBeUndefined();
    });

    it('não usa o telefone como nome do contato', async () => {
      const wrapper = await mountParser(buildTemplate(AUTO_BODY), {
        contactName: '+55 11 98888-7777',
        agentName: 'Ana',
      });

      expect(wrapper.vm.processedParams.body).toEqual({ 1: '', 2: 'Ana' });
      expect(wrapper.findAll('[data-test-id="pending-variable"]')).toHaveLength(
        1
      );
      expect(sendButton(wrapper).attributes('disabled')).toBeDefined();
    });
  });

  describe('sem preenchimento automático (Campanhas)', () => {
    it('deixa todas as variáveis vazias, como antes', async () => {
      const wrapper = await mountParser(buildTemplate(MIXED_BODY));

      expect(wrapper.vm.processedParams.body).toEqual({
        1: '',
        2: '',
        3: '',
      });
      expect(wrapper.find('[data-test-id="pending-variable"]').exists()).toBe(
        false
      );
      expect(wrapper.find('[data-test-id="template-preview"]').exists()).toBe(
        false
      );
      expect(wrapper.findAll('input')).toHaveLength(3);
      expect(wrapper.text()).toContain('atualizacao_do_processo');
      expect(sendButton(wrapper).attributes('disabled')).toBeDefined();
    });
  });
});

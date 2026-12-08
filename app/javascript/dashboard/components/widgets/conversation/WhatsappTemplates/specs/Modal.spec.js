import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import Modal from '../Modal.vue';

vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));

// O nome do cliente vem da conversa aberta, a menos que seja passado por prop
// (rascunho do Trama, quando ainda não há conversa).
const prefill = contactName =>
  Modal.computed.templatePrefill.call({
    contactName,
    currentChat: { meta: { sender: { name: 'Da Conversa' } } },
    currentUser: { name: 'Larissa' },
  });

describe('WhatsappTemplates/Modal: nome do cliente', () => {
  it('sem a prop, usa o nome da conversa', () => {
    expect(prefill(Modal.props.contactName.default).contactName).toBe(
      'Da Conversa'
    );
  });

  it('com a prop, usa o nome passado, mesmo vazio', () => {
    expect(prefill('Joana').contactName).toBe('Joana');
    expect(prefill('').contactName).toBe('');
  });
});

describe('WhatsappTemplates/Modal: voltar da etapa de preencher', () => {
  const templates = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    name: `modelo_0${i + 1}`,
    category: 'UTILITY',
    language: 'pt_BR',
    components: [{ type: 'BODY', text: 'Texto' }],
  }));

  it('mantém a busca e a página', async () => {
    const wrapper = mount(Modal, {
      props: { show: true, inboxId: 1 },
      attachTo: document.body,
      global: {
        stubs: {
          'fluent-icon': true,
          'woot-modal': { template: '<div><slot /></div>' },
          WhatsAppTemplateReply: {
            emits: ['resetTemplate'],
            template:
              '<button data-test-id="voltar" @click="$emit(\'resetTemplate\')" />',
          },
        },
        plugins: [
          createStore({
            getters: {
              getSelectedChat: () => ({}),
              getCurrentUser: () => ({}),
              'inboxes/getFilteredWhatsAppTemplates': () => () => templates,
            },
          }),
        ],
      },
    });
    const busca = wrapper.find('[data-test-id="template-search"]');

    await busca.setValue('modelo');
    await wrapper.find('[data-test-id="template-next"]').trigger('click');
    await wrapper.find('[data-test-id="template-option"]').trigger('click');
    await wrapper.find('[data-test-id="voltar"]').trigger('click');

    expect(busca.element.value).toBe('modelo');
    expect(wrapper.find('[data-test-id="template-page"]').text()).toBe(
      'Page 2 of 2'
    );
    expect(document.activeElement).toBe(busca.element);
    wrapper.unmount();
  });
});

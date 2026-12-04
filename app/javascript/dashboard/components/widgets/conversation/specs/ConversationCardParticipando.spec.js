import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import ConversationCard from '../ConversationCard.vue';

// "Minhas" também lista as conversas em que sou participante. A linha avisa em
// texto discreto quando o responsável é outra pessoa (ou ninguém).
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const EU = 7;

const store = createStore({
  getters: {
    getCurrentUserID: () => EU,
    getSelectedChat: () => ({}),
    'inboxes/getInboxes': () => [],
    getSelectedInbox: () => null,
    getCurrentAccountId: () => 1,
    'contacts/getContact': () => () => ({ name: 'Cliente' }),
    'inboxes/getInbox': () => () => ({ id: 3 }),
  },
});

const montar = (chat, props = {}) =>
  mount(ConversationCard, {
    props: { chat: { id: 1, inbox_id: 3, messages: [], ...chat }, ...props },
    global: {
      mocks: {
        $t: (chave, params = {}) =>
          params.name ? `${chave}|${params.name}` : chave,
      },
      plugins: [store],
      stubs: {
        'fluent-icon': true,
        Avatar: true,
        MessagePreview: true,
        InboxName: true,
        TimeAgo: true,
        CardLabels: true,
        CardPriorityIcon: true,
        SLACardLabel: true,
        VoiceCallStatus: true,
        ContextMenu: true,
        ConversationContextMenu: true,
      },
    },
  });

const nota = wrapper => wrapper.find('.trama-lista-participando');

describe('ConversationCard: marcação "Participando"', () => {
  it('mostra "Participando · resp.: X" quando sou participante e o responsável é outro', () => {
    const wrapper = montar({
      participant_ids: [EU, 9],
      meta: {
        sender: { id: 5 },
        assignee: {
          id: 9,
          name: 'Central',
          available_name: 'Central de Atendimento Vendas',
        },
      },
    });

    expect(nota(wrapper).exists()).toBe(true);
    expect(nota(wrapper).text()).toBe(
      'CONVERSATION_PARTICIPANTS.CARD_PARTICIPATING_ASSIGNEE|Central de Atendimento Vendas'
    );
  });

  it('mostra "Participando · sem responsável" quando não há responsável', () => {
    const wrapper = montar({
      participant_ids: [EU],
      meta: { sender: { id: 5 }, assignee: null },
    });

    expect(nota(wrapper).text()).toBe(
      'CONVERSATION_PARTICIPANTS.CARD_PARTICIPATING_UNASSIGNED'
    );
  });

  it('não mostra quando eu sou o responsável', () => {
    const wrapper = montar({
      participant_ids: [EU],
      meta: { sender: { id: 5 }, assignee: { id: EU, name: 'Eu' } },
    });

    expect(nota(wrapper).exists()).toBe(false);
  });

  it('não mostra quando não sou participante (ou o payload não traz participant_ids)', () => {
    const outro = montar({
      participant_ids: [9],
      meta: { sender: { id: 5 }, assignee: { id: 9, name: 'Central' } },
    });
    const semCampo = montar({
      meta: { sender: { id: 5 }, assignee: { id: 9, name: 'Central' } },
    });

    expect(nota(outro).exists()).toBe(false);
    expect(nota(semCampo).exists()).toBe(false);
  });

  it('não mostra no modo compacto (conversas anteriores do contato)', () => {
    const wrapper = montar(
      {
        participant_ids: [EU],
        meta: { sender: { id: 5 }, assignee: { id: 9, name: 'Central' } },
      },
      { compact: true }
    );

    expect(nota(wrapper).exists()).toBe(false);
  });
});

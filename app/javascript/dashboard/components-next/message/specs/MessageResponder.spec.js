import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import Message from '../Message.vue';
import { TEMPO_TOQUE_LONGO_MS } from 'dashboard/composables/useTramaToqueLongo';

vi.mock('dashboard/composables/store', async importOriginal => ({
  ...(await importOriginal()),
  useMapGetter: () => ref(() => ({})),
  useStoreGetters: () => ({ getUISettings: ref({}) }),
  useStore: () => ({ getters: {}, dispatch: vi.fn() }),
}));
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {}, params: {} }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('dashboard/composables', () => ({
  useTrack: vi.fn(),
  useAlert: vi.fn(),
}));
vi.mock(
  'dashboard/modules/conversations/components/MessageContextMenu.vue',
  () => ({
    default: {
      name: 'ContextMenu',
      props: ['isOpen', 'enabledOptions'],
      template: '<div />',
    },
  })
);

const baseProps = {
  id: 1,
  messageType: 0,
  status: 'sent',
  content: 'Oi, veja https://exemplo.test',
  createdAt: 1_760_000_000,
  currentUserId: 1,
  conversationId: 77,
  inboxId: 12,
  inboxSupportsReplyTo: { incoming: true, outgoing: true },
  sender: { id: 9, name: 'Cliente', type: 'contact' },
  senderType: 'Contact',
};

const montar = props =>
  mount(Message, {
    props: { ...baseProps, ...props },
    global: {
      directives: {
        dompurifyHtml: (el, binding) => {
          el.innerHTML = binding.value;
        },
      },
    },
  });

const menu = wrapper => wrapper.findComponent({ name: 'ContextMenu' });
const setinha = wrapper =>
  wrapper.find('[data-testid="trama-setinha-mensagem"]');

const tocar = (elemento, tipo, pontos = [{ clientX: 10, clientY: 10 }]) => {
  const evento = new Event(tipo, { bubbles: true, cancelable: true });
  Object.defineProperty(evento, 'touches', { value: pontos });
  elemento.dispatchEvent(evento);
  return evento;
};

describe('Message.vue: setinha para responder', () => {
  it('abre o menu com a opção de responder, mesmo com texto selecionado', async () => {
    vi.spyOn(window, 'getSelection').mockReturnValue({
      toString: () => 'veja',
    });
    const wrapper = montar();

    await setinha(wrapper).trigger('click');

    expect(menu(wrapper).props('isOpen')).toBe(true);
    expect(menu(wrapper).props('enabledOptions').replyTo).toBe(true);
    vi.restoreAllMocks();
  });

  it('é um botão focável com nome acessível', () => {
    const botao = setinha(montar());

    expect(botao.element.tagName).toBe('BUTTON');
    expect(botao.attributes('tabindex')).toBeUndefined();
    expect(botao.attributes('aria-label')).toBeTruthy();
  });

  it('não existe em mensagem de sistema nem em mensagem não suportada', () => {
    expect(setinha(montar({ messageType: 2 })).exists()).toBe(false);
    expect(
      setinha(montar({ contentAttributes: { isUnsupported: true } })).exists()
    ).toBe(false);
  });

  it('na enviada fica à esquerda, longe da estrela do CRM', () => {
    const wrapper = montar({
      messageType: 1,
      sender: { id: 1, name: 'Agente', type: 'user' },
      senderType: 'User',
    });

    expect(setinha(wrapper).element.parentElement.className).toContain(
      'right-full'
    );
  });
});

describe('Message.vue: toque longo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const balao = wrapper => wrapper.find('[data-bubble-name="text"]').element;

  it('abre o menu depois de segurar e não deixa o soltar virar clique', async () => {
    const wrapper = montar();

    tocar(balao(wrapper), 'touchstart');
    await vi.advanceTimersByTimeAsync(TEMPO_TOQUE_LONGO_MS);

    expect(menu(wrapper).props('isOpen')).toBe(true);
    expect(tocar(balao(wrapper), 'touchend', []).defaultPrevented).toBe(true);
  });

  it('toque curto não abre e o clique segue normal', async () => {
    const wrapper = montar();

    tocar(balao(wrapper), 'touchstart');
    await vi.advanceTimersByTimeAsync(100);
    const solto = tocar(balao(wrapper), 'touchend', []);
    await vi.advanceTimersByTimeAsync(TEMPO_TOQUE_LONGO_MS);

    expect(solto.defaultPrevented).toBe(false);
    expect(menu(wrapper).props('isOpen')).toBe(false);
  });

  it('cancela quando o dedo anda (rolagem)', async () => {
    const wrapper = montar();

    tocar(balao(wrapper), 'touchstart');
    tocar(balao(wrapper), 'touchmove', [{ clientX: 10, clientY: 40 }]);
    await vi.advanceTimersByTimeAsync(TEMPO_TOQUE_LONGO_MS);

    expect(menu(wrapper).props('isOpen')).toBe(false);
  });

  it('não toma o toque longo de um link', async () => {
    const wrapper = montar();

    tocar(wrapper.find('a').element, 'touchstart');
    await vi.advanceTimersByTimeAsync(TEMPO_TOQUE_LONGO_MS);

    expect(menu(wrapper).props('isOpen')).toBe(false);
  });

  it('contextmenu durante o toque (Android) abre o mesmo menu', async () => {
    const wrapper = montar();

    tocar(balao(wrapper), 'touchstart');
    const evento = new Event('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    balao(wrapper).dispatchEvent(evento);
    await wrapper.vm.$nextTick();

    expect(evento.defaultPrevented).toBe(true);
    expect(menu(wrapper).props('isOpen')).toBe(true);
  });

  it('tocar fora fecha o menu', async () => {
    const wrapper = montar();
    tocar(balao(wrapper), 'touchstart');
    await vi.advanceTimersByTimeAsync(TEMPO_TOQUE_LONGO_MS);

    tocar(document.body, 'touchstart');
    await wrapper.vm.$nextTick();

    expect(menu(wrapper).props('isOpen')).toBe(false);
  });
});

import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import TramaRascunhoConversa from '../TramaRascunhoConversa.vue';

const rascunho = ref(null);
const enviando = ref(false);
const enviar = vi.fn();
const trocarCaixa = vi.fn();
let assinaturaLigada = false;

vi.mock('dashboard/composables/useTramaNovaConversa', () => ({
  descartarRascunho: vi.fn(),
  useTramaNovaConversa: () => ({ rascunho, enviando, enviar, trocarCaixa }),
}));
vi.mock('dashboard/composables/store', () => ({
  useMapGetter: () => ref('Ana'),
}));
vi.mock('dashboard/composables/useUISettings', () => ({
  useUISettings: () => ({
    fetchSignatureFlagFromUISettings: () => assinaturaLigada,
    isEditorHotKeyEnabled: tecla => tecla === 'enter',
  }),
}));

const oficial = { id: 1, name: 'Oficial', channelType: 'Channel::Whatsapp' };
const pessoal = { id: 2, name: 'Pessoal', channelType: 'Channel::Api' };

const montar = (dados = {}) => {
  rascunho.value = {
    chave: '5',
    contato: { id: 5, name: 'Joana', phoneNumber: '+5543998112040' },
    caixas: [oficial],
    caixaId: 1,
    nome: '',
    texto: '',
    ...dados,
  };
  return mount(TramaRascunhoConversa, {
    global: {
      stubs: {
        Avatar: true,
        Banner: { template: '<div data-test-id="aviso" />' },
        WhatsappTemplates: {
          name: 'WhatsappTemplates',
          props: ['show', 'inboxId', 'contactName', 'askContactName'],
          template: '<div />',
        },
      },
    },
  });
};

const campo = w => w.find('[data-test-id="trama-rascunho-texto"]');

describe('TramaRascunhoConversa', () => {
  beforeEach(() => {
    assinaturaLigada = false;
  });

  it('oficial fica travado e o + abre o seletor de modelos', async () => {
    const w = montar();
    expect(campo(w).attributes('disabled')).toBeDefined();
    expect(campo(w).attributes('placeholder')).toContain('template message');
    expect(w.find('[data-test-id="aviso"]').exists()).toBe(true);
    expect(w.find('[data-test-id="trama-rascunho-caixa"]').exists()).toBe(
      false
    );

    const modal = w.findComponent({ name: 'WhatsappTemplates' });
    expect(modal.props('show')).toBe(false);
    expect(modal.props('contactName')).toBe('Joana');

    await w.find('[data-test-id="trama-rascunho-mais"]').trigger('click');
    await w.find('[data-test-id="trama-rascunho-modelo"]').trigger('click');
    expect(modal.props('show')).toBe(true);

    modal.vm.$emit('onSend', { message: 'oi', templateParams: {} });
    expect(enviar).toHaveBeenCalledWith({
      modelo: { message: 'oi', templateParams: {} },
    });
  });

  describe('número novo', () => {
    const novo = { id: null, name: '', phoneNumber: '+5543998112040' };
    const nome = w => w.find('[data-test-id="trama-rascunho-nome"]');
    const modal = w => w.findComponent({ name: 'WhatsappTemplates' });
    const botao = (w, id) => w.find(`[data-test-id="trama-rascunho-${id}"]`);
    const naCaixaApi = (dados = {}) =>
      montar({ contato: novo, caixas: [pessoal], caixaId: 2, ...dados });

    beforeEach(() => {
      enviando.value = false;
      enviar.mockClear();
    });

    it('no oficial o painel não muda e o nome vem do modal', async () => {
      const w = montar({ contato: novo });
      expect(nome(w).exists()).toBe(false);
      expect(w.text()).toContain('no messages with this contact');
      expect(modal(w).props('askContactName')).toBe(true);

      await botao(w, 'mais').trigger('click');
      expect(botao(w, 'modelo').attributes('disabled')).toBeUndefined();
      await botao(w, 'modelo').trigger('click');
      expect(modal(w).props('show')).toBe(true);

      modal(w).vm.$emit('contactNameInput', 'Maria Souza');
      await w.vm.$nextTick();
      expect(rascunho.value.nome).toBe('Maria Souza');
      expect(modal(w).props('contactName')).toBe('Maria Souza');
    });

    it('na caixa Api pede o nome e bloqueia texto, emoji e envio', async () => {
      const w = naCaixaApi({ texto: 'Bom dia' });
      expect(nome(w).exists()).toBe(true);
      expect(w.text()).not.toContain('no messages with this contact');
      expect(campo(w).attributes('disabled')).toBeDefined();
      expect(campo(w).attributes('placeholder')).toContain('contact name');
      expect(botao(w, 'emoji').attributes('disabled')).toBeDefined();
      expect(botao(w, 'enviar').attributes('disabled')).toBeDefined();

      await nome(w).setValue('4399');
      expect(
        w.find('[data-test-id="trama-rascunho-nome-ajuda"]').classes()
      ).toContain('is-erro');
      expect(campo(w).attributes('disabled')).toBeDefined();

      await nome(w).setValue('Maria');
      expect(campo(w).attributes('disabled')).toBeUndefined();
      await botao(w, 'enviar').trigger('click');
      expect(enviar).toHaveBeenCalledWith({ texto: 'Bom dia' });
    });

    it('foca o campo ao abrir e ao trocar de contato', async () => {
      const w = naCaixaApi();
      document.body.appendChild(w.element);
      await w.vm.$nextTick();
      rascunho.value = { ...rascunho.value, chave: '+5543900000000' };
      await w.vm.$nextTick();
      await w.vm.$nextTick();
      expect(document.activeElement).toBe(nome(w).element);
      w.element.remove();
    });

    it('contato já cadastrado não ganha campo nem pedido de nome', () => {
      const w = montar({ caixas: [pessoal, oficial], caixaId: 2 });
      expect(nome(w).exists()).toBe(false);
      expect(campo(w).attributes('disabled')).toBeUndefined();
      expect(modal(montar()).props('askContactName')).toBe(false);
    });
  });

  it('caixa Api é livre e envia com Enter', async () => {
    const w = montar({ caixas: [pessoal], caixaId: 2 });
    expect(campo(w).attributes('disabled')).toBeUndefined();
    expect(w.find('[data-test-id="trama-rascunho-mais"]').exists()).toBe(false);
    await campo(w).setValue('Bom dia');
    await campo(w).trigger('keydown', { key: 'Enter' });
    expect(enviar).toHaveBeenCalledWith({ texto: 'Bom dia' });
  });

  it('acrescenta a assinatura quando ligada', async () => {
    assinaturaLigada = true;
    const w = montar({ caixas: [pessoal], caixaId: 2 });
    await campo(w).setValue('Bom dia');
    await w.find('[data-test-id="trama-rascunho-enviar"]').trigger('click');
    expect(enviar.mock.calls[0][0].texto).toMatch(/^Bom dia\n\n--\n\nAna/);
  });

  describe('"Enviar por"', () => {
    const meu = { ...pessoal, name: 'WhatsApp Pessoal - Larissa' };
    const gatilho = w => w.find('[data-test-id="trama-rascunho-caixa"]');
    const lista = w => w.find('[role="listbox"]');
    const opcoes = w => w.findAll('[role="option"]');
    const abrir = async (dados = {}) => {
      const w = montar({ caixas: [oficial, meu], caixaId: 2, ...dados });
      await gatilho(w).trigger('click');
      return w;
    };

    beforeEach(() => {
      enviando.value = false;
      trocarCaixa.mockClear();
    });

    // O script do CRM some com a/button/li que citem "WhatsApp Pessoal" e
    // esconde as caixas alheias por [role=option].
    it('gatilho não é a/button/li e as opções são só o nome', async () => {
      const w = await abrir();
      const el = gatilho(w).element;
      expect(el.tagName).toBe('DIV');
      expect(el.closest('a, button, li')).toBeNull();
      expect(el.getAttribute('role')).toBe('button');
      expect(el.getAttribute('tabindex')).toBe('0');
      expect(gatilho(w).text()).toBe('WhatsApp Pessoal - Larissa');
      expect(w.find('select, option').exists()).toBe(false);

      expect(opcoes(w).map(o => o.element.textContent)).toEqual([
        'Oficial',
        'WhatsApp Pessoal - Larissa',
      ]);
      opcoes(w).forEach(o => {
        expect(o.element.tagName).toBe('LI');
        expect(o.attributes('tabindex')).toBe('0');
        expect(o.find('a, button').exists()).toBe(false);
      });
    });

    it('clicar numa opção troca a caixa e fecha', async () => {
      const w = await abrir();
      await opcoes(w)[0].trigger('click');
      expect(trocarCaixa).toHaveBeenCalledWith(1);
      expect(lista(w).exists()).toBe(false);
    });

    it.each(['Enter', ' '])('tecla "%s" abre e escolhe', async key => {
      const w = montar({ caixas: [oficial, meu], caixaId: 2 });
      await gatilho(w).trigger('keydown', { key });
      expect(lista(w).exists()).toBe(true);
      await opcoes(w)[0].trigger('keydown', { key });
      expect(trocarCaixa).toHaveBeenCalledWith(1);
      expect(lista(w).exists()).toBe(false);
    });

    it('Esc e clique fora fecham', async () => {
      const w = await abrir();
      await opcoes(w)[0].trigger('keydown', { key: 'Escape' });
      expect(lista(w).exists()).toBe(false);

      await gatilho(w).trigger('click');
      document.body.click();
      await w.vm.$nextTick();
      expect(lista(w).exists()).toBe(false);
      expect(trocarCaixa).not.toHaveBeenCalled();
    });

    it('fecha ao trocar de contato', async () => {
      const w = await abrir();
      rascunho.value = { ...rascunho.value, chave: '6' };
      await w.vm.$nextTick();
      expect(lista(w).exists()).toBe(false);
    });

    it('fica desabilitado enquanto envia', async () => {
      const w = await abrir();
      enviando.value = true;
      await w.vm.$nextTick();
      expect(lista(w).exists()).toBe(false);
      expect(gatilho(w).attributes('aria-disabled')).toBe('true');
      await gatilho(w).trigger('click');
      expect(lista(w).exists()).toBe(false);
    });
  });
});

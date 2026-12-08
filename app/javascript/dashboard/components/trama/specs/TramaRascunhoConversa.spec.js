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

const montar = (dados = {}, opcoes = {}) => {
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
    ...opcoes,
    global: {
      stubs: {
        Avatar: true,
        Banner: { template: '<div data-test-id="aviso" />' },
        WhatsappTemplates: {
          name: 'WhatsappTemplates',
          props: ['show', 'inboxId', 'contactName'],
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
    const ajuda = w => w.find('[data-test-id="trama-rascunho-nome-ajuda"]');
    const modal = w => w.findComponent({ name: 'WhatsappTemplates' });
    const botao = (w, id) => w.find(`[data-test-id="trama-rascunho-${id}"]`);

    beforeEach(() => {
      enviando.value = false;
      enviar.mockClear();
    });

    it('pede o nome no lugar do aviso de conversa vazia', () => {
      const w = montar({ contato: novo });
      expect(nome(w).exists()).toBe(true);
      expect(ajuda(w).text()).toContain('New number');
      expect(w.text()).not.toContain('no messages with this contact');
    });

    it('no oficial, o modelo fica bloqueado até o nome valer', async () => {
      const w = montar({ contato: novo });
      await botao(w, 'mais').trigger('click');
      expect(botao(w, 'modelo').attributes('disabled')).toBeDefined();
      expect(w.find('.trama-rascunho-motivo').text()).toContain('contact name');

      await nome(w).setValue('4399');
      expect(ajuda(w).classes()).toContain('is-erro');
      expect(botao(w, 'modelo').attributes('disabled')).toBeDefined();

      await nome(w).setValue('Maria Souza');
      expect(botao(w, 'modelo').attributes('disabled')).toBeUndefined();
      expect(modal(w).props('contactName')).toBe('Maria Souza');
      await botao(w, 'modelo').trigger('click');
      expect(modal(w).props('show')).toBe(true);

      await nome(w).setValue('Joana');
      expect(modal(w).props('contactName')).toBe('Joana');
    });

    it('na caixa Api, texto, emoji e envio ficam bloqueados', async () => {
      const w = montar({
        contato: novo,
        caixas: [pessoal],
        caixaId: 2,
        texto: 'Bom dia',
      });
      expect(campo(w).attributes('disabled')).toBeDefined();
      expect(campo(w).attributes('placeholder')).toContain('contact name');
      expect(botao(w, 'emoji').attributes('disabled')).toBeDefined();
      expect(botao(w, 'enviar').attributes('disabled')).toBeDefined();

      await nome(w).setValue('Maria');
      expect(campo(w).attributes('disabled')).toBeUndefined();
      await botao(w, 'enviar').trigger('click');
      expect(enviar).toHaveBeenCalledWith({ texto: 'Bom dia' });
    });

    it('foca o campo ao abrir e ao trocar de contato', async () => {
      const w = montar({ contato: novo }, { attachTo: document.body });
      await w.vm.$nextTick();
      expect(document.activeElement).toBe(nome(w).element);

      document.activeElement.blur();
      rascunho.value = { ...rascunho.value, chave: '+5543900000000' };
      await w.vm.$nextTick();
      await w.vm.$nextTick();
      expect(document.activeElement).toBe(nome(w).element);
      w.unmount();
    });

    it('contato já cadastrado não ganha o campo', () => {
      const w = montar({ caixas: [pessoal], caixaId: 2 });
      expect(nome(w).exists()).toBe(false);
      expect(campo(w).attributes('disabled')).toBeUndefined();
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

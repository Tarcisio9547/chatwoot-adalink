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

  it('número novo vai sem nome do cliente para o modelo', () => {
    const w = montar({
      contato: { id: null, name: '', phoneNumber: '+5543998112040' },
    });
    expect(
      w.findComponent({ name: 'WhatsappTemplates' }).props('contactName')
    ).toBe('');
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

  it('com mais de uma caixa mostra "Enviar por"', async () => {
    const w = montar({ caixas: [oficial, pessoal] });
    const select = w.find('[data-test-id="trama-rascunho-caixa"]');
    // O CRM esconde o WhatsApp pessoal alheio por [role=option].
    expect(select.findAll('[role="option"]')).toHaveLength(2);
    await select.setValue('2');
    expect(trocarCaixa).toHaveBeenCalledWith(2);
  });
});

import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import ChatListSearch from '../../ChatListSearch.vue';
import ContactAPI from 'dashboard/api/contacts';
import { emitter } from 'shared/helpers/mitt';

const push = vi.fn();
const abrirContato = vi.fn();

vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('dashboard/composables/store.js', () => ({
  useMapGetter: () => ({ value: 7 }),
}));
vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('dashboard/api/contacts', () => ({ default: { search: vi.fn() } }));
vi.mock('dashboard/helper/tramaNovaConversaHelper', async importOriginal => ({
  ...(await importOriginal()),
  isTramaEmbutido: () => true,
}));
vi.mock('dashboard/composables/useTramaNovaConversa', () => ({
  chaveDoContato: contato => String(contato?.id || contato?.phoneNumber || ''),
  useTramaNovaConversa: () => ({
    rascunho: ref(null),
    abrindo: ref(''),
    abrirContato,
  }),
}));

const montar = () =>
  mount(ChatListSearch, {
    attachTo: document.body,
    global: { stubs: { Avatar: true } },
  });

const digitar = async (w, texto) => {
  await w.find('input').setValue(texto);
  await vi.advanceTimersByTimeAsync(500);
  await flushPromises();
};

const achados = payload => ({ data: { payload } });

describe('busca de contatos na lista (embutido no CRM)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    ContactAPI.search.mockResolvedValue(achados([]));
  });
  afterEach(() => vi.useRealTimers());

  it('lista os contatos e clicar abre o contato', async () => {
    ContactAPI.search.mockResolvedValue(
      achados([{ id: 5, name: 'Joana', phone_number: '+5543998112040' }])
    );
    const w = montar();
    await digitar(w, 'jo');
    const linha = w.find('[data-test-id="trama-contato"]');
    expect(linha.text()).toContain('Joana');
    expect(linha.text()).toContain('+5543998112040');
    expect(w.emitted('buscaAtiva')).toEqual([[true]]);
    expect(w.find('form.trama-lista-busca').exists()).toBe(true);

    await linha.trigger('click');
    expect(abrirContato).toHaveBeenCalledWith(
      expect.objectContaining({ id: 5 })
    );
  });

  it('sem resultado orienta a digitar o telefone', async () => {
    const w = montar();
    await digitar(w, 'zz');
    expect(w.find('[data-test-id="trama-contatos-vazio"]').exists()).toBe(true);
    expect(w.find('[data-test-id="trama-contato-numero"]').exists()).toBe(
      false
    );
  });

  it('telefone sem contato oferece conversar, tentando o 9º dígito', async () => {
    const w = montar();
    await digitar(w, '(43) 99811-2040');
    expect(ContactAPI.search.mock.calls.map(call => call[0])).toEqual([
      '43998112040',
      '4398112040',
    ]);
    await w.find('[data-test-id="trama-contato-numero"]').trigger('click');
    expect(abrirContato).toHaveBeenCalledWith({
      id: null,
      name: '',
      phoneNumber: '+5543998112040',
    });
  });

  it('a linha final busca nas mensagens como o Enter', async () => {
    const w = montar();
    await digitar(w, 'ficha');
    await w.find('[data-test-id="trama-buscar-mensagens"]').trigger('click');
    expect(push).toHaveBeenCalledWith({
      name: 'search',
      params: { accountId: 7 },
      query: { q: 'ficha' },
    });
  });

  it('Esc volta a lista e o lápis foca o campo', async () => {
    const w = montar();
    await digitar(w, 'ficha');
    await w.find('input').trigger('keydown', { key: 'Escape' });
    expect(w.find('[data-test-id="trama-contatos"]').exists()).toBe(false);
    expect(w.emitted('buscaAtiva').at(-1)).toEqual([false]);

    emitter.emit('tramaFocarBusca');
    expect(document.activeElement).toBe(w.find('input').element);
    w.unmount();
  });

  it('com a lista recolhida não mostra resultados', async () => {
    const w = montar();
    await digitar(w, 'ficha');
    await w.setProps({ listaRecolhida: true });
    expect(w.find('[data-test-id="trama-contatos"]').exists()).toBe(false);
  });
});

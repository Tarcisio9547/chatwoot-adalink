import ContactAPI from 'dashboard/api/contacts';
import { useAlert } from 'dashboard/composables';
import {
  descartarRascunho,
  useTramaNovaConversa,
} from '../useTramaNovaConversa';

const push = vi.fn();
const dispatch = vi.fn();
let route;

const inboxes = [
  { id: 1, name: 'Oficial', channel_type: 'Channel::Whatsapp' },
  { id: 2, name: 'Pessoal', channel_type: 'Channel::Api' },
  { id: 3, name: 'E-mail', channel_type: 'Channel::Email' },
];

vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
  useRoute: () => route,
}));
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: chave => chave }),
}));
vi.mock('dashboard/composables/store', () => ({
  useStore: () => ({
    getters: {
      getCurrentAccountId: 7,
      getCurrentUser: { id: 99 },
      'inboxes/getInboxes': inboxes,
    },
    dispatch,
  }),
}));
vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('dashboard/api/contacts', () => ({
  default: {
    create: vi.fn(),
    getContactableInboxes: vi.fn(),
    getConversations: vi.fn(),
  },
}));

const contataveis = (sourceOficial = '5543998112040') => ({
  data: {
    payload: [
      {
        source_id: sourceOficial,
        inbox: { id: 1, name: 'Oficial', channel_type: 'Channel::Whatsapp' },
      },
      {
        source_id: 'uuid-pessoal',
        inbox: { id: 2, name: 'Pessoal', channel_type: 'Channel::Api' },
      },
    ],
  },
});

const contato = { id: 5, name: 'Joana', phoneNumber: '+5543998112040' };
const modelo = {
  message: 'Olá, Joana!',
  templateParams: { name: 'retomada' },
};

describe('useTramaNovaConversa', () => {
  let api;

  beforeEach(() => {
    descartarRascunho();
    route = { path: '/app/accounts/7/dashboard', params: {} };
    ContactAPI.getContactableInboxes.mockResolvedValue(contataveis());
    ContactAPI.getConversations.mockResolvedValue({ data: { payload: [] } });
    dispatch.mockImplementation(async action =>
      action === 'contactConversations/create'
        ? { id: 321, account_id: 7 }
        : undefined
    );
    api = useTramaNovaConversa();
  });

  it('com conversa na caixa alvo abre a mais recente, sem rascunho', async () => {
    ContactAPI.getConversations.mockResolvedValue({
      data: {
        payload: [
          { id: 40, inbox_id: 1, last_activity_at: 10, status: 'resolved' },
          { id: 41, inbox_id: 1, last_activity_at: 20, status: 'resolved' },
        ],
      },
    });
    await api.abrirContato(contato);
    expect(push).toHaveBeenCalledWith('/app/accounts/7/conversations/41');
    expect(api.rascunho.value).toBeNull();
  });

  it('na rota da caixa, abre a conversa mantendo a caixa', async () => {
    Object.assign(route, {
      path: '/app/accounts/7/inbox/2',
      params: { inbox_id: '2' },
    });
    ContactAPI.getConversations.mockResolvedValue({
      data: { payload: [{ id: 50, inbox_id: 2, last_activity_at: 1 }] },
    });
    await api.abrirContato(contato);
    expect(push).toHaveBeenCalledWith(
      '/app/accounts/7/inbox/2/conversations/50'
    );
  });

  it('sem conversa na caixa alvo abre rascunho e não cria nada', async () => {
    ContactAPI.getConversations.mockResolvedValue({
      data: { payload: [{ id: 50, inbox_id: 2, last_activity_at: 1 }] },
    });
    await api.abrirContato(contato);
    expect(api.rascunho.value.caixaId).toBe(1);
    expect(api.rascunho.value.caixas.map(c => c.id)).toEqual([1, 2]);
    expect(dispatch).toHaveBeenCalledWith('clearSelectedState');
    expect(dispatch).not.toHaveBeenCalledWith(
      'contactConversations/create',
      expect.anything()
    );
    expect(push).not.toHaveBeenCalled();

    // "Enviar por" uma caixa que já tem conversa abre a conversa.
    await api.trocarCaixa(2);
    expect(push).toHaveBeenCalledWith('/app/accounts/7/conversations/50');
    expect(api.rascunho.value).toBeNull();
  });

  it('se a consulta de conversas falhar, avisa e não abre rascunho', async () => {
    ContactAPI.getConversations.mockRejectedValue(new Error('500'));
    await api.abrirContato(contato);
    expect(api.rascunho.value).toBeNull();
    expect(useAlert).toHaveBeenCalledWith('CONVERSATION.TRAMA_NOVA.ERRO_ABRIR');
  });

  it('modelo no oficial usa o mesmo payload e a mesma action', async () => {
    await api.abrirContato(contato);
    await api.enviar({ modelo });
    expect(dispatch).toHaveBeenCalledWith('contactConversations/create', {
      params: {
        inboxId: 1,
        sourceId: '5543998112040',
        contactId: 5,
        message: {
          content: 'Olá, Joana!',
          template_params: { name: 'retomada' },
        },
        assigneeId: 99,
      },
      isFromWhatsApp: true,
    });
    expect(ContactAPI.create).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/app/accounts/7/conversations/321');
    expect(api.rascunho.value).toBeNull();
  });

  it('oficial não envia texto livre', async () => {
    await api.abrirContato(contato);
    expect(await api.enviar({ texto: 'oi' })).toBe(false);
    expect(dispatch).not.toHaveBeenCalledWith(
      'contactConversations/create',
      expect.anything()
    );
  });

  it('número novo só vira contato no envio', async () => {
    ContactAPI.create.mockResolvedValue({
      data: {
        payload: {
          contact: {
            id: 8,
            name: '5543998112040',
            phone_number: '+5543998112040',
          },
        },
      },
    });
    await api.abrirContato({
      id: null,
      name: '',
      phoneNumber: '+5543998112040',
    });
    expect(ContactAPI.create).not.toHaveBeenCalled();
    expect(ContactAPI.getContactableInboxes).not.toHaveBeenCalled();
    expect(api.rascunho.value.caixas.map(c => c.id)).toEqual([1, 2]);

    api.rascunho.value.nome = '  Maria Souza ';
    await api.enviar({ modelo });
    expect(ContactAPI.create).toHaveBeenCalledWith({
      name: 'Maria Souza',
      phone_number: '+5543998112040',
    });
    expect(dispatch).toHaveBeenCalledWith('contactConversations/create', {
      params: expect.objectContaining({
        contactId: 8,
        inboxId: 1,
        sourceId: '5543998112040',
      }),
      isFromWhatsApp: true,
    });
  });

  it.each(['', ' M ', '43998112040', '+-()'])(
    'número novo com nome "%s" não envia nem cria contato',
    async nome => {
      ContactAPI.create.mockClear();
      dispatch.mockClear();
      Object.assign(route, {
        path: '/app/accounts/7/inbox/2',
        params: { inbox_id: '2' },
      });
      await api.abrirContato({
        id: null,
        name: '',
        phoneNumber: '+5543998112040',
      });
      api.rascunho.value.nome = nome;

      expect(await api.enviar({ texto: 'Bom dia' })).toBe(false);
      await api.trocarCaixa(1);
      expect(await api.enviar({ modelo })).toBe(false);
      expect(ContactAPI.create).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalledWith(
        'contactConversations/create',
        expect.anything()
      );
    }
  );

  it('nome sobrevive à troca de caixa e some ao trocar de contato', async () => {
    const novo = { id: null, name: '', phoneNumber: '+5543998112040' };
    await api.abrirContato(novo);
    api.rascunho.value.nome = 'Maria';
    await api.trocarCaixa(2);
    expect(api.rascunho.value.nome).toBe('Maria');

    // Clicar de novo no mesmo número não perde o que foi digitado.
    await api.abrirContato(novo);
    expect(api.rascunho.value.nome).toBe('Maria');

    await api.abrirContato({ ...novo, phoneNumber: '+5543900000000' });
    expect(api.rascunho.value.nome).toBe('');
    await api.abrirContato(novo);
    expect(api.rascunho.value.nome).toBe('');
  });

  it('erro mantém o rascunho e a nova tentativa não recria o contato', async () => {
    ContactAPI.create.mockResolvedValue({
      data: { payload: { contact: { id: 8, name: 'x' } } },
    });
    await api.abrirContato({
      id: null,
      name: '',
      phoneNumber: '+5543998112040',
    });
    api.rascunho.value.nome = 'Maria';
    dispatch.mockRejectedValueOnce(new Error('falhou'));

    expect(await api.enviar({ modelo })).toBe(false);
    expect(api.rascunho.value.contato.id).toBe(8);
    expect(api.rascunho.value.chave).toBe('+5543998112040');
    expect(useAlert).toHaveBeenCalledWith(
      'COMPOSE_NEW_CONVERSATION.FORM.ERROR_MESSAGE'
    );

    expect(await api.enviar({ modelo })).toBe(true);
    expect(ContactAPI.create).toHaveBeenCalledTimes(1);
  });

  it('duplo clique envia uma vez só', async () => {
    Object.assign(route, {
      path: '/app/accounts/7/inbox/2',
      params: { inbox_id: '2' },
    });
    await api.abrirContato(contato);
    await Promise.all([
      api.enviar({ texto: 'Bom dia' }),
      api.enviar({ texto: 'Bom dia' }),
    ]);
    const envios = dispatch.mock.calls.filter(
      ([action]) => action === 'contactConversations/create'
    );
    expect(envios).toHaveLength(1);
    expect(envios[0][1]).toEqual({
      params: {
        inboxId: 2,
        sourceId: 'uuid-pessoal',
        contactId: 5,
        message: { content: 'Bom dia' },
        assigneeId: 99,
      },
      isFromWhatsApp: false,
    });
  });

  it('a partir de uma conversa aberta, volta à lista antes do rascunho', async () => {
    Object.assign(route, {
      path: '/app/accounts/7/inbox/2/conversations/9',
      params: { inbox_id: '2' },
    });
    await api.abrirContato(contato);
    expect(push).toHaveBeenCalledWith('/app/accounts/7/inbox/2');
    expect(api.rascunho.value.rota).toBe('/app/accounts/7/inbox/2');
  });
});

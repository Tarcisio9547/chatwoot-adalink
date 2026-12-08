import {
  caixasDeWhatsApp,
  caminhoDaLista,
  conversaMaisRecente,
  escolherCaixa,
  normalizarTelefone,
  termoDeBusca,
  variantesNonoDigito,
  nomeValido,
} from '../tramaNovaConversaHelper';

const oficial = { id: 1, name: 'Oficial', channelType: 'Channel::Whatsapp' };
const oficialB = { id: 4, name: 'Vendas', channelType: 'Channel::Whatsapp' };
const pessoal = { id: 2, name: 'Pessoal', channelType: 'Channel::Api' };
const outra = { id: 3, name: 'Outra', channelType: 'Channel::Api' };

describe('normalizarTelefone', () => {
  it('sem DDI ganha +55, inclusive no DDD 55', () => {
    expect(normalizarTelefone('(43) 99811-2040')).toBe('+5543998112040');
    expect(normalizarTelefone('43 3322-1100')).toBe('+554333221100');
    expect(normalizarTelefone('55 99999-8888')).toBe('+5555999998888');
    expect(normalizarTelefone('043 99811-2040')).toBe('+5543998112040');
  });

  it('com DDI mantém o DDI', () => {
    expect(normalizarTelefone('+55 43 99811-2040')).toBe('+5543998112040');
    expect(normalizarTelefone('5543998112040')).toBe('+5543998112040');
    expect(normalizarTelefone('+1 415 555 2671')).toBe('+14155552671');
  });

  it('menos de 10 dígitos ou texto não é telefone', () => {
    expect(normalizarTelefone('99811-2040')).toBeNull();
    expect(normalizarTelefone('Joana 43998112040')).toBeNull();
    expect(normalizarTelefone('')).toBeNull();
  });
});

describe('termoDeBusca e variantes', () => {
  it('telefone com máscara busca só pelos dígitos; nome fica como está', () => {
    expect(termoDeBusca('(43) 99811-2040')).toBe('43998112040');
    expect(termoDeBusca('  Joana ')).toBe('Joana');
  });

  it('tenta o celular com e sem o 9º dígito', () => {
    expect(variantesNonoDigito('+5543998112040')).toEqual(['4398112040']);
    expect(variantesNonoDigito('+554398112040')).toEqual(['43998112040']);
    expect(variantesNonoDigito('+554333221100')).toEqual([]);
    expect(variantesNonoDigito(null)).toEqual([]);
  });
});

describe('escolha da caixa', () => {
  it('só WhatsApp oficial e Api entram', () => {
    const lista = caixasDeWhatsApp([
      pessoal,
      { id: 9, name: 'E-mail', channelType: 'Channel::Email' },
      oficial,
    ]);
    expect(lista.map(c => c.id)).toEqual([1, 2]);
  });

  it('usa a caixa da rota quando é WhatsApp ou Api', () => {
    const caixas = [oficial, pessoal];
    expect(escolherCaixa({ caixas, caixaDaRotaId: '2' })).toBe(pessoal);
  });

  it('rota sem caixa elegível cai na oficial', () => {
    const caixas = [pessoal, oficial];
    expect(escolherCaixa({ caixas })).toBe(oficial);
    expect(escolherCaixa({ caixas, caixaDaRotaId: '77' })).toBe(oficial);
  });

  it('entre várias oficiais, a da conversa mais recente', () => {
    const conversas = [
      { id: 10, inbox_id: 1, last_activity_at: 100 },
      { id: 11, inbox_id: 4, last_activity_at: 200 },
      { id: 12, inbox_id: 2, last_activity_at: 900 },
    ];
    const caixas = [oficial, oficialB, pessoal];
    expect(escolherCaixa({ caixas, conversas })).toBe(oficialB);
  });

  it('sem oficial: a única possível; havendo várias, o atendente escolhe', () => {
    expect(escolherCaixa({ caixas: [pessoal] })).toBe(pessoal);
    expect(escolherCaixa({ caixas: [pessoal, outra] })).toBeNull();
  });

  it('pega a conversa mais recente da caixa', () => {
    const conversas = [
      { id: 10, inbox_id: 1, last_activity_at: 100 },
      { id: 11, inbox_id: 1, last_activity_at: 300 },
      { id: 12, inbox_id: 2, last_activity_at: 900 },
    ];
    expect(conversaMaisRecente(conversas, [1]).id).toBe(11);
    expect(conversaMaisRecente(conversas, [3])).toBeNull();
  });
});

describe('nomeValido', () => {
  it('pede 2 caracteres e alguma letra', () => {
    ['Jo', '  Ana  ', 'José da Silva', 'Ap 12', '李雷'].forEach(nome =>
      expect(nomeValido(nome), nome).toBe(true)
    );
    ['', ' ', 'J', ' J ', '43998112040', '+55 (43)', '..', '🙂🙂'].forEach(
      nome => expect(nomeValido(nome), nome).toBe(false)
    );
    expect(nomeValido(undefined)).toBe(false);
  });
});

describe('caminhoDaLista', () => {
  it.each([
    ['/app/accounts/1/conversations/5', '/app/accounts/1/dashboard'],
    ['/app/accounts/1/inbox/3/conversations/5', '/app/accounts/1/inbox/3'],
    ['/app/accounts/1/label/vip/conversations/5', '/app/accounts/1/label/vip'],
    ['/app/accounts/1/team/2/conversations/5', '/app/accounts/1/team/2'],
    [
      '/app/accounts/1/participating/conversations/5',
      '/app/accounts/1/participating/conversations',
    ],
    [
      '/app/accounts/1/mentions/conversations/5',
      '/app/accounts/1/mentions/conversations',
    ],
    ['/app/accounts/1/dashboard', '/app/accounts/1/dashboard'],
    ['/app/accounts/1/inbox/3', '/app/accounts/1/inbox/3'],
  ])('%s -> %s', (entrada, saida) => {
    expect(caminhoDaLista(entrada)).toBe(saida);
  });
});

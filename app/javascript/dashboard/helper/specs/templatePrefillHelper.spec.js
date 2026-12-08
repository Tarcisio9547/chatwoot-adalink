import {
  PREFILL_ROLES,
  buildPrefillValues,
  getFirstName,
  getVariableLabel,
  humanizeTemplateName,
  inferVariableRole,
  isPhoneLike,
  normalizeText,
} from '../templatePrefillHelper';

const BODY =
  'Olá, {{1}}! Aqui é {{2}}, da Imobiliária Exemplo. Etapa atual do processo: {{3}}';

describe('templatePrefillHelper', () => {
  describe('inferVariableRole', () => {
    it('reconhece saudação antes da variável como contato', () => {
      expect(inferVariableRole(BODY, '1')).toBe(PREFILL_ROLES.CONTACT);
    });

    it('reconhece apresentação antes da variável como atendente', () => {
      expect(inferVariableRole(BODY, '2')).toBe(PREFILL_ROLES.AGENT);
    });

    it('deixa vazio quando o texto antes não é saudação nem apresentação', () => {
      expect(inferVariableRole(BODY, '3')).toBeNull();
    });

    it('aceita variações de saudação, sem acento e caixa', () => {
      expect(inferVariableRole('BOM DIA {{1}}', '1')).toBe(
        PREFILL_ROLES.CONTACT
      );
      expect(inferVariableRole('Prezado Sr. {{1}}, tudo bem?', '1')).toBe(
        PREFILL_ROLES.CONTACT
      );
      expect(inferVariableRole('Oi {{1}}', '1')).toBe(PREFILL_ROLES.CONTACT);
    });

    it('aceita variações de apresentação', () => {
      expect(inferVariableRole('Olá, meu nome é {{1}}.', '1')).toBe(
        PREFILL_ROLES.AGENT
      );
      expect(inferVariableRole('Oi! Sou a {{1}}', '1')).toBe(
        PREFILL_ROLES.AGENT
      );
      expect(inferVariableRole('Olá {{1}}, me chamo {{2}}', '2')).toBe(
        PREFILL_ROLES.AGENT
      );
    });

    it('não confunde palavras que contêm o gatilho', () => {
      expect(inferVariableRole('Valor para {{1}}', '1')).toBeNull();
      expect(inferVariableRole('O pedido foi {{1}}', '1')).toBeNull();
    });

    it('não olha para frases anteriores', () => {
      expect(inferVariableRole('Olá. Vencimento: {{1}}', '1')).toBeNull();
    });
  });

  describe('getVariableLabel', () => {
    it('usa o trecho da frase antes da variável', () => {
      expect(getVariableLabel(BODY, '3')).toBe('Etapa atual do processo:');
    });

    it('retorna vazio quando a variável abre a frase', () => {
      expect(getVariableLabel('{{1}} confirmou a visita', '1')).toBe('');
    });
  });

  describe('getFirstName / isPhoneLike', () => {
    it('pega o primeiro nome com inicial maiúscula', () => {
      expect(getFirstName('  maria da silva ')).toBe('Maria');
      expect(getFirstName('Álvaro Souza')).toBe('Álvaro');
    });

    it('ignora nome que é só telefone', () => {
      expect(isPhoneLike('+55 11 98888-7777')).toBe(true);
      expect(isPhoneLike('(11) 98888-7777')).toBe(true);
      expect(isPhoneLike('Maria 2')).toBe(false);
      expect(getFirstName('+55 11 98888-7777')).toBe('');
      expect(getFirstName('')).toBe('');
      expect(getFirstName(null)).toBe('');
    });
  });

  describe('buildPrefillValues', () => {
    it('preenche contato e atendente e deixa o resto vazio', () => {
      expect(
        buildPrefillValues(BODY, ['1', '2', '3'], {
          contactName: 'joão pereira',
          agentName: 'Ana Costa',
        })
      ).toEqual({
        1: { role: PREFILL_ROLES.CONTACT, value: 'João' },
        2: { role: PREFILL_ROLES.AGENT, value: 'Ana' },
      });
    });

    it('não preenche o contato quando o nome é só telefone', () => {
      const result = buildPrefillValues(BODY, ['1', '2', '3'], {
        contactName: '+55 11 98888-7777',
        agentName: 'Ana',
      });
      expect(result['1']).toBeUndefined();
      expect(result['2']).toEqual({ role: PREFILL_ROLES.AGENT, value: 'Ana' });
    });

    it('sem prefill não preenche nada', () => {
      expect(buildPrefillValues(BODY, ['1', '2', '3'])).toEqual({});
      expect(buildPrefillValues(BODY, ['1', '2', '3'], {})).toEqual({});
    });
  });

  describe('humanizeTemplateName / normalizeText', () => {
    it('troca _ por espaço e põe a primeira letra maiúscula', () => {
      expect(humanizeTemplateName('segunda_via_boleto_envio')).toBe(
        'Segunda via boleto envio'
      );
      expect(humanizeTemplateName('')).toBe('');
    });

    it('remove acento e caixa', () => {
      expect(normalizeText('Atenção CLIENTE')).toBe('atencao cliente');
    });
  });

  describe('getFirstName com apelido do WhatsApp', () => {
    it('tira til e emoji do nome', () => {
      expect(getFirstName('~Ábila Rodrigues 💗')).toBe('Ábila');
      expect(getFirstName('💗 maria clara')).toBe('Maria');
      expect(getFirstName('~ João')).toBe('João');
      expect(getFirstName('Ana💗')).toBe('Ana');
      expect(getFirstName('Ana-Clara Souza')).toBe('Ana-Clara');
    });

    it('fica vazio quando não há nome', () => {
      expect(getFirstName('💗💗')).toBe('');
    });
  });
});

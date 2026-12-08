import Modal from '../Modal.vue';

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

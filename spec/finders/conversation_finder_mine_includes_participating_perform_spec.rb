require 'rails_helper'

# Adalink: a aba "Minhas" (assignee_type=me) e o contador mine_count passam a incluir as conversas em
# que o usuário é participante, além das em que ele é o responsável. Sempre dentro do que o
# PermissionFilterService já libera para o usuário (não amplia acesso). A visão "Participando"
# (conversation_type=participating) passa a trazer só as em que ele participa SEM ser o responsável.
describe ConversationFinder, '#perform' do
  let!(:account) { create(:account) }
  let!(:inbox) { create(:inbox, account: account, enable_auto_assignment: false) }
  let!(:restricted_inbox) { create(:inbox, account: account, enable_auto_assignment: false) }
  let!(:agent) { create(:user, account: account, role: :agent) }
  let!(:central) { create(:user, account: account, role: :agent) }

  let!(:mine) { create(:conversation, account: account, inbox: inbox, assignee: agent) }
  let!(:participating_other_assignee) { create(:conversation, account: account, inbox: inbox, assignee: central) }
  let!(:participating_unassigned) { create(:conversation, account: account, inbox: inbox) }
  let!(:not_participating) { create(:conversation, account: account, inbox: inbox, assignee: central) }
  let!(:restricted_not_participating) { create(:conversation, account: account, inbox: restricted_inbox, assignee: central) }

  before do
    Current.account = account
    create(:inbox_member, user: agent, inbox: inbox)
    create(:inbox_member, user: central, inbox: inbox)
    # O responsável vira participante automaticamente (ParticipationListener); aqui à mão.
    create(:conversation_participant, conversation: mine, account: account, user: agent)
    create(:conversation_participant, conversation: participating_other_assignee, account: account, user: central)
    create(:conversation_participant, conversation: participating_other_assignee, account: account, user: agent)
    create(:conversation_participant, conversation: participating_unassigned, account: account, user: agent)
  end

  def run(user, params)
    described_class.new(user, params).perform
  end

  def ids(user, params)
    run(user, params)[:conversations].map(&:id)
  end

  def give_role(user, permissions)
    role = create(:custom_role, account: account, permissions: permissions)
    AccountUser.find_by(user: user, account: account).update!(role: :agent, custom_role: role)
  end

  describe 'aba Minhas (assignee_type=me)' do
    let(:params) { { assignee_type: 'me', status: 'open' } }

    it 'inclui as que sou responsável e as que só participo, de caixa que posso ver' do
      expect(ids(agent, params)).to contain_exactly(mine.id, participating_other_assignee.id, participating_unassigned.id)
    end

    it 'não inclui conversa em que não participo nem sou responsável, nem de caixa que não posso ver' do
      result = ids(agent, params)

      expect(result).not_to include(not_participating.id)
      expect(result).not_to include(restricted_not_participating.id)
    end

    it 'não inclui a participação quando o papel do usuário não libera a conversa (filtro de permissão vale)' do
      give_role(agent, %w[contact_manage])

      expect(ids(agent, params)).to be_empty
      expect(run(agent, params)[:count][:mine_count]).to eq(0)
    end

    # Não é ampliação: o PermissionFilterService do fork já libera ao agente a conversa em que ele
    # é participante mesmo fora das caixas dele (caso do gestor, commit f6c6ad750). "Minhas" só
    # mostra o que esse filtro já devolvia na lista "Todas".
    it 'agente fora da caixa mas participante: aparece, igual ao que o filtro de permissão já libera' do
      outsider = create(:user, account: account, role: :agent)
      create(:conversation_participant, conversation: restricted_not_participating, account: account, user: outsider)

      all_ids = ids(outsider, { assignee_type: 'all', status: 'open' })
      expect(all_ids).to contain_exactly(restricted_not_participating.id)
      expect(ids(outsider, params)).to eq(all_ids)
    end

    it 'não inclui participação de outra conta' do
      other_account = create(:account)
      create(:account_user, account: other_account, user: agent, role: :agent)
      other_inbox = create(:inbox, account: other_account)
      foreign = create(:conversation, account: other_account, inbox: other_inbox)
      create(:conversation_participant, conversation: foreign, account: other_account, user: agent)

      expect(ids(agent, params)).not_to include(foreign.id)
    end

    it 'mine_count conta responsável e participante, sem contar duas vezes a que sou os dois' do
      count = run(agent, params)[:count]

      expect(count[:mine_count]).to eq(3)
      expect(described_class.new(agent, params).perform_meta_only[:count]).to eq(count)
    end

    it 'mantém Sem responsável e o total como antes' do
      count = run(agent, params)[:count]

      expect(count[:unassigned_count]).to eq(1)
      expect(count[:all_count]).to eq(4)
      expect(ids(agent, { assignee_type: 'unassigned', status: 'open' })).to contain_exactly(participating_unassigned.id)
    end

    it 'para o responsável que não participa de nada além das dele, segue igual' do
      expect(ids(central, params)).to contain_exactly(participating_other_assignee.id, not_participating.id)
    end

    it 'funciona com papel custom de Não atribuídas (lista vem de UNION)' do
      give_role(agent, %w[conversation_unassigned_manage])

      expect(ids(agent, params)).to contain_exactly(mine.id, participating_other_assignee.id, participating_unassigned.id)
      expect(run(agent, params)[:count][:mine_count]).to eq(3)
    end

    it 'funciona com papel custom de Minhas (conversation_participating_manage)' do
      give_role(agent, %w[conversation_participating_manage])

      expect(ids(agent, params)).to contain_exactly(mine.id, participating_other_assignee.id, participating_unassigned.id)
    end

    it 'administrador: mesmo comportamento' do
      admin = create(:user, account: account, role: :administrator)
      create(:conversation_participant, conversation: not_participating, account: account, user: admin)

      expect(ids(admin, params)).to contain_exactly(not_participating.id)
      expect(run(admin, params)[:count][:mine_count]).to eq(1)
    end
  end

  # O Trama põe o gestor como participante de toda conversa do WhatsApp pessoal marcada como
  # cliente (caixas Channel::Api, iguais às do Evolution). Essa participação não entra em "Minhas".
  describe 'aba Minhas com caixas Channel::Api e Channel::Whatsapp' do
    let(:params) { { assignee_type: 'me', status: 'open' } }
    # Um helper só (limite de memoized helpers): caixas, conversas e participações.
    let!(:box) do
      api_inbox = create(:channel_api, account: account).inbox
      whatsapp_inbox = create(:channel_whatsapp, account: account, sync_templates: false, validate_provider_config: false).inbox
      [api_inbox, whatsapp_inbox].each { |member_inbox| create(:inbox_member, user: agent, inbox: member_inbox) }
      conversations = {
        api_participating: create(:conversation, account: account, inbox: api_inbox, assignee: central),
        whatsapp_participating: create(:conversation, account: account, inbox: whatsapp_inbox, assignee: central),
        api_mine: create(:conversation, account: account, inbox: api_inbox, assignee: agent)
      }
      conversations.slice(:api_participating, :whatsapp_participating).each_value do |conversation|
        create(:conversation_participant, conversation: conversation, account: account, user: agent)
      end
      conversations
    end

    it 'participante em caixa Channel::Api NÃO entra em Minhas nem no mine_count' do
      result = run(agent, params)

      expect(result[:conversations].map(&:id)).not_to include(box[:api_participating].id)
      expect(result[:count][:mine_count]).to eq(5)
    end

    it 'participante em caixa Channel::Whatsapp entra' do
      expect(ids(agent, params)).to include(box[:whatsapp_participating].id)
    end

    it 'conversa atribuída a mim em caixa Channel::Api continua entrando' do
      expect(ids(agent, params)).to include(box[:api_mine].id)
    end

    it 'lista e contador batem: as 3 de antes + WhatsApp participando + Api atribuída' do
      expect(ids(agent, params)).to contain_exactly(mine.id, participating_other_assignee.id, participating_unassigned.id,
                                                    box[:whatsapp_participating].id, box[:api_mine].id)
      expect(described_class.new(agent, params).perform_meta_only[:count][:mine_count]).to eq(5)
    end

    it 'visão Participando segue com todas as participações, inclusive Channel::Api' do
      expect(ids(agent, { conversation_type: 'participating', status: 'open' }))
        .to contain_exactly(participating_other_assignee.id, participating_unassigned.id, box[:api_participating].id, box[:whatsapp_participating].id)
    end
  end

  describe 'visão Participando (conversation_type=participating)' do
    it 'traz só as que participo sem ser o responsável' do
      result = ids(agent, { conversation_type: 'participating', status: 'open' })

      expect(result).to contain_exactly(participating_other_assignee.id, participating_unassigned.id)
      expect(result).not_to include(mine.id)
    end

    it 'com a aba Minhas, idem (não repete as minhas)' do
      result = ids(agent, { conversation_type: 'participating', assignee_type: 'me', status: 'open' })

      expect(result).to contain_exactly(participating_other_assignee.id, participating_unassigned.id)
    end
  end
end

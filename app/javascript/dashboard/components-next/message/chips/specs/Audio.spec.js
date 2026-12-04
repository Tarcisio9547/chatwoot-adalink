import { mount, flushPromises } from '@vue/test-utils';
import Audio from '../Audio.vue';

// O ícone carrega SVG por classe; aqui só importa o player.
vi.mock('next/icon/Icon.vue', () => ({
  default: { name: 'Icon', template: '<i />' },
}));

const DATA_URL =
  'https://cable.tramaapp.com.br/rails/active_storage/blobs/redirect/abc/audio.mp3';

const montar = () =>
  mount(Audio, {
    props: { attachment: { dataUrl: DATA_URL, fileType: 'audio' } },
  });

const fonteAtual = wrapper => wrapper.find('audio').attributes('src');

describe('Audio (chip do player)', () => {
  let load;
  let play;

  beforeEach(() => {
    vi.useFakeTimers();
    load = vi
      .spyOn(window.HTMLMediaElement.prototype, 'load')
      .mockImplementation(() => {});
    play = vi
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(
      () => {}
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('usa o endereço do anexo direto no <audio>, sem marca de nova tentativa', () => {
    const wrapper = montar();
    const src = fonteAtual(wrapper);
    expect(src.startsWith(DATA_URL)).toBe(true);
    expect(src).toContain('t=');
    expect(src).not.toContain('tentativa=');
  });

  it('quando o arquivo ainda não existe (erro), tenta de novo sozinho com espera crescente', async () => {
    const wrapper = montar();
    const audio = wrapper.find('audio');

    await audio.trigger('error');
    vi.advanceTimersByTime(999);
    await flushPromises();
    expect(fonteAtual(wrapper)).not.toContain('tentativa=');

    vi.advanceTimersByTime(1);
    await flushPromises();
    expect(fonteAtual(wrapper)).toContain('tentativa=1');
    expect(load).toHaveBeenCalledTimes(1);

    await audio.trigger('error');
    vi.advanceTimersByTime(2000);
    await flushPromises();
    expect(fonteAtual(wrapper)).toContain('tentativa=2');
  });

  it('para de tentar sozinho depois de 4 tentativas', async () => {
    const wrapper = montar();
    const audio = wrapper.find('audio');
    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await audio.trigger('error');
      vi.advanceTimersByTime(60000);
      // eslint-disable-next-line no-await-in-loop
      await flushPromises();
    }
    expect(load).toHaveBeenCalledTimes(4);
    expect(fonteAtual(wrapper)).toContain('tentativa=4');
  });

  it('no play, se a fonte falhou, recarrega antes de tocar', async () => {
    const wrapper = montar();
    const el = wrapper.find('audio').element;
    Object.defineProperty(el, 'networkState', {
      configurable: true,
      get: () => 3,
    });

    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(fonteAtual(wrapper)).toContain('tentativa=1');
    expect(load).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('no play com a fonte boa, só toca (não recarrega)', async () => {
    const wrapper = montar();
    const el = wrapper.find('audio').element;
    Object.defineProperty(el, 'networkState', {
      configurable: true,
      get: () => 1,
    });

    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(load).not.toHaveBeenCalled();
    expect(play).toHaveBeenCalledTimes(1);
    expect(fonteAtual(wrapper)).not.toContain('tentativa=');
  });

  it('se o navegador recusar tocar, o botão volta para "play"', async () => {
    play.mockRejectedValueOnce(new Error('NotSupportedError'));
    const wrapper = montar();

    await wrapper.find('button').trigger('click');
    await flushPromises();

    expect(wrapper.findAll('i').length).toBeGreaterThan(0);
    // isPlaying voltou a false: o template mostra o ícone de play
    expect(wrapper.vm.$.setupState.isPlaying).toBe(false);
  });
});

// Trama: toque longo para abrir o menu da mensagem no celular/tablet. O iOS
// Safari não dispara `contextmenu`, então o tempo é contado por aqui.
import { onBeforeUnmount } from 'vue';

export const TEMPO_TOQUE_LONGO_MS = 500;
const TOLERANCIA_PX = 10;
// Elementos com gesto próprio (link, botões e barra do áudio, vídeo): o toque
// longo neles continua sendo do navegador.
const COM_GESTO_PROPRIO =
  'a, button, input, textarea, select, video, [contenteditable="true"]';

export function useTramaToqueLongo(aoSegurar) {
  let espera = null;
  let inicio = null;
  let abriu = false;

  const parar = () => {
    clearTimeout(espera);
    espera = null;
  };

  const cancelar = () => {
    parar();
    inicio = null;
    abriu = false;
  };

  // Dispara uma vez por toque (pelo tempo ou pelo `contextmenu` do Android).
  const disparar = () => {
    if (!inicio || abriu) return;
    parar();
    abriu = true;
    aoSegurar(inicio);
  };

  const onTouchstart = event => {
    cancelar();
    if (event.touches.length !== 1) return;
    if (event.target.closest?.(COM_GESTO_PROPRIO)) return;

    const { clientX, clientY } = event.touches[0];
    inicio = { x: clientX, y: clientY };
    espera = setTimeout(disparar, TEMPO_TOQUE_LONGO_MS);
  };

  const onTouchmove = event => {
    if (!inicio || abriu) return;
    const { clientX, clientY } = event.touches[0];
    const andou = Math.hypot(clientX - inicio.x, clientY - inicio.y);
    // dedo andou (rolagem) ou entrou um segundo dedo (zoom)
    if (event.touches.length > 1 || andou > TOLERANCIA_PX) cancelar();
  };

  const onTouchend = event => {
    // Já abriu o menu: soltar o dedo não pode virar clique (abrir a imagem) nem
    // tirar o foco do menu.
    if (abriu && event.cancelable) event.preventDefault();
    cancelar();
  };

  onBeforeUnmount(cancelar);

  return {
    tocando: () => inicio !== null,
    disparar,
    onTouchstart,
    onTouchmove,
    onTouchend,
    onTouchcancel: cancelar,
  };
}

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web/LoadSkiaWeb';

let carga = null;

// Solo web: descarga canvaskit.wasm desde /public antes de dibujar la escena. Una sola vez: _layout la adelanta
// y la escena la espera.
export function cargarSkiaWeb() {
  carga ??= LoadSkiaWeb({
    locateFile: (archivo) => archivo.endsWith('.wasm') ? '/canvaskit.wasm' : archivo,
  });
  return carga;
}

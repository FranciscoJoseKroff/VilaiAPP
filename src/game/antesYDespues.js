// Qué cambia al construir o mejorar un edificio: «Madera: +0,4 → +0,8 por segundo».
// Es lógica pura, sin interfaz, para poder probarla con node --test.
import { capacidadDeNivel } from './cerebro.js';
import { describirEdificio } from './format.js';

const NOMBRES = { madera: 'Madera', comida: 'Comida', oro: 'Oro', trigo: 'Trigo', harina: 'Harina', pan: 'Pan', hierro: 'Hierro' };

// Último nivel que cambia algo. `nivelUtil` no limita lo guardado (eso es maxNivel): solo evita ofrecer mejoras vacías.
export function nivelTope(info) {
  return info.maxNivel ?? info.nivelUtil ?? Infinity;
}

const decimal = (valor) => Number(valor.toFixed(2)).toString().replace('.', ',');
const entero = (valor) => String(Math.round(valor)).replace(/\B(?=(\d{3})+$)/g, '.');
const enLista = (nombres) => (nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]);

// `paso(valorEn)` escribe el valor de hoy y el del nivel siguiente; valorEn(nivel) da el texto de un nivel.
function frase(info, edificio, aldea, capacidades, paso) {
  const nivel = edificio?.nivel || 0;
  const porNivel = (base) => paso((n) => `+${decimal(base * n)}`);
  const porCiento = (base) => paso((n) => `+${decimal(base * n * 100)} %`);

  if (info.efectoCapacidad) {
    const [principal, ...otros] = Object.entries(info.efectoCapacidad);
    const eficiencia = (edificio?.integridad ?? 100) / 100; // un almacén dañado guarda menos
    const suma = (n) => (capacidadDeNivel(info, principal[1], n) - capacidadDeNivel(info, principal[1], nivel)) * eficiencia;
    const espacio = paso((n) => entero((capacidades[principal[0]] || 0) + suma(n)));
    // En la lista van juntos los recursos que suman lo mismo; hoy todos suman igual que el principal.
    return `Espacio de ${principal[0]}: ${espacio} (y +${entero(suma(nivel + 1))} de ${enLista(otros.map(([recurso]) => recurso))})`;
  }
  if (info.efectoPoblacion) {
    const sinCasa = Number(aldea?.poblacionMaxima || 0) - (edificio?.contribucionPoblacion ?? info.efectoPoblacion * nivel);
    return `Lugar para vivir: ${paso((n) => String(sinCasa + info.efectoPoblacion * n))} aldeanos`;
  }
  if (info.efectoTasa) {
    const tasas = [info.efectoTasa, info.efectoTasaSecundario].filter(Boolean)
      .map(({ recurso, base }, i) => `${i ? recurso : NOMBRES[recurso]}: ${porNivel(base)}`);
    return `${tasas.join(' · ')} por segundo`;
  }
  if (info.receta) return `${NOMBRES[info.receta.salida]}: ${paso((n) => decimal(info.receta.tasa * n), 'hasta ')} por segundo`;
  if (info.produccionPorMinero) {
    const { entrada, salida, produccion } = info.produccionPorMinero;
    return `${NOMBRES[salida]} por minero: ${paso((n) => decimal(produccion * n))} por segundo (gasta ${entrada})`;
  }
  if (info.efectoProduccionGeneral) return `Toda la producción: ${porCiento(info.efectoProduccionGeneral)}`;
  if (info.efectoVelocidadInvestigacion) return `Investigas ${porCiento(info.efectoVelocidadInvestigacion)} más rápido`;
  if (info.avisoEventoSegundos) {
    return `Aviso del evento: ${paso((n) => String(info.avisoEventoSegundos * n))} s antes · guardias ${porCiento(info.multiplicadorGuardia)}`;
  }
  // Solo queda el Centro de Investigación.
  if (nivel === 0) return 'Abre el árbol de investigación';
  if (nivel >= nivelTope(info)) return 'Ya hace todo lo que puede.';
  return nivel === 1 ? 'Permite construir la Biblioteca' : describirEdificio(info);
}

// `edificio`: el que ya existe, o undefined si falta construirlo. Devuelve el texto y la versión para el lector de pantalla.
export function antesYDespues(info, edificio, aldea, capacidades = {}) {
  const nivel = edificio?.nivel || 0;
  const escribir = (unir) => frase(info, edificio, aldea, capacidades, (valorEn, prefijo = '') => {
    if (nivel === 0) return `${prefijo}${valorEn(1)}`;
    if (nivel >= nivelTope(info)) return `${prefijo}${valorEn(nivel)}`;
    return unir(`${prefijo}${valorEn(nivel)}`, valorEn(nivel + 1));
  });
  const voz = escribir((antes, despues) => `de ${antes} a ${despues}`);
  const esValorBase = !info.efectoCapacidad && !info.efectoPoblacion && /\d/.test(voz);
  return {
    texto: escribir((antes, despues) => `${antes} → ${despues}`),
    voz: esValorBase ? `${voz}, sin contar estación ni bonos` : voz,
  };
}

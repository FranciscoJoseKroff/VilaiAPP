const { semillaDe, aleatorio } = require('./tiempo');
const { caracterValido, completarCaracter, heredarCaracter } = require('./caracter');
const { nombreLibre } = require('./nombres');

const CICLO_VIDA = Object.freeze({
  ninez: 6,
  vejez: 50,
  esperanza: Object.freeze([62, 82]),
});
const COMIDA_POR_NINO_ANUAL = 1;
// Sin este tope, agrandar el granero exigiría cada vez más comida para nacer.
const COMIDA_MAXIMA_PARA_NACER = 1000;
const PROBABILIDAD_NACIMIENTO_ANUAL = 0.25;
const RASGOS_NACIMIENTO = Object.freeze([
  'polivalente',
  'maderero',
  'hortelano',
  'minero',
  'guardian',
]);

// Nombres que no conviene repetir: los de los vivos y los de quienes murieron hace poco. Si un anciano
// muere y el mismo año llega un forastero con su nombre, la crónica y el linaje parecen la misma persona.
const ANIOS_SIN_REPETIR_NOMBRE = 5;
function nombresOcupados(aldea, anio) {
  return [
    ...(aldea.aldeanos || []).map((aldeano) => aldeano.nombre),
    ...(aldea.difuntos || [])
      .filter((difunto) => Number(difunto.fallecioAnio) >= anio - ANIOS_SIN_REPETIR_NOMBRE)
      .map((difunto) => difunto.nombre),
  ];
}

// shortcut: se guardan los últimos 200 difuntos; subir el tope si las partidas largas lo necesitan.
const MAX_DIFUNTOS = 200;
const NOMBRES_ETAPA = Object.freeze({
  nino: 'Niño',
  adulto: 'Adulto',
  anciano: 'Anciano',
});

function identidadAldeano(aldeano, indice) {
  return String(aldeano?._id ?? aldeano?.id ?? `${aldeano?.nombre || 'aldeano'}:${indice}`);
}

function semillaAldea(aldea) {
  return semillaDe(String(aldea?._id ?? aldea?.id ?? aldea?.usuario ?? 'aldea'));
}

function edadInicial(aldea, aldeano, indice = 0) {
  return 15 + Math.floor(aleatorio(semillaAldea(aldea), `edad-inicial:${identidadAldeano(aldeano, indice)}`) * 26);
}

function esperanzaDeVida(aldea, aldeano, indice = 0) {
  const [minimo, maximo] = CICLO_VIDA.esperanza;
  const rango = maximo - minimo + 1;
  return minimo + Math.floor(aleatorio(semillaAldea(aldea), `esperanza:${identidadAldeano(aldeano, indice)}`) * rango);
}

function etapaVida(valor) {
  const edad = Number(typeof valor === 'object' && valor !== null
    ? (valor.edadAnios ?? valor.edad ?? 18)
    : valor ?? 18);
  if (!Number.isFinite(edad)) return 'adulto';
  if (edad < CICLO_VIDA.ninez) return 'nino';
  if (edad < CICLO_VIDA.vejez) return 'adulto';
  return 'anciano';
}

function multiplicadorProduccion(aldeano) {
  const etapa = etapaVida(aldeano);
  if (etapa === 'nino') return 0;
  return (etapa === 'anciano' ? 0.8 : 1)
    * (Number(aldeano?.dueloAniosRestantes || 0) > 0 ? 0.95 : 1);
}

// Experiencia por oficio: años trabajados en cada uno (se guardan por separado, cambiar no la borra).
const OFICIOS_EXPERIENCIA = Object.freeze(['lenador', 'agricultor', 'minero', 'guardia']);
const NIVELES_OFICIO = Object.freeze([
  Object.freeze({ nombre: 'Aprendiz', anios: 0 }),
  Object.freeze({ nombre: 'Oficial', anios: 2 }),
  Object.freeze({ nombre: 'Diestro', anios: 5 }),
  Object.freeze({ nombre: 'Experto', anios: 10 }),
  Object.freeze({ nombre: 'Maestro', anios: 18 }),
]);
const BONO_EXPERIENCIA_POR_NIVEL = 0.05;
const NOMBRES_OFICIO = Object.freeze({ lenador: 'leñador', agricultor: 'agricultor', minero: 'minero', guardia: 'guardia' });

function nivelOficio(anios) {
  let nivel = 0;
  for (let indice = 1; indice < NIVELES_OFICIO.length; indice += 1) {
    if (Number(anios || 0) >= NIVELES_OFICIO[indice].anios) nivel = indice;
  }
  return nivel;
}

function experienciaEn(aldeano, trabajo = aldeano?.trabajo) {
  return Math.max(0, Math.floor(Number(aldeano?.experiencia?.[trabajo] || 0)));
}

// Bono de producción (o de eficacia, en el guardia) por el nivel en ese oficio: 0 a +20 %.
function bonoExperiencia(aldeano, trabajo = aldeano?.trabajo) {
  if (!OFICIOS_EXPERIENCIA.includes(trabajo)) return 0;
  return nivelOficio(experienciaEn(aldeano, trabajo)) * BONO_EXPERIENCIA_POR_NIVEL;
}

function normalizarExperiencia(experiencia) {
  const resultado = {};
  for (const oficio of OFICIOS_EXPERIENCIA) {
    const anios = Number(experiencia?.[oficio]);
    resultado[oficio] = Number.isFinite(anios) && anios > 0 ? Math.floor(anios) : 0;
  }
  return resultado;
}

// Memoria por oficio: lección de cada oficio entre −tope y +tope, inspirada en cómo la mosca de la fruta
// aprende qué le sirvió (FlyWire, Nature 2024). Se actualiza una vez al año, igual en la app y el servidor.
const MEMORIA_OFICIO = Object.freeze({ tope: 0.12, paso: 0.04, olvido: 0.7, lleno: 0.95, escaso: 0.25 });
const RECURSO_OFICIO = Object.freeze({ lenador: 'madera', agricultor: 'comida', minero: 'hierro' });

function redondearMemoria(valor) {
  const limitado = Math.max(-MEMORIA_OFICIO.tope, Math.min(MEMORIA_OFICIO.tope, valor));
  // Bajo 0,001 se da por olvidado: redondear 0,0007 daría 0,001 para siempre.
  return Math.abs(limitado) < 0.001 ? 0 : Math.round(limitado * 1000) / 1000;
}

function normalizarMemoria(memoria) {
  const resultado = {};
  for (const oficio of OFICIOS_EXPERIENCIA) {
    const valor = Number(memoria?.[oficio]);
    resultado[oficio] = Number.isFinite(valor) ? redondearMemoria(valor) : 0;
  }
  return resultado;
}

// El oficio al que se le cuenta el año. El año cierra en invierno, cuando casi todos hacen guardia: ese turno
// solo cuenta si es su vocación, si lo puso el jugador o si no tuvo otro oficio.
function oficioDelAnio({ trabajo, ultimoOficio, rasgo, modoTrabajo } = {}) {
  const deTurno = trabajo === 'guardia' && rasgo !== 'guardian' && modoTrabajo !== 'manual';
  if (OFICIOS_EXPERIENCIA.includes(trabajo) && !deTurno) return trabajo;
  return OFICIOS_EXPERIENCIA.includes(ultimoOficio) ? ultimoOficio : trabajo;
}

// Olvida un 30 % y aprende del año: si el almacén de su recurso terminó lleno, trabajó de más (baja);
// si terminó escaso, hizo falta (sube). Sin capacidad conocida solo olvida.
function memoriaTrasAnio(aldeano, recursos = {}, capacidades = {}) {
  const memoria = normalizarMemoria(aldeano?.memoria);
  for (const oficio of OFICIOS_EXPERIENCIA) memoria[oficio] *= MEMORIA_OFICIO.olvido;
  const oficio = oficioDelAnio(aldeano);
  const recurso = RECURSO_OFICIO[oficio];
  const capacidad = Number(capacidades?.[recurso]);
  if (recurso && Number.isFinite(capacidad) && capacidad > 0) {
    const llenado = Number(recursos?.[recurso] || 0) / capacidad;
    if (llenado >= MEMORIA_OFICIO.lleno) memoria[oficio] -= MEMORIA_OFICIO.paso;
    else if (llenado < MEMORIA_OFICIO.escaso) memoria[oficio] += MEMORIA_OFICIO.paso;
  }
  for (const oficio of OFICIOS_EXPERIENCIA) memoria[oficio] = redondearMemoria(memoria[oficio]);
  return memoria;
}

// Memoria compartida: lo que la aldea recuerda de un desastre que no pudo defender por falta de recursos.
// Los crea la app al resolver el evento (eventEffects.js); aquí se olvidan y se suman, igual en la app y el servidor.
const RECUERDOS_ALDEA = Object.freeze({ valor: 0.08, tope: 0.12, maximo: 5 });

function olvidarRecuerdos(recuerdos) {
  return (Array.isArray(recuerdos) ? recuerdos : [])
    .filter((recuerdo) => OFICIOS_EXPERIENCIA.includes(recuerdo?.oficio) && Number.isFinite(Number(recuerdo?.valor)))
    .map((recuerdo) => ({ ...recuerdo, valor: Number(recuerdo.valor) * MEMORIA_OFICIO.olvido }))
    // Se filtra antes de redondear: 0,0007 redondeado daría 0,001 y el recuerdo no se iría nunca.
    .filter((recuerdo) => recuerdo.valor >= 0.001)
    .map((recuerdo) => ({ ...recuerdo, valor: Math.round(recuerdo.valor * 1000) / 1000 }))
    .slice(-RECUERDOS_ALDEA.maximo);
}

function recuerdoEn(recuerdos, oficio) {
  const suma = (Array.isArray(recuerdos) ? recuerdos : [])
    .filter((recuerdo) => recuerdo?.oficio === oficio)
    .reduce((total, recuerdo) => total + (Number(recuerdo.valor) || 0), 0);
  return Math.min(RECUERDOS_ALDEA.tope, suma);
}

function asegurarAldeaVida(aldea) {
  if (!aldea || typeof aldea !== 'object') return aldea;
  const aldeanos = (aldea.aldeanos || []).map((aldeano, indice) => {
    const edadGuardada = Number(aldeano.edadAnios);
    const edadAnios = Number.isInteger(edadGuardada) && edadGuardada >= 0
      ? edadGuardada
      : edadInicial(aldea, aldeano, indice);
    const esperanzaGuardada = Number(aldeano.esperanza);
    const esperanza = Number.isInteger(esperanzaGuardada)
      && esperanzaGuardada >= CICLO_VIDA.esperanza[0]
      && esperanzaGuardada <= CICLO_VIDA.esperanza[1]
      ? esperanzaGuardada
      : esperanzaDeVida(aldea, aldeano, indice);
    // Id estable para el árbol familiar: el id temporal de un recién nacido se pierde al guardarlo.
    // Se calcula antes que el carácter, que depende de él.
    const linajeId = aldeano.linajeId || identidadAldeano(aldeano, indice);
    const resultado = {
      ...aldeano,
      edadAnios,
      esperanza,
      edad: edadAnios,
      familiaId: aldeano.familiaId || `familia-${identidadAldeano(aldeano, indice)}`,
      linajeId,
      // Carácter (`rasgos`): 2 rasgos del catálogo de caracter.js, deterministas según el linajeId.
      rasgos: caracterValido(aldeano.rasgos)
        ? aldeano.rasgos
        : completarCaracter(aldeano.rasgos, (n) => aleatorio(semillaAldea(aldea), `caracter:${linajeId}:${n}`)),
      padres: Array.isArray(aldeano.padres) ? aldeano.padres.slice(0, 2).map(String) : [],
      dueloAniosRestantes: Math.min(1, Math.max(0, Number(aldeano.dueloAniosRestantes || 0))),
      experiencia: normalizarExperiencia(aldeano.experiencia),
      memoria: normalizarMemoria(aldeano.memoria),
    };
    if (etapaVida(edadAnios) === 'nino') {
      resultado.trabajo = 'libre';
      resultado.estado = 'descansando';
      resultado.decision = null;
      resultado.pensamientoActual = 'Aún es niño y no tiene oficio.';
    } else if (resultado.pensamientoActual === 'Aún es niño y no tiene oficio.') {
      // Creció: sin esto, quien está en modo manual conservaría el pensamiento de niño para siempre.
      resultado.pensamientoActual = 'Ya es adulto y busca dónde ayudar.';
    }
    return resultado;
  });
  return { ...aldea, aldeanos };
}

// Parejas: la edad mínima para tener hijos y cuánto se pueden llevar. Como 15 < 18, un abuelo nunca es pareja de su nieta.
const PAREJA = Object.freeze({ edadMinima: 18, diferenciaMaxima: 15 });

function sonParientes(a, b) {
  return a.padres.includes(b.linajeId) || b.padres.includes(a.linajeId)
    || a.padres.some((id) => b.padres.includes(id));
}

// No se guarda: es con quien tuvo su último hijo, mientras los dos vivan. Quien enviuda queda libre.
// Tiene que ser también el último de la otra persona: en partidas antiguas los padres se elegían al azar cada año.
function parejaDe(aldeanos, persona) {
  const ultimoHijo = ({ linajeId }) => aldeanos.filter((otro) => otro.padres?.includes(linajeId)).at(-1);
  const hijo = ultimoHijo(persona);
  return hijo && aldeanos.find((otro) => (
    otro.linajeId !== persona.linajeId && hijo.padres.includes(otro.linajeId)
      && ultimoHijo(otro) === hijo && !sonParientes(persona, otro)
  ));
}

// Con quién puede tener un hijo: solo su pareja o, si no tiene, alguien libre, sin parentesco y de edad parecida.
function opcionesDePareja(aldeanos, persona) {
  const pareja = parejaDe(aldeanos, persona);
  return aldeanos.filter((otro) => otro.linajeId !== persona.linajeId && puedeTenerHijos(otro)
    && (pareja ? otro === pareja : !parejaDe(aldeanos, otro)
      && !sonParientes(persona, otro)
      && Math.abs(persona.edadAnios - otro.edadAnios) <= PAREJA.diferenciaMaxima));
}

function puedeTenerHijos(persona) {
  return persona.edadAnios >= PAREJA.edadMinima && etapaVida(persona) === 'adulto';
}

function avanzarAnioVida(aldea, opciones = {}) {
  const preparada = asegurarAldeaVida(aldea);
  const anio = Number(preparada.ciclo?.dia || 1);
  const comidaNinos = preparada.aldeanos.filter((aldeano) => etapaVida(aldeano) === 'nino').length;
  const recursos = {
    ...(preparada.recursos || {}),
    comida: Math.max(0, Number(preparada.recursos?.comida || 0) - comidaNinos * COMIDA_POR_NINO_ANUAL),
  };
  const cronica = [...(preparada.cronica || [])];
  const envejecidos = preparada.aldeanos.map((aldeano) => {
    const etapaAnterior = etapaVida(aldeano);
    const edadAnios = Number(aldeano.edadAnios) + 1;
    const etapaNueva = etapaVida(edadAnios);
    if (etapaNueva !== etapaAnterior) {
      const entrada = {
        anio: Number(preparada.ciclo?.dia || 1),
        tipo: 'etapa_vida',
        texto: `${aldeano.nombre || 'Un aldeano'} pasó de ${NOMBRES_ETAPA[etapaAnterior].toLowerCase()} a ${NOMBRES_ETAPA[etapaNueva].toLowerCase()}.`,
      };
      if (!cronica.some((item) => item.anio === entrada.anio && item.tipo === entrada.tipo && item.texto === entrada.texto)) {
        cronica.push(entrada);
      }
    }
    // Un año más en el oficio principal del año que termina (los niños no tienen oficio).
    let experiencia = aldeano.experiencia;
    const oficio = oficioDelAnio(aldeano);
    if (etapaAnterior !== 'nino' && OFICIOS_EXPERIENCIA.includes(oficio)) {
      const anios = experienciaEn(aldeano, oficio) + 1;
      experiencia = { ...aldeano.experiencia, [oficio]: anios };
      // Solo el último nivel va a la crónica: guarda 50 entradas y cada subida taparía nacimientos y muertes.
      const nivel = nivelOficio(anios);
      if (nivel === NIVELES_OFICIO.length - 1 && nivel > nivelOficio(anios - 1)) {
        cronica.push({
          anio,
          tipo: 'oficio',
          texto: `${aldeano.nombre || 'Un aldeano'} llegó a ${NIVELES_OFICIO[nivel].nombre.toLowerCase()} como ${NOMBRES_OFICIO[oficio]}.`,
        });
      }
    }
    return {
      ...aldeano,
      experiencia,
      memoria: memoriaTrasAnio(aldeano, recursos, opciones.capacidades),
      // Cada año empieza sin último oficio: así no aprende de un oficio que dejó hace años.
      ultimoOficio: null,
      edad: edadAnios,
      edadAnios,
      dueloAniosRestantes: Math.max(0, Number(aldeano.dueloAniosRestantes || 0) - 1),
      ...(etapaNueva === 'nino' ? { trabajo: 'libre', estado: 'descansando', decision: null } : {}),
    };
  });
  const fallecidos = envejecidos.filter((aldeano) => aldeano.edadAnios >= aldeano.esperanza);
  const familiasEnDuelo = new Set(fallecidos.map((aldeano) => aldeano.familiaId));
  // La pareja puede ser de otra familia. Se busca antes de quitar a quien murió.
  const viudos = new Set(fallecidos.map((aldeano) => parejaDe(envejecidos, aldeano)?.linajeId));
  const aldeanos = envejecidos
    .filter((aldeano) => aldeano.edadAnios < aldeano.esperanza)
    .map((aldeano) => (
      familiasEnDuelo.has(aldeano.familiaId) || viudos.has(aldeano.linajeId)
        ? { ...aldeano, dueloAniosRestantes: 1 }
        : aldeano
    ));

  for (const fallecido of fallecidos) {
    cronica.push({
      anio,
      tipo: 'fallecimiento',
      texto: `${fallecido.nombre || 'Un aldeano'} falleció a los ${fallecido.edadAnios} años`,
    });
  }
  const difuntos = [...(preparada.difuntos || [])];
  for (const fallecido of fallecidos) {
    if (difuntos.some((difunto) => difunto.linajeId === fallecido.linajeId)) continue;
    difuntos.push({
      linajeId: fallecido.linajeId,
      nombre: fallecido.nombre || 'Un aldeano',
      rasgo: fallecido.rasgo || 'polivalente',
      // El carácter queda registrado para contar la historia de la familia (herencia, biografía).
      rasgos: fallecido.rasgos,
      padres: fallecido.padres,
      familiaId: fallecido.familiaId,
      edadAnios: fallecido.edadAnios,
      fallecioAnio: anio,
    });
  }
  const legado = {
    ...(preparada.legado || {}),
    generaciones: Number(preparada.legado?.generaciones || 0) + fallecidos.length,
  };
  let resultado = {
    ...preparada,
    recursos,
    aldeanos,
    legado,
    difuntos: difuntos.slice(-MAX_DIFUNTOS),
    cronica: cronica.slice(-50),
    recuerdos: olvidarRecuerdos(preparada.recuerdos),
  };
  const capacidadComida = Number(
    opciones.capacidadComida
      ?? preparada.capacidades?.comida
      ?? 250
  );
  const maximoPoblacion = Number(preparada.poblacionMaxima || 0);
  const adultos = resultado.aldeanos.filter((aldeano) => etapaVida(aldeano) === 'adulto');
  const semilla = semillaAldea(preparada);

  const tocaNacer =
    resultado.aldeanos.length < maximoPoblacion
    && adultos.length >= 2
    && Number(recursos.comida || 0) > Math.min(capacidadComida * 0.5, COMIDA_MAXIMA_PARA_NACER)
    && aleatorio(semilla, `nacimiento:probabilidad:${anio}`) < PROBABILIDAD_NACIMIENTO_ANUAL;
  const candidatos = tocaNacer
    ? resultado.aldeanos.filter((aldeano) => puedeTenerHijos(aldeano) && opcionesDePareja(resultado.aldeanos, aldeano).length)
    : [];

  if (candidatos.length) {
    const primerPadre = candidatos[Math.floor(aleatorio(semilla, `nacimiento:padre:${anio}`) * candidatos.length)];
    const opcionesPareja = opcionesDePareja(resultado.aldeanos, primerPadre);
    const segundoPadre = opcionesPareja[Math.floor(aleatorio(semilla, `nacimiento:otro-padre:${anio}`) * opcionesPareja.length)];
    const progenitorRasgo = aleatorio(semilla, `nacimiento:progenitor-rasgo:${anio}`) < 0.5
      ? primerPadre
      : segundoPadre;
    const heredaRasgo = aleatorio(semilla, `nacimiento:herencia:${anio}`) < 0.7;
    const rasgo = heredaRasgo && RASGOS_NACIMIENTO.includes(progenitorRasgo.rasgo)
      ? progenitorRasgo.rasgo
      : RASGOS_NACIMIENTO[
        Math.floor(aleatorio(semilla, `nacimiento:rasgo:${anio}`) * RASGOS_NACIMIENTO.length)
      ];
    const nombre = nombreLibre(aleatorio(semilla, `nacimiento:nombre:${anio}`), nombresOcupados(resultado, anio));
    const id = `nacimiento-${anio}`;
    const recienNacido = {
      id,
      nombre,
      x: 400,
      y: 300,
      edad: 0,
      edadAnios: 0,
      esperanza: esperanzaDeVida(preparada, { id }, aldeanos.length),
      familiaId: primerPadre.familiaId,
      linajeId: id,
      padres: [primerPadre.linajeId, segundoPadre.linajeId],
      dueloAniosRestantes: 0,
      experiencia: normalizarExperiencia(),
      memoria: normalizarMemoria(),
      trabajo: 'libre',
      modoTrabajo: 'automatico',
      rasgo,
      rasgos: heredarCaracter(
        [primerPadre.rasgos, segundoPadre.rasgos],
        (clave) => aleatorio(semilla, `nacimiento:caracter:${anio}:${clave}`)
      ),
      estado: 'descansando',
      pensamientoActual: 'Acaba de nacer.',
      objetivoEdificioId: null,
    };
    resultado.aldeanos = [...resultado.aldeanos, recienNacido];
    resultado.cronica = [
      ...resultado.cronica,
      {
        anio,
        tipo: 'nacimiento',
        texto: `Nació ${nombre} en la familia de ${primerPadre.nombre || 'un aldeano'} y ${segundoPadre.nombre || 'un aldeano'}`,
      },
    ].slice(-50);
  }

  // Si tocaba un nacimiento y nadie puede formar pareja, llega un forastero: la aldea crece igual y entra sangre nueva.
  const llegadasNecesarias = Math.max(tocaNacer && !candidatos.length ? 1 : 0, 3 - resultado.aldeanos.length);
  if (llegadasNecesarias > 0) {
    for (let indice = 0; indice < llegadasNecesarias; indice += 1) {
      const identidad = `forastero-${anio}-${indice}`;
      const nombre = nombreLibre(aleatorio(semilla, `forastero:nombre:${anio}:${indice}`), nombresOcupados(resultado, anio));
      const rasgo = RASGOS_NACIMIENTO[
        Math.floor(aleatorio(semilla, `forastero:rasgo:${anio}:${indice}`) * RASGOS_NACIMIENTO.length)
      ];
      const forastero = {
        id: identidad,
        nombre,
        x: 400,
        y: 300,
        edad: edadInicial(preparada, { id: identidad }, indice),
        edadAnios: edadInicial(preparada, { id: identidad }, indice),
        esperanza: esperanzaDeVida(preparada, { id: identidad }, indice),
        familiaId: `familia-${identidad}`,
        linajeId: identidad,
        padres: [],
        dueloAniosRestantes: 0,
        experiencia: normalizarExperiencia(),
        memoria: normalizarMemoria(),
        trabajo: 'libre',
        modoTrabajo: 'automatico',
        rasgo,
        rasgos: completarCaracter([], (n) => aleatorio(semilla, `caracter:${identidad}:${n}`)),
        estado: 'buscando_arbol',
        pensamientoActual: 'Llegó para ayudar a la aldea.',
        objetivoEdificioId: null,
      };
      resultado.aldeanos = [...resultado.aldeanos, forastero];
      resultado.cronica = [
        ...resultado.cronica,
        { anio, tipo: 'aldeano', texto: `Llegó ${nombre}` },
      ].slice(-50);
    }
    resultado.estadisticas = {
      ...(resultado.estadisticas || {}),
      contadores: {
        ...(resultado.estadisticas?.contadores || {}),
        aldeanosLlegados: Number(resultado.estadisticas?.contadores?.aldeanosLlegados || 0)
          + llegadasNecesarias,
      },
    };
  }
  // Siempre hay sitio para 3 (la garantía de arriba) además de las casas. Si no se sumaran, los forasteros
  // ocuparían el cupo de una casa construida antes del año 2. Nunca baja, y repara las partidas antiguas.
  resultado.poblacionMaxima = Math.max(maximoPoblacion, 3 + (preparada.edificios || [])
    .reduce((total, edificio) => total + Number(edificio.contribucionPoblacion || 0), 0));
  return resultado;
}

module.exports = {
  CICLO_VIDA,
  MAX_DIFUNTOS,
  NOMBRES_ETAPA,
  COMIDA_POR_NINO_ANUAL,
  PROBABILIDAD_NACIMIENTO_ANUAL,
  RASGOS_NACIMIENTO,
  OFICIOS_EXPERIENCIA,
  NIVELES_OFICIO,
  BONO_EXPERIENCIA_POR_NIVEL,
  NOMBRES_OFICIO,
  nombreLibre,
  identidadAldeano,
  edadInicial,
  esperanzaDeVida,
  etapaVida,
  multiplicadorProduccion,
  nivelOficio,
  experienciaEn,
  bonoExperiencia,
  MEMORIA_OFICIO,
  memoriaTrasAnio,
  RECUERDOS_ALDEA,
  olvidarRecuerdos,
  recuerdoEn,
  asegurarAldeaVida,
  avanzarAnioVida,
  PAREJA,
  parejaDe,
};

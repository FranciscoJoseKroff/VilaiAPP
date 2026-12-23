const Aldea = require('../models/Village');
const RespaldoAldea = require('../models/RespaldoAldea');
const mongoose = require('mongoose');
const { crearAldeaPorDefecto, MADERA_INICIAL, LOGROS, calcularCapacidades, unirLibro, limpiarEncargos, limpiarCamposJugador } = require('../utils/villageDefaults');
const { aplicarProgresoInactivo, reconocerAusencia } = require('../utils/offlineProgress');
const { asegurarEdad, registrarCronica } = require('../utils/migracionTiempo');
const { migrarInvestigacion } = require('../utils/migracionInvestigacion');
const { asegurarEstadisticas } = require('../utils/migracionEstadisticas');
const { asegurarLogros } = require('../utils/migracionLogros');
const { aplicarLogros } = require('../utils/logros');
const { ESCENARIOS } = require('../utils/escenarios');
const { evaluarAldea } = require('../utils/antiTrampas');
const { asegurarAldeaVida } = require('../utils/cicloVida');
const { asegurarPoblacionMaxima } = require('../utils/migracionPoblacion');

// Los subcampos del ancla tienen select: false; '+anclaAntiTrampas' no los trae y el ancla se
// reescribía en cada guardado, dejando el límite de años sin efecto. Hay que pedirlos uno por uno.
const CAMPOS_ANCLA = '+anclaAntiTrampas.cicloDia +anclaAntiTrampas.inicio';

// Una sola ventana manda. Al abrir la aldea, la app se identifica con un id al azar y toma el mando
// (aldea.ventanaActiva); lo que mande otra ventana se rechaza con este código. Sin id (una app anterior a
// este campo) no hay control: se acepta como siempre.
const idVentana = (valor) => (typeof valor === 'string' && valor && valor.length <= 64 ? valor : null);
const responderOtraVentana = (res) => res.status(409).json({ error: 'Tu aldea está abierta en otra ventana.', codigo: 'otra-ventana' });
async function mandaOtraVentana(req) {
  const ventana = idVentana(req.body?.ventana);
  return Boolean(ventana && await Aldea.exists({ usuario: req.usuarioId, ventanaActiva: { $nin: [null, ventana] } }));
}
// Escenario, importar y restaurar reemplazan el documento entero: el mando no debe perderse con él.
async function ventanaTrasReemplazo(req) {
  const actual = await Aldea.findOne({ usuario: req.usuarioId }).select('ventanaActiva').lean();
  return idVentana(req.body?.ventana) || actual?.ventanaActiva || null;
}

// GET /api/aldea — trae (o crea) la aldea del usuario y le suma el progreso
// generado mientras no tenía la app abierta.
async function obtenerAldea(req, res, reintento) {
  try {
    // ?ventana=id toma el mando antes de leer: desde ese instante la otra ventana ya no puede guardar, así que lo
    // que se lee aquí es lo último. Sin el dato (volver a pedir la aldea, o una app anterior) el mando no cambia.
    const ventana = idVentana(req.query?.ventana);
    const filtro = { usuario: req.usuarioId };
    let aldea = await (ventana
      ? Aldea.findOneAndUpdate(filtro, { $set: { ventanaActiva: ventana } }, { new: true })
      : Aldea.findOne(filtro)).select(`+poblacionRanking ${CAMPOS_ANCLA}`);
    if (!aldea) {
      aldea = await Aldea.create({ ...crearAldeaPorDefecto(req.usuarioId), ventanaActiva: ventana });
    }
    aldea.aldeanos = asegurarAldeaVida(aldea.toObject()).aldeanos;
    asegurarEdad(aldea);
    migrarInvestigacion(aldea);
    asegurarEstadisticas(aldea);
    asegurarLogros(aldea);
    asegurarPoblacionMaxima(aldea);
    if (aldea.poblacionRanking !== (aldea.aldeanos || []).length) {
      aldea.poblacionRanking = (aldea.aldeanos || []).length;
    }
    if (!aldea.anclaAntiTrampas?.inicio) {
      aldea.anclaAntiTrampas = {
        cicloDia: Number(aldea.ciclo?.dia || 1),
        inicio: new Date(aldea.ultimoGuardado || Date.now()),
      };
    }
    if (aldea.edificios.length === 0 && aldea.recursos.madera < MADERA_INICIAL) {
      aldea.recursos.madera = MADERA_INICIAL;
    }

    const progresoInactivo = aplicarProgresoInactivo(aldea);
    aldea.poblacionRanking = (aldea.aldeanos || []).length;
    Object.assign(aldea, aplicarLogros(aldea, LOGROS));
    const resumenTiempo = progresoInactivo.resumenTiempo || { segundos: 0, anios: 0, edadAnterior: null, edadNueva: null, cambios: [] };
    // createdAt dice qué aldea es: cambia al cargar un escenario y al volver a la real. Si otro teléfono la
    // cambió mientras se calculaba la ausencia, este guardado no debe caer encima.
    if (!aldea.isNew && aldea.createdAt) aldea.$where = { createdAt: aldea.createdAt };
    await aldea.save();

    const resumenOffline = progresoInactivo.resumenOffline || {
      segundosAusente: resumenTiempo.segundos,
      segundosAplicados: resumenTiempo.segundos,
      recursosGenerados: {},
      aldeanosLlegados: 0,
      alcanzoTope8h: false,
    };
    const aldeaPublica = aldea.toObject();
    delete aldeaPublica.sospechosa;
    delete aldeaPublica.poblacionRanking;
    delete aldeaPublica.anclaAntiTrampas;
    delete aldeaPublica.ventanaActiva;
    // tieneRespaldo: la aldea actual es un escenario y se puede volver a la real (campo nuevo, API aditiva).
    // Sin marca demo no es un escenario: ese respaldo quedó de una carga o una vuelta que falló a la mitad.
    const tieneRespaldo = Boolean(aldea.marcaDemo && await RespaldoAldea.exists({ usuario: req.usuarioId }));
    res.json({ aldea: aldeaPublica, progresoInactivo, resumenTiempo, resumenOffline, tieneRespaldo });
  } catch (error) {
    // La aldea cambió a mitad de camino: se lee la nueva, una sola vez (Express pasa `next` como tercer argumento).
    const cambio = error instanceof mongoose.Error.DocumentNotFoundError || error instanceof mongoose.Error.VersionError;
    if (cambio && reintento !== true) return obtenerAldea(req, res, true);
    res.status(500).json({ error: 'Error al obtener la aldea', detalle: error.message });
  }
}

const ERROR_OTRA_ALDEA = 'La aldea cambió en otro dispositivo.';

// PUT /api/aldea — sobrescribe el estado del juego con lo que manda el
// frontend (equivalente al F5 del prototipo). Nunca permitimos tocar el
// dueño del documento desde el body, pase lo que pase en la petición.
async function guardarAldea(req, res) {
  try {
    const { segundosSinAcreditar, breve, ventana: ventanaRecibida, ...datos } = req.body || {};
    const ventana = idVentana(ventanaRecibida);
    // $set lee "ciclo.dia" como ruta interna: escribiría sin pasar por los filtros de abajo ni por el antitrampas.
    if (Object.keys(datos).some((clave) => /[.$]/.test(clave))) {
      return res.status(400).json({ error: 'Datos de la aldea inválidos' });
    }
    delete datos.usuario;
    delete datos._id;
    delete datos.id;
    delete datos.__v;
    delete datos.createdAt;
    delete datos.updatedAt;
    delete datos.marcaDemo;
    delete datos.sospechosa;
    delete datos.poblacionRanking;
    delete datos.anclaAntiTrampas;
    delete datos.ultimoGuardado;
    delete datos.ventanaActiva;
    // La ubicación solo cambia por PUT/DELETE /api/aldea/ubicacion: el guardado de cada segundo no la pisa.
    delete datos.ubicacion;
    // Sin una lista de aldeanos se conserva la guardada: asegurarAldeaVida daría una vacía y borraría a todos.
    if (!Array.isArray(datos.aldeanos)) delete datos.aldeanos;

    const aldeaExistente = await Aldea.findOne({ usuario: req.usuarioId }).select(`+sospechosa +poblacionRanking +ventanaActiva ${CAMPOS_ANCLA}`);
    // Va antes que los otros 409: con ellos la app vuelve a pedir la aldea, y con este se pone en pausa.
    if (ventana && aldeaExistente?.ventanaActiva && aldeaExistente.ventanaActiva !== ventana) return responderOtraVentana(res);
    // Un teléfono sigue en un escenario y otro ya volvió a la aldea real (o al revés): guardar mezclaría las dos
    // y la real no tendría respaldo. Con el 409 la app vuelve a pedir la aldea. Una app que no manda la marca se acepta.
    if (aldeaExistente && typeof req.body?.marcaDemo === 'boolean' && req.body.marcaDemo !== Boolean(aldeaExistente.marcaDemo)) {
      return res.status(409).json({ error: ERROR_OTRA_ALDEA });
    }
    // Lo mismo si la aldea real quedó marcada como demo: la marca coincide, pero la fecha de creación no.
    const creada = aldeaExistente?.createdAt;
    if (creada && req.body?.createdAt && new Date(req.body.createdAt).getTime() !== creada.getTime()) {
      return res.status(409).json({ error: ERROR_OTRA_ALDEA });
    }
    const ausencia = reconocerAusencia(aldeaExistente, { ciclo: datos.ciclo || aldeaExistente?.ciclo }, segundosSinAcreditar);
    // Con el 409 la app vuelve a pedir la aldea, que ya trae la ausencia acreditada; aceptar el guardado la borraría.
    if (ausencia.atrasada) return res.status(409).json({ error: 'El servidor tiene una versión más avanzada de la aldea.' });
    if (Array.isArray(datos.cronica) && aldeaExistente) {
      const combinada = [...(aldeaExistente.cronica || []).map((e) => ({ anio: Number(e.anio), tipo: String(e.tipo), texto: String(e.texto) }))];
      for (const entrada of datos.cronica) {
        const normalizada = { anio: Number(entrada.anio ?? aldeaExistente.ciclo?.dia ?? 1), tipo: String(entrada.tipo ?? 'general'), texto: String(entrada.texto ?? '').trim() };
        if (!normalizada.texto) continue;
        if (!combinada.some((e) => e.anio === normalizada.anio && e.tipo === normalizada.tipo && e.texto === normalizada.texto)) combinada.push(normalizada);
      }
      datos.cronica = combinada.slice(-50);
    }
    // Los logros nunca se pierden: se unen con los ya guardados. Antes, un cliente con la lista vieja
    // (otra pestaña u otro equipo) la vaciaba, y el siguiente GET los "desbloqueaba" de nuevo:
    // crónica duplicada y reliquias de premio entregadas otra vez.
    if (Array.isArray(datos.logros) && aldeaExistente) {
      const unidos = (aldeaExistente.logros || []).map((logro) => ({ id: String(logro.id), anio: Number(logro.anio) }));
      for (const logro of datos.logros) {
        if (logro?.id && !unidos.some((existente) => existente.id === String(logro.id))) {
          unidos.push({ id: String(logro.id), anio: Number(logro.anio) || Number(aldeaExistente.ciclo?.dia || 1) });
        }
      }
      datos.logros = unidos;
    }
    // El libro tampoco pierde páginas. Los encargos solo se limpian (ver limpiarEncargos).
    if (datos.libro !== undefined) datos.libro = unirLibro(aldeaExistente?.libro, datos.libro);
    if (datos.encargos !== undefined) datos.encargos = limpiarEncargos(datos.encargos);
    limpiarCamposJugador(datos);
    datos.poblacionRanking = Array.isArray(datos.aldeanos)
      ? datos.aldeanos.length
      : (aldeaExistente?.aldeanos || []).length;
    if (aldeaExistente) {
      const propuesta = {
        ...aldeaExistente.toObject(),
        ...datos,
        marcaDemo: aldeaExistente.marcaDemo,
      };
      const validacion = evaluarAldea(propuesta, aldeaExistente);
      if (validacion.rechazo) {
        // Sin esto el 400 no dejaba rastro en el servidor (los de Mongoose sí se registran abajo).
        console.warn('Guardado rechazado por la validación anti-trampas:', validacion.rechazo, validacion.detalle || '');
        return res.status(400).json({ error: validacion.rechazo });
      }
      if (validacion.marcarSospechosa) datos.sospechosa = true;
      if (!aldeaExistente.anclaAntiTrampas?.inicio) {
        datos.anclaAntiTrampas = {
          cicloDia: Number(aldeaExistente.ciclo?.dia || 1),
          inicio: new Date(aldeaExistente.ultimoGuardado || aldeaExistente.updatedAt || Date.now()),
        };
      }
    }
    // La marca, la fecha y la ventana también van en el filtro: entre la lectura y esta escritura otro teléfono pudo
    // cambiar de aldea o tomar el mando.
    const aldea = await Aldea.findOneAndUpdate(
      { usuario: req.usuarioId, ...(aldeaExistente && { marcaDemo: { $ne: !aldeaExistente.marcaDemo } }), ...(creada && { createdAt: creada }), ...(ventana && { ventanaActiva: { $in: [null, ventana] } }) },
      { $set: { ...datos, ...(datos.aldeanos && { aldeanos: asegurarAldeaVida(datos).aldeanos }), ultimoGuardado: ausencia.ultimoGuardado, ...(ventana && { ventanaActiva: ventana }) } },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );

    // breve: la app guarda cada pocos segundos y no usa la aldea de vuelta.
    res.json(breve === true ? { ok: true } : { aldea });
  } catch (error) {
    // CastError: un campo con un tipo imposible (p. ej. un edificio que no es objeto). Es un error del
    // cliente, igual que una validación: antes respondía 500 (visto en los logs de producción).
    if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
      console.error('Error de validación al guardar la aldea:', error.message);
      return res.status(400).json({ error: 'Datos de la aldea inválidos', detalle: error.message });
    }
    // El filtro no encontró la aldea leída y el upsert chocó con el índice único de usuario.
    if (error.code === 11000) return res.status(409).json({ error: ERROR_OTRA_ALDEA });
    console.error('Error al guardar la aldea:', error.message);
    return res.status(500).json({ error: 'Error al guardar la aldea', detalle: error.message });
  }
}

async function marcarAldeaDemo(req, res) {
  try {
    if (await mandaOtraVentana(req)) return responderOtraVentana(res);
    const aldea = await Aldea.findOneAndUpdate(
      { usuario: req.usuarioId },
      { $set: { marcaDemo: true } },
      { new: true, runValidators: true }
    );
    if (!aldea) return res.status(404).json({ error: 'No se encontró la aldea.' });
    return res.json({ aldea });
  } catch (error) {
    console.error('Error al marcar la aldea como demo:', error.message);
    return res.status(500).json({ error: 'No se pudo activar la marca demo.' });
  }
}

async function aplicarEscenario(req, res) {
  const nombre = req.body?.escenario;
  if (typeof nombre !== 'string' || !Object.hasOwn(ESCENARIOS, nombre)) {
    return res.status(400).json({ error: 'El escenario solicitado no es válido.' });
  }

  try {
    if (await mandaOtraVentana(req)) return responderOtraVentana(res);
    // Antes de reemplazarla, se guarda la aldea real. Una aldea con marca demo puede ser otro escenario: ahí se
    // conserva el respaldo existente ($setOnInsert) para no perder la original. Sin la marca es la real, y un
    // respaldo previo solo puede ser uno viejo de una carga que falló a la mitad: se reemplaza.
    const actual = await Aldea.findOne({ usuario: req.usuarioId })
      .select(`+poblacionRanking +sospechosa ${CAMPOS_ANCLA}`)
      .lean();
    if (actual) {
      await RespaldoAldea.updateOne(
        { usuario: req.usuarioId },
        { [actual.marcaDemo ? '$setOnInsert' : '$set']: { aldea: actual } },
        { upsert: true }
      );
    }
    const crearEscenario = ESCENARIOS[nombre];
    const datos = crearEscenario(req.usuarioId);
    datos.marcaDemo = true;
    datos.sospechosa = false;
    datos.poblacionRanking = (datos.aldeanos || []).length;
    datos.anclaAntiTrampas = { cicloDia: Number(datos.ciclo?.dia || 1), inicio: new Date() };
    datos.ultimoGuardado = new Date();
    datos.ventanaActiva = await ventanaTrasReemplazo(req);
    const aldea = await Aldea.findOneAndReplace(
      { usuario: req.usuarioId },
      { ...datos, aldeanos: asegurarAldeaVida(datos).aldeanos },
      { new: true, upsert: true, runValidators: true }
    );
    return res.json({ aldea, tieneRespaldo: Boolean(actual) });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      console.error('Error de validación al aplicar un escenario:', error.message);
      return res.status(400).json({ error: 'El escenario no es válido', detalle: error.message });
    }
    console.error('Error al aplicar un escenario:', error.message);
    return res.status(500).json({ error: 'No se pudo aplicar el escenario.' });
  }
}

async function importarAldea(req, res) {
  const fuente = req.body?.aldea;
  if (!fuente || typeof fuente !== 'object' || Array.isArray(fuente)
    || !fuente.recursos || !Array.isArray(fuente.aldeanos) || !Array.isArray(fuente.edificios)) {
    return res.status(400).json({ error: 'El archivo no contiene una aldea completa y válida.' });
  }

  try {
    if (await mandaOtraVentana(req)) return responderOtraVentana(res);
    const datos = { ...fuente };
    for (const campo of [
      'usuario', '_id', 'id', '__v', 'createdAt', 'updatedAt', 'ultimoGuardado',
      'marcaDemo', 'sospechosa', 'poblacionRanking', 'anclaAntiTrampas', 'ubicacion',
    ]) delete datos[campo];
    datos.libro = unirLibro([], datos.libro);
    datos.encargos = limpiarEncargos(datos.encargos);
    limpiarCamposJugador(datos);

    const candidata = new Aldea({
      ...datos,
      usuario: req.usuarioId,
      marcaDemo: true,
      sospechosa: false,
      poblacionRanking: datos.aldeanos.length,
      anclaAntiTrampas: { cicloDia: Number(datos.ciclo?.dia || 1), inicio: new Date() },
      ultimoGuardado: new Date(),
      ventanaActiva: await ventanaTrasReemplazo(req),
    });
    await candidata.validate();

    const capacidades = calcularCapacidades(candidata.toObject());
    for (const [recurso, cantidad] of Object.entries(candidata.recursos.toObject())) {
      if (!Number.isFinite(cantidad) || cantidad < 0) {
        return res.status(400).json({ error: `El valor de ${recurso} debe ser un número no negativo.` });
      }
      if (cantidad > (capacidades[recurso] ?? Infinity)) {
        return res.status(400).json({ error: `${recurso} supera la capacidad de la aldea.` });
      }
    }

    const aldeaExistente = await Aldea.findOne({ usuario: req.usuarioId });
    const reemplazo = candidata.toObject();
    if (aldeaExistente) reemplazo._id = aldeaExistente._id;
    // La ubicación es del jugador, no de la partida: importar una copia no la cambia.
    if (aldeaExistente?.ubicacion) reemplazo.ubicacion = aldeaExistente.ubicacion.toObject();
    const importada = await Aldea.findOneAndReplace(
      { usuario: req.usuarioId },
      reemplazo,
      { new: true, upsert: true, runValidators: true },
    );
    const aldeaPublica = importada.toObject();
    delete aldeaPublica.usuario;
    delete aldeaPublica.sospechosa;
    delete aldeaPublica.poblacionRanking;
    delete aldeaPublica.anclaAntiTrampas;
    delete aldeaPublica.ventanaActiva;
    return res.json({ aldea: aldeaPublica });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ error: 'La partida contiene datos inválidos.', detalle: error.message });
    }
    console.error('Error al importar la aldea:', error.message);
    return res.status(500).json({ error: 'No se pudo importar la partida.' });
  }
}

// POST /api/aldea/restaurar — vuelve a la aldea real guardada antes del primer escenario.
async function restaurarAldea(req, res) {
  try {
    if (await mandaOtraVentana(req)) return responderOtraVentana(res);
    const respaldo = await RespaldoAldea.findOne({ usuario: req.usuarioId }).lean();
    // Sin la marca, la aldea actual ya es la real: ese respaldo es viejo y restaurarlo borraría su avance.
    const enLaReal = await Aldea.exists({ usuario: req.usuarioId, marcaDemo: { $ne: true } });
    if (!respaldo || enLaReal) return res.status(404).json({ error: 'No hay una aldea guardada a la que volver.' });
    const { _id, __v, createdAt, updatedAt, ...datos } = respaldo.aldea;
    const ahora = new Date();
    // El tiempo jugado en el escenario no cuenta como ausencia: la aldea sigue donde quedó.
    datos.ultimoGuardado = ahora;
    datos.anclaAntiTrampas = { cicloDia: Number(datos.ciclo?.dia || 1), inicio: ahora };
    datos.ventanaActiva = await ventanaTrasReemplazo(req);
    const aldea = await Aldea.findOneAndReplace(
      { usuario: req.usuarioId },
      { ...datos, usuario: req.usuarioId },
      { new: true, upsert: true, runValidators: true }
    );
    await RespaldoAldea.deleteOne({ usuario: req.usuarioId });
    const aldeaPublica = aldea.toObject();
    delete aldeaPublica.sospechosa;
    delete aldeaPublica.poblacionRanking;
    delete aldeaPublica.anclaAntiTrampas;
    delete aldeaPublica.ventanaActiva;
    return res.json({ aldea: aldeaPublica, tieneRespaldo: false });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
      console.error('Error de validación al restaurar la aldea:', error.message);
      return res.status(400).json({ error: 'La aldea guardada no es válida', detalle: error.message });
    }
    console.error('Error al restaurar la aldea:', error.message);
    return res.status(500).json({ error: 'No se pudo volver a tu aldea.' });
  }
}

const redondear = (valor) => Math.round(valor * 100) / 100;

// PUT /api/aldea/ubicacion — guarda dónde se fundó la aldea (GPS del teléfono).
// El esquema valida los rangos (latitud ±90, longitud ±180): un dato fuera de rango responde 400.
async function guardarUbicacion(req, res) {
  const { latitud, longitud, lugar } = req.body || {};
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || (lugar != null && typeof lugar !== 'string')) {
    return res.status(400).json({ error: 'La ubicación debe traer latitud y longitud numéricas.' });
  }
  try {
    const aldea = await Aldea.findOneAndUpdate(
      { usuario: req.usuarioId },
      { $set: { ubicacion: { latitud: redondear(latitud), longitud: redondear(longitud), lugar: lugar || '', fijadaEn: new Date() } } },
      { new: true, runValidators: true }
    ).select('ubicacion');
    if (!aldea) return res.status(404).json({ error: 'No se encontró la aldea.' });
    return res.json({ ubicacion: aldea.ubicacion });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
      return res.status(400).json({ error: 'Ubicación inválida', detalle: error.message });
    }
    console.error('Error al guardar la ubicación:', error.message);
    return res.status(500).json({ error: 'No se pudo guardar la ubicación.' });
  }
}

// DELETE /api/aldea/ubicacion — «Olvidar mi ubicación»: borra el campo del documento.
async function olvidarUbicacion(req, res) {
  try {
    const aldea = await Aldea.findOneAndUpdate({ usuario: req.usuarioId }, { $unset: { ubicacion: 1 } }, { new: true });
    if (!aldea) return res.status(404).json({ error: 'No se encontró la aldea.' });
    return res.json({ ubicacion: null });
  } catch (error) {
    console.error('Error al borrar la ubicación:', error.message);
    return res.status(500).json({ error: 'No se pudo borrar la ubicación.' });
  }
}

module.exports = { obtenerAldea, guardarAldea, aplicarEscenario, marcarAldeaDemo, importarAldea, restaurarAldea, guardarUbicacion, olvidarUbicacion };

const mongoose = require('mongoose');

function obtenerUriMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) return uri;

  const indiceConsulta = uri.indexOf('?');
  const sinConsulta = indiceConsulta >= 0 ? uri.slice(0, indiceConsulta) : uri;
  const consulta = indiceConsulta >= 0 ? uri.slice(indiceConsulta) : '';
  const ultimaBarra = sinConsulta.lastIndexOf('/');
  const tieneEsquema = sinConsulta.includes('://');
  const tieneBase = tieneEsquema && ultimaBarra > sinConsulta.indexOf('://') + 2
    && sinConsulta.slice(ultimaBarra + 1).length > 0;

  if (tieneBase) return uri;
  return `${sinConsulta.replace(/\/+$/, '')}/aldea_incremental${consulta}`;
}

async function conectarDB({ reintentos = 5, retrasoMs = 2000 } = {}) {
  let ultimoError;
  for (let intento = 1; intento <= reintentos; intento += 1) {
    try {
      await mongoose.connect(obtenerUriMongo(), { serverSelectionTimeoutMS: 5000 });
      console.log('MongoDB conectado');
      return mongoose.connection;
    } catch (error) {
      ultimoError = error;
      console.error(`No se pudo conectar a MongoDB (intento ${intento}/${reintentos})`);
      if (intento < reintentos) {
        await new Promise((resolve) => setTimeout(resolve, retrasoMs));
      }
    }
  }
  throw new Error(`MongoDB no pudo conectarse después de ${reintentos} intentos: ${ultimoError?.message || 'error desconocido'}`);
}

module.exports = conectarDB;
module.exports.obtenerUriMongo = obtenerUriMongo;

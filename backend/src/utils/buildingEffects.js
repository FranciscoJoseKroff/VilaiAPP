function calcularEfectosEdificios(aldea, tiposEdificio) {
  const efectos = {
    produccionGeneral: 0,
    velocidadInvestigacion: 1,
    avisoEventoSegundos: 0,
    multiplicadorGuardia: 1,
  };
  for (const edificio of aldea?.edificios || []) {
    const info = tiposEdificio?.[edificio.tipoId];
    if (!info) continue;
    const integridad = Math.max(0, Math.min(1, Number(edificio.integridad ?? 100) / 100));
    const nivel = Math.min(Number(edificio.nivel || 1), Number(info.maxNivel || Infinity)) * integridad;
    efectos.produccionGeneral += Number(info.efectoProduccionGeneral || 0) * nivel;
    efectos.velocidadInvestigacion += Number(info.efectoVelocidadInvestigacion || 0) * nivel;
    efectos.avisoEventoSegundos += Number(info.avisoEventoSegundos || 0) * nivel;
    efectos.multiplicadorGuardia += Number(info.multiplicadorGuardia || 0) * nivel;
  }
  return efectos;
}

// Lo que cabe gracias a un almacén de ese nivel. Cada nivel rinde un poco más que el anterior: si no, los
// precios (×1,15 por nivel) terminaban superando lo que cabe. Sin factor en el catálogo (servidor anterior), 1.
function capacidadDeNivel(info, porNivel, nivel) {
  return Math.round(porNivel * nivel * (info.factorCapacidad ?? 1) ** (nivel - 1));
}

module.exports = { calcularEfectosEdificios, capacidadDeNivel };

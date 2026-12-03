const mongoose = require('mongoose');

// Copia de la aldea real que se guarda antes de cargar un escenario de presentación, para poder
// volver a ella («Volver a mi aldea»). Antes el escenario reemplazaba la aldea sin copia y un
// compañero perdió la suya. Hay como máximo un respaldo por usuario: si se cargan varios escenarios
// seguidos, se conserva la aldea real original y no la de demostración.
const respaldoAldeaSchema = new mongoose.Schema(
  {
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true, unique: true },
    // La aldea tal como estaba (documento completo); al restaurarla se valida con el esquema de Aldea.
    aldea: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RespaldoAldea', respaldoAldeaSchema, 'respaldos');

const { asegurarAldeaVida } = require('./cicloVida');
const { IDS_CARACTER, INCOMPATIBLES } = require('./caracter');

async function migrarCicloVida(Aldea) {
  const aldeas = await Aldea.find({
    $or: [
      { 'legado.generaciones': { $exists: false } },
      {
        aldeanos: {
          $elemMatch: {
            $or: [
              { edadAnios: { $exists: false } },
              { esperanza: { $exists: false } },
              { familiaId: { $exists: false } },
              { linajeId: { $exists: false } },
              { dueloAniosRestantes: { $exists: false } },
              { experiencia: { $exists: false } },
              // Fase A1: carácter ausente, incompleto, con ids que no son de carácter (p. ej. 'maderero')
              // o con un par incompatible. asegurarAldeaVida lo corrige de forma determinista.
              { 'rasgos.1': { $exists: false } },
              { 'rasgos.2': { $exists: true } },
              { rasgos: { $elemMatch: { $nin: IDS_CARACTER } } },
              ...INCOMPATIBLES.map((par) => ({ rasgos: { $all: [...par] } })),
            ],
          },
        },
      },
    ],
  });
  let modificadas = 0;
  for (const aldea of aldeas) {
    aldea.aldeanos = asegurarAldeaVida(aldea.toObject()).aldeanos;
    aldea.legado.generaciones = Number(aldea.legado.generaciones || 0);
    await aldea.save();
    modificadas += 1;
  }
  return modificadas;
}

module.exports = { migrarCicloVida };

const mongoose = require('mongoose');

// Mensaje del chat global. Se guarda una copia del apodo para no consultar al usuario en cada lectura.
const mensajeSchema = new mongoose.Schema(
  {
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    apodo: { type: String, required: true },
    // El límite de 200 caracteres se valida en el controlador; aquí es una red de seguridad.
    texto: { type: String, required: true, maxlength: 400 },
    // Quiénes lo reportaron (sin repetidos); con 3 se oculta solo.
    reportadoPor: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    oculto: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// TTL: MongoDB borra solo los mensajes con más de 7 días, así el chat no llena el plan gratuito.
mensajeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });
// Lectura habitual: los mensajes visibles más recientes, o los posteriores a un id.
mensajeSchema.index({ oculto: 1, _id: -1 });

module.exports = mongoose.model('Mensaje', mensajeSchema);

const mongoose = require('mongoose');
const { validarApodo } = require('../utils/apodos');

const usuarioSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Las cuentas creadas con Google no tienen contraseña.
    passwordHash: { type: String, required() { return !this.googleId; } },
    googleId: { type: String },
    // Las sesiones iniciadas antes de esta fecha ya no sirven.
    sesionesDesde: { type: Date },
    nombre: { type: String, trim: true },
    apodo: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (valor) => valor == null || validarApodo(valor).valido,
        message: 'El apodo debe tener entre 3 y 16 caracteres válidos y no incluir groserías.',
      },
    },
    rankingVisible: { type: Boolean, default: false },
    ultimoCambioApodo: { type: Date },
    // Verificación de correo: solo se guarda el hash SHA-256 del token del enlace, nunca el token.
    emailVerificado: { type: Boolean, default: false },
    // Un moderador puede impedir que la cuenta escriba en el chat global.
    chatSilenciado: { type: Boolean, default: false },
    verificacionTokenHash: { type: String, select: false },
    verificacionExpira: { type: Date, select: false },
    // Hasta 3 enlaces de correos anteriores, cada uno con su vencimiento: al reenviar, el enlace del
    // primer correo del hilo seguía siendo el que se abría y respondía "no válido" (QA 2 dic 2026).
    verificacionTokensAnteriores: {
      type: [{ _id: false, hash: String, expira: Date }],
      select: false,
      default: undefined,
    },
    ultimoEnvioVerificacion: { type: Date, select: false },
  },
  { timestamps: true }
);

usuarioSchema.index(
  { apodo: 1 },
  {
    unique: true,
    collation: { locale: 'es', strength: 2 },
    partialFilterExpression: { apodo: { $type: 'string' } },
  }
);
usuarioSchema.index({ rankingVisible: 1, apodo: 1 });
usuarioSchema.index({ verificacionTokenHash: 1 }, { sparse: true });
usuarioSchema.index({ 'verificacionTokensAnteriores.hash': 1 }, { sparse: true });
usuarioSchema.index({ googleId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Usuario', usuarioSchema);

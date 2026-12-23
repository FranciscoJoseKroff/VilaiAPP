export function esErrorCliente(error) {
  // 429 es pasajero: tratarlo como rechazo descartaría lo jugado desde el último guardado.
  return Number(error?.status) >= 400 && Number(error?.status) < 500 && Number(error?.status) !== 429;
}

export function debeReintentarGuardado(error, intento) {
  return !esErrorCliente(error) && intento < 3;
}

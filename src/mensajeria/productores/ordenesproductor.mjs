import { publicarComando } from "../publicador.mjs";

// Quién / desde dónde / correlación, sacado del request de API Gateway.
// Lo necesitan los consumidores de Kafka (report y audit) vía el puente SQS -> Kafka.
export function contextoDe(event, roles) {
  const claims = event.requestContext?.authorizer?.jwt?.claims || {};
  return {
    correlationId: event.requestContext?.requestId,
    actor: {
      usuario: claims.upn || claims.preferred_username || claims.oid || claims.sub,
      rol: ["ADMIN", "OPERADOR", "CLIENTE"].find((r) => roles.includes(r)),
    },
    origen: `web ${event.requestContext?.http?.sourceIp ?? ""}`.trim(),
  };
}

export async function publicarCambioEstado({ orden, estadoAnterior, correlationId, actor, origen }) {
  const payload = {
    orderId: orden.orderId,
    estadoAnterior,
    estadoNuevo: orden.estado,
    destinatario: orden.creadoPorEmail,
    productId: orden.productId,
    productoNombre: orden.productoNombre,
    cantidad: orden.cantidad,
    precioUnitario: orden.precioUnitario,
    total: orden.total,
    clienteId: orden.creadoPor,
    actor,
    origen,
  };
  const tipo = orden.estado === "ACEPTADO"
    ? "PedidoAceptado"
    : orden.estado === "DESPACHADO"
      ? "PedidoDespachado"
      : "CambioEstadoPedido";

  console.log("[mensajeria] Cambio de estado recibido", {
    orderId: orden.orderId,
    estadoAnterior,
    estadoNuevo: orden.estado,
    tipo,
    correlationId,
  });

  try {
    console.log("[mensajeria] Preparando evento de pedido", {
      orderId: orden.orderId,
      tipo,
    });

    await publicarComando({
      tipo,
      correlationId,
      payload,
    });
  } catch (error) {
    console.error(
      `[mensajeria] No se pudo publicar evento para orderId=${orden.orderId}`,
      {
        errorName: error.name,
        errorMessage: error.message,
        errorStack: error.stack,
      }
    );
  }
}

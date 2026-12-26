-- El cursor recorre todas las pruebas de un cliente, también las de nombre libre.
CREATE INDEX "pruebas_fisicas_historial_idx"
ON "pruebas_fisicas" ("clienteId", "fecha", "creadoEn", "id");

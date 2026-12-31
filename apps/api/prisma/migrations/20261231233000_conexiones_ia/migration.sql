-- Qué aplicación de IA abrió la sesión. Nulo: la abrió la propia app.
ALTER TABLE "tokens_refresco" ADD COLUMN "conexion" VARCHAR(20);

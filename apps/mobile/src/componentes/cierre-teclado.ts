import { Platform } from "react-native"

/**
 * React Native Web emite onScroll también al tabular o volver al inicio de una
 * lista filtrada. Con "on-drag" esas acciones cortarían la escritura. En móvil
 * nativo sí mantenemos el gesto de arrastrar para ocultar el teclado.
 */
export const cierreAlDesplazar = Platform.OS === "web" ? "none" : "on-drag"

import type { FlujoDelPaquete } from "./tipos";

/**
 * Paquetes de flujos que se precargan en el n8n de cada usuario.
 * Los JSON viven en motor-n8n/workflows/<paquete>/ y sus "id" deben coincidir con los de aquí.
 * Para un cliente nuevo: crea motor-n8n/workflows/<nuevo>/ y agrega su lista aquí.
 */
export const PAQUETES: Record<string, { nombre: string; flujos: FlujoDelPaquete[] }> = {
  kgf: {
    nombre: "Kim Gómez Franco",
    flujos: [
      {
        id: "n4kgf01convfactu",
        clave: "01",
        nombre: "Convertidor de factura en dólares",
        descripcion: "Formulario → tipo de cambio en internet → pesos, IVA y total.",
        credencial: "ninguna",
        reto: "Cambia el 0.16 por otra tasa o agrega un campo nuevo.",
      },
      {
        id: "n4kgf02solicitud",
        clave: "02",
        nombre: "Solicitud interna",
        descripcion: "Formulario para vacaciones, material o sala de juntas con folio automático.",
        credencial: "ninguna",
        reto: "Agrega el campo \"Área\" al formulario.",
      },
      {
        id: "n4kgf03chatbotia",
        clave: "03",
        nombre: "Chatbot asistente KGF",
        descripcion: "Agente de IA con instrucciones FORCATE y memoria de 10 mensajes.",
        credencial: "openai",
        reto: "Activa el flujo y comparte la URL del chat.",
      },
      {
        id: "n4kgf04chatherra",
        clave: "04",
        nombre: "Chatbot + herramientas",
        descripcion: "El agente decide solo cuándo consultar el tipo de cambio y usar la calculadora.",
        credencial: "openai",
        reto: "Pregúntale: ¿Cuánto son 1,500 USD con IVA?",
      },
      {
        id: "n4kgf05redactorc",
        clave: "05",
        nombre: "Redactor de correos",
        descripcion: "Formulario → IA → correo listo para copiar.",
        credencial: "openai",
        reto: "Agrega la opción de tono \"Muy breve\".",
      },
      {
        id: "n4kgf06clasifica",
        clave: "06",
        nombre: "Clasificador de correos",
        descripcion: "Pegas un correo y la IA lo clasifica, prioriza y propone respuesta.",
        credencial: "openai",
        reto: "Agrega una categoría nueva.",
      },
      {
        id: "n4kgf07pideclaud",
        clave: "07",
        nombre: "Pídeselo a Claude",
        descripcion: "Prompt maestro para que Claude te genere flujos que pegas con Ctrl+V.",
        credencial: "ninguna",
        reto: "Crea tu propio flujo con Claude y pégalo en n8n.",
      },
    ],
  },
};

export const PAQUETE_POR_DEFECTO = "kgf";

/** IDs fijos de credenciales que crea el Space cuando hay claves opcionales */
export const ID_CREDENCIAL = {
  openai: "n4credopenai0001",
  anthropic: "n4credanthrop001",
  gemini: "n4credgemini0001",
} as const;

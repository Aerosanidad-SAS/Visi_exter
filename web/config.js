// ============================================================
//  CONFIGURACIÓN ÚNICA - lo que hay que cambiar para poner en marcha
// ============================================================
window.CONFIG = {
  // --- Control documental del formato (PENDIENTE: lo asigna Calidad/SST) ---
  FORMATO_CODIGO: "PENDIENTE",     // ej. "FO-SST-XX"  <- cuando se tenga el código, ponerlo aquí
  FORMATO_VERSION: "PENDIENTE",    // ej. "01"
  FORMATO_FECHA: "PENDIENTE",      // ej. "2026-12-01"

  // --- Aviso de privacidad (versión aprobada por Sistemas + Jurídico) ---
  AVISO_VERSION: "BORRADOR-0",     // cambiar al aprobarse, ej. "2026-12-v1"

  // --- Backend (Supabase). Se llenan al crear el proyecto ---
  // URL de la Edge Function pública "registrar"
  REGISTRAR_URL: "https://dunndzebmaodoremater.supabase.co/functions/v1/registrar",
  // Edge Function pública "salida" (página salida.html)
  SALIDA_URL: "https://dunndzebmaodoremater.supabase.co/functions/v1/salida",
  // Solo para el panel de vigilancia (la clave "anon" es pública por diseño; la seguridad la da RLS)
  SUPABASE_URL: "https://dunndzebmaodoremater.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_ve75gQ8m0idwu_beFerhag_1TnEscT5",

  // --- Captcha (Cloudflare Turnstile, gratis). Vacío = desactivado ---
  TURNSTILE_SITEKEY: "0x4AAAAAAGiVYEfvYAak8oDs",

  // --- Sedes: cada QR lleva ?sede=<codigo>. Debe coincidir con la tabla "sedes" de Supabase ---
  SEDES: {
    corozal: "Corozal", medellin: "Medellín", barrancabermeja: "Barrancabermeja", barranquilla: "Barranquilla",
    bucaramanga: "Bucaramanga", cali: "Cali", carepa: "Carepa", cartagena: "Cartagena", cucuta: "Cúcuta",
    monteria: "Montería", quibdo: "Quibdó", riohacha: "Riohacha", rionegro: "Rionegro", santamarta: "Santa Marta", valledupar: "Valledupar", administrativa: "Administrativa",
  },

  // --- Listas (ajustar a la empresa) ---
  TIPOS_DOCUMENTO: ["CC", "CE", "PA", "PPT", "TI"],
  AREAS: ["Gerencia", "Administrativa", "Operaciones", "Sistemas", "SST", "Sanidad", "Otra"],
  MOTIVOS: ["Reunión", "Entrega / proveedor", "Cliente / usuario", "Contratista / trabajo", "Auditoría / inspección", "Otro"],
  // Solo los motivos de esta lista piden EPS y ARL (control de contratistas, SST)
  MOTIVOS_PIDEN_EPS_ARL: ["Contratista / trabajo"],
};

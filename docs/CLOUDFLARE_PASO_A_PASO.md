# Publicar la web en Cloudflare Pages (paso a paso)

Objetivo: que cada vez que se suba un cambio a GitHub (rama `main`), Cloudflare publique la carpeta `web/` sola.

> Los nombres de botones de Cloudflare cambian de vez en cuando. Si algo no coincide, busca la palabra clave indicada entre paréntesis.

## Antes de empezar
- Cuenta de Cloudflare de la empresa, con permiso para crear proyectos.
- Acceso a la organización `Aerosanidad-SAS` en GitHub, con permiso para aprobar aplicaciones (si no lo tienes, pide a quien sea propietario).
- Repositorio: `https://github.com/Aerosanidad-SAS/Visi_exter` (público, rama `main`).

## 1. Crear el proyecto
1. Entra a **dash.cloudflare.com** e inicia sesión.
2. En el menú izquierdo, **Workers & Pages** (busca "Pages").
3. Clic en **Create application** (o **Create**) → pestaña **Pages** → **Connect to Git**.

## 2. Conectar GitHub
1. Clic en **Connect GitHub** (o **Add account**). Se abre GitHub.
2. Elige la organización **Aerosanidad-SAS**.
3. En **Repository access**, selecciona **Only select repositories** y marca **Visi_exter**.
   - Si la organización pide aprobación, un propietario debe aprobar la aplicación de Cloudflare en GitHub antes de continuar.
4. Clic en **Install & Authorize** y vuelve a Cloudflare.
5. Selecciona el repositorio **Visi_exter** y clic en **Begin setup**.

## 3. Configurar la compilación
Estos valores son importantes. No hay nada que compilar: solo se publica la carpeta `web/`.

| Campo | Valor |
|---|---|
| Project name | `visitas-aerosanidad` (o el nombre que prefieras; define la URL) |
| Production branch | `main` |
| Framework preset | **None** |
| Build command | *(dejar vacío)* |
| Build output directory | **`web`** |
| Root directory | *(dejar vacío, o `/`)* |

Clic en **Save and Deploy**.

## 4. Esperar el primer despliegue
- Tarda 1 o 2 minutos. Al terminar aparece **Success** y una URL como `https://visitas-aerosanidad.pages.dev`.
- Si sale **Failed**, abre el registro del despliegue y copia el último error.

## 5. Anotar la URL exacta
Copia la URL del proyecto, **sin barra al final**. Es el valor que va en `ALLOWED_ORIGIN` de Supabase:

```bash
supabase secrets set ALLOWED_ORIGIN=https://visitas-aerosanidad.pages.dev
```

## 6. Probar que carga
1. Abre la URL en el navegador.
2. Debe verse el formulario con el logo y el aviso amarillo de "formato en configuración". Eso es normal mientras falten el código del formato y la configuración de Supabase.
3. Abre `https://<tu-url>/panel.html`. Debe decir que falta configurar Supabase. También es normal por ahora.
4. Abre `https://<tu-url>/aviso.html`. Debe verse el borrador con los textos resaltados.

## 7. Actualizaciones futuras
Cada cambio que se suba a `main` en GitHub se publica solo en un minuto. Por ejemplo, cuando llenemos `web/config.js` con las URLs de Supabase.

Para ver el historial de publicaciones: **Workers & Pages → visitas-aerosanidad → Deployments**.

## Problemas frecuentes
- **No aparece el repositorio:** revisa que se haya seleccionado en **Only select repositories** y que la aplicación esté aprobada en GitHub (**github.com/organizations/Aerosanidad-SAS/settings/installations**).
- **Pantalla en blanco o error 404:** el **Build output directory** debe ser exactamente `web`.
- **El formulario dice "no está configurado":** es lo esperado hasta llenar `REGISTRAR_URL` en `config.js`.
- **Se publica una versión vieja:** revisa que el cambio esté en la rama `main` de GitHub, no en otra rama.

# Del formato Excel al formato digital (para Calidad / SST)

| Columna del Excel | Campo digital | Cambio |
|---|---|---|
| FECHA DE INGRESO (DÍA / MES / AÑO) | `creado_en` | Un solo campo, **fecha y hora del servidor**; el visitante no la escribe |
| HORA DE INGRESO | `creado_en` | Se toma automática |
| NOMBRES Y APELLIDOS | `nombres` | Igual |
| DOCUMENTO DE IDENTIFICACIÓN | `tipo_documento` + `documento` | Se agrega el tipo (CC, CE, PA, PPT, TI); solo letras y números |
| ÁREA A DONDE SE DIRIGE | `area` | Lista desplegable (editable en `config.js`) |
| MOTIVO DE LA VISITA | `motivo` | Lista desplegable |
| EPS / ARL | `eps` / `arl` | **Solo si el motivo es "Contratista / trabajo"** (finalidad y necesidad, Ley 1581) |
| FIRMA DEL VISITANTE | imagen en bucket privado `firmas` | Firma dibujada + aceptación expresa de que vale como firma |
| HORA DE SALIDA | `hora_salida` + `salida_registrada_por` | La marca vigilancia en el panel |
| OBSERVACIONES | `observaciones` | Visitante y vigilancia |
| CÓDIGO / VERSIÓN / FECHA | `FORMATO_CODIGO/VERSION/FECHA` en `config.js` | Quedan guardados en **cada registro** |

## Campos nuevos
- `empresa`: empresa o entidad del visitante.
- `persona_visitada`: anfitrión.
- `carne`: escarapela entregada (lo diligencia vigilancia).
- `acepta_datos` + `aviso_version`: qué versión del aviso aceptó cada visitante.
- `acepta_firma`: aceptación de la firma electrónica.
- Evidencia: `hash_registro` (SHA-256), `ip`, `user_agent`.

## Cambios de proceso
- La hoja de papel (15 filas) deja de usarse; el **CSV del panel** (separador `;`, abre directo en Excel) sirve para auditorías.
- Durante el piloto se llevan ambos en paralelo 2 semanas.
- Si la autoridad aeroportuaria exige más campos (zonas restringidas), se agregan en `schema.sql`, `registrar/index.ts` y `index.html`.

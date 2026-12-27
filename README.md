# UMBRA INK Members Club · prototipo inicial

Este paquete contiene una primera versión navegable de la tarjeta de fidelización de UMBRA INK, con el logotipo aportado por el usuario.

## Incluye
- Tarjeta digital con cuatro espacios: tres sellos por tatuajes pagados y el cuarto como recompensa Flash.
- Los sellos no tienen caducidad.
- Código QR y enlace individual por cliente.
- Código de referido por cliente.
- Registro administrativo de referidos y validación manual cuando el amigo ya pagó y completó su primer tatuaje.
- Recompensas Flash acumulables por referidos.
- Panel básico de clientes y recompensas.
- PWA instalable y notificaciones locales de prueba.

## Limitación importante de esta primera entrega
Esta versión guarda los datos en `localStorage` del navegador. Por eso:
- Los datos solo existen en el dispositivo/navegador donde se registran.
- El QR y los enlaces de tarjeta funcionan en el mismo origen publicado, pero el registro de cliente debe estar disponible en ese navegador.
- Las notificaciones son locales y de prueba. No envía notificaciones remotas a otros teléfonos.
- No es todavía una versión de producción ni debe usarse como base de datos definitiva de clientes.

## Cómo probar
1. Descomprime el ZIP.
2. Publica la carpeta en un hosting estático HTTPS (por ejemplo, Vercel o Netlify) o ejecútala con un servidor local.
3. Abre la URL y registra un cliente desde el panel.
4. Se mostrará su QR. Abre el enlace para ver su tarjeta.
5. Añade sellos desde el panel. Al tercer sello se genera una recompensa Flash.
6. Registra un referido y pulsa “Confirmar tatuaje pagado” cuando se haya realizado el primer tatuaje.

El QR usa una librería externa cargada desde CDN. Para uso sin conexión completo, habría que alojarla localmente.

## Siguiente fase para producción
Conectar Supabase (autenticación de administrador, base de datos central y reglas de acceso) y un servicio de push (Firebase Cloud Messaging o Web Push con VAPID). Esto permitirá sincronizar tarjetas entre teléfonos y enviar avisos remotos tanto al tatuador como a los clientes. También se debe añadir consentimiento explícito para notificaciones y política de tratamiento de datos personales conforme a la normativa colombiana.

# UMBRA INK Members Club

Tarjetas de fidelidad de UMBRA INK con panel administrativo y datos sincronizados con Supabase.

## Funciones

- Vista pública de tarjeta por código, consultada mediante `get_member_card(p_code)`.
- Inicio de sesión del panel con Supabase Auth para `damian1002cj@gmail.com`.
- Creación, lectura, edición, actualización de sellos/recompensas y eliminación de miembros mediante `public.members`; las operaciones administrativas quedan sujetas a RLS.
- Tres sellos por tarjeta, QR y enlace individual, notificaciones locales opcionales y acceso directo a WhatsApp.
- PWA instalable y diseño mobile-first.

## Contrato de Supabase

La aplicación usa `public.members` con las columnas `id`, `name`, `phone`, `code`, `stamps`, `flash_ready` y `created_at`. El RPC `get_member_card(p_code)` debe ser accesible públicamente y devolver `name`, `phone`, `code`, `stamps` y `flash_ready` para el código recibido. Configura las políticas RLS para que solo el administrador autenticado pueda leer y modificar `members`; la tarjeta pública debe usar únicamente el RPC.

La URL del proyecto y la publishable key se configuran en `app.js`. La clave es pública y RLS debe ser la frontera de autorización; nunca se debe incluir una `service_role` key en este cliente.

## Uso

Publica la carpeta en un hosting HTTPS. Inicia sesión con la contraseña configurada para el email administrativo en Supabase Auth. Registra un miembro para generar el QR y comparte su enlace para consultar la tarjeta. Los errores de permisos de base de datos aparecen en el panel.

El QR se carga desde CDN. Las notificaciones incluidas son locales a este dispositivo; no son notificaciones push remotas.

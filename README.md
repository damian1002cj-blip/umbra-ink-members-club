# UMBRA INK Members Club

Tarjetas de fidelidad de UMBRA INK con panel privado, tarjetas públicas individuales y aplicación web instalable.

## Funciones

- Inicio de sesión con Supabase Auth; la autorización real del administrador la aplica RLS.
- Administración de clientes: alta, edición, eliminación confirmada, búsqueda por nombre/teléfono/código, QR, enlaces compartibles y WhatsApp.
- Tres sellos por ciclo. Al completar el tercero se genera una recompensa; al entregar el Flash, la transacción descuenta la recompensa y reinicia los sellos.
- Historial persistente de sellos y recompensas con identidad del administrador.
- La tarjeta pública consulta exclusivamente `get_member_card(p_code)` y no devuelve ni muestra el teléfono.
- PWA con shell estático cacheado, estrategia de red primero y limpieza de versiones anteriores.
- Revelación individual de cada sello obtenido (pausas de 620 ms), con destello, partículas y celebración final basada exclusivamente en el estado recibido de `get_member_card`; las animaciones no escriben datos.
- Efectos Web Audio activados por defecto en instalaciones nuevas y con preferencia guardada en el dispositivo; el gestor desbloquea el contexto tras una interacción, precarga y normaliza los WAV durante la reproducción, y limita la mezcla para evitar clipping. Los niveles por efecto se ajustan en `audio-manager.js`; la experiencia respeta movimiento reducido.

## Requisitos de Supabase y puesta en marcha

1. En Supabase, confirma que el usuario `damian1002cj@gmail.com` existe en Auth y que su sesión utiliza el email confirmado esperado.
2. Antes de ejecutar el script, revisa duplicados y valores que no cumplen el formato actual. El script no borra ni reescribe clientes:

   ```sql
   select code, count(*) from public.members group by code having count(*) > 1;
   select code from public.members where code !~ '^UI-[A-F0-9]{8}$';
   select regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') as phone_digits, count(*)
   from public.members
   where regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') <> ''
   group by phone_digits having count(*) > 1;
   select code, name, phone, stamps, flash_ready from public.members
   where name is null or length(btrim(name)) not between 1 and 60
      or stamps is null or stamps not between 0 and 3
      or flash_ready is null or flash_ready not between 0 and 1;
   select code, phone from public.members
   where phone is null or length(phone) > 24 or phone !~ '^\+?[0-9() .-]*$'
      or (length(regexp_replace(phone, '[^0-9]', '', 'g')) <> 0
          and length(regexp_replace(phone, '[^0-9]', '', 'g')) not between 7 and 15);
   select code, stamps, flash_ready from public.members
   where not ((stamps = 3 and flash_ready = 1) or (stamps < 3 and flash_ready = 0));
   ```

   Si hay códigos/teléfonos duplicados, códigos en formato distinto o ciclos incoherentes, resuélvelos cuidadosamente antes de continuar para no invalidar enlaces existentes ni alterar premios ya entregados. El teléfono debe ser único cuando se proporciona. No elimines registros para resolverlos.
3. Abre **Supabase Dashboard → SQL Editor**, pega y ejecuta completo `supabase/migrations/202612270001_members_security_and_history.sql`. El script habilita RLS, elimina las políticas anteriores de `members`/`member_history` para reemplazarlas por el acceso exclusivo del administrador y crea RPC transaccionales e historial. Revisa el resultado de ejecución antes de publicar el frontend.
4. Publica todos los archivos en un host HTTPS. El URL del proyecto y la publishable key de `app.js` son configuraciones públicas ya presentes en el proyecto; no sustituyas la clave pública por una `service_role`.
5. Inicia sesión, crea un cliente de prueba, comprueba el QR y recorre el ciclo completo. El RPC valida el email del administrador y el formato `UI-XXXXXXXX` en servidor; RLS y los permisos de columna impiden a la aplicación escribir directamente sellos o recompensas.

### Límites de acceso de base de datos

- `anon` no tiene permisos de tabla sobre `members` ni `member_history`.
- `get_member_card(p_code)` es el único RPC público: valida el formato de código y devuelve nombre, código, sellos y recompensas, nunca teléfono.
- Solo `damian1002cj@gmail.com` puede consultar, crear, editar o eliminar clientes y leer historial. La creación y las transiciones de sellos/recompensas son RPC autenticados; los sellos y recompensas no se pueden modificar con `UPDATE` desde el cliente.
- El historial guarda una copia del código/nombre y permanece tras eliminar al cliente; el administrador que realizó cada cambio queda registrado.
- El script de migración limita códigos a `UI-` seguido de ocho caracteres hexadecimales en mayúsculas. Comprueba datos legados antes de aplicarlo.

## PWA y privacidad

El icono WebP con extensión correcta se incluye como `umbra-ink-logo.webp`; se conserva también el recurso original `umbra-ink-logo.jpg`. El manifiesto declara el MIME real y dimensión real (1536×1536). El service worker solo almacena el shell y recursos estáticos propios, nunca respuestas de Supabase ni datos de clientes. Las actualizaciones activan el nuevo worker y eliminan cachés de shell antiguas.

## Comprobaciones

Validaciones locales del código y recursos se pueden ejecutar con `node --check app.js`, `node --check audio-manager.js`, `node --check reward-reveal.js`, `node --check celebration.js`, `node --check sw.js` y validación JSON del manifiesto. Las operaciones que requieren una cuenta Auth, base de datos Supabase y dispositivo Android deben comprobarse después de aplicar la migración y publicar; no se consideran ejecutadas por esta entrega.

Los sonidos originales están incluidos en `sounds/` y el service worker los precarga junto con el shell PWA. La tarjeta ofrece un control para activar o desactivar el audio; las animaciones visuales continúan funcionando con el audio apagado o con movimiento reducido.

La auditoría de las siete fuentes WAV encontró picos originales entre −7,9 dBFS (`reward.wav`) y −22,6 dBFS (`flip.wav`), sin silencios iniciales o finales significativos. La reproducción ahora normaliza cada fuente al mismo pico de referencia y aplica ganancia separada: sellos 90%, giro 95%, botones 75% y demás WAV 85%. El giro combina su WAV con un deslizamiento filtrado y resonancia breve; cada sello usa `stamp.wav` más un acento tonal. QR, enlaces y confirmaciones se sintetizan con niveles propios. `glow.wav` y `progress.wav` permanecen precargados y configurados, aunque el flujo actual no los invoca. El alta administrativa reproduce el sonido al confirmar y mostrar el nuevo conteo; los sellos de la animación pública quedan en cola si el navegador aún no permite audio y se reproducen al desbloquearse el contexto.

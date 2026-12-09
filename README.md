# Sistema-Regalos-Navidad

# Sistema Software Regalos de Navidad - Municipalidad de San Joaquín

Sistema digital de registro, validación y trazabilidad para la distribución de 13.500 juguetes navideños a beneficiarios de la comuna de San Joaquín.

## 👥 Integrantes
* **Camilo Castillo**
* **Catalina López**
* **Martin Arenas**

* **Docente Guía:** Ing. Helton Smith Bustos Sáez
* **Institución:** INACAP - Sede Santiago Sur
* **Asignatura:** Proyecto Integrado (TIHI43)

## 🛠️ Stack Tecnológico
* **Frontend:** React + Vite (PWA)
* **Backend & Base de Datos:** Supabase & PostgreSQL

## 🚀 Flujo de Trabajo Git
1. Toda nueva característica se trabaja en una rama derivada de `develop`: `feature/nombre-tarea`.
2. Para integrar cambios a `develop`, se debe abrir un **Pull Request (PR)** y solicitar revisión a un compañero.
3. La rama `main` se reservará únicamente para versiones estables listas para evaluación.

## Revisión de registros por Operadores

El panel de operador permite revisar inscripciones, detectar posibles duplicados y cambiar su estado a `Validado` u `Observado`. Antes de usar esas acciones en Supabase, aplica la migración `supabase/migrations/20261118000000_operator_review.sql` desde el SQL Editor del proyecto. La migración permite la lectura global para los roles operador, define una función que solo permite cambiar estados a esos roles y protege los registros `Entregado`.

El panel de Administrador Municipal permite descargar los eventos existentes en `audit_logs` como archivo Excel. Para habilitar la descarga, aplica también `supabase/migrations/20261118000100_admin_audit_export.sql` en el SQL Editor. La función limita la consulta al rol Administrador Municipal y entrega los registros paginados. El archivo incluye eventos, usuario, tabla afectada y datos previos/nuevos. Su contenido refleja únicamente lo que actualmente guarda `audit_logs`; no certifica por sí solo la integridad del registro ni el cumplimiento de un formato oficial. Confirmar con la Contraloría o el área de auditoría los requisitos y el canal autorizado para entregar el archivo.

Para registrar nuevas acciones desde ahora, aplica `supabase/migrations/20261118000200_audit_capture.sql`. Los triggers guardan altas, cambios y eliminaciones de `beneficiarios` y `entregas`, con usuario, fecha y snapshots previos/nuevos. Los registros históricos que no se guardaron antes no se pueden reconstruir. La tabla `audit_logs` queda restringida a consultas a través de la función segura de exportación.

Para permitir que los operadores cambien un beneficiario al estado `Validado`, aplica `supabase/migrations/20261118000300_allow_validated_beneficiary_status.sql`. La restricción conserva `Registrado`, `Observado` y `Entregado`, y agrega `Validado`.

## Seguridad e integridad de datos

Aplica `supabase/migrations/20261208000000_security_hardening.sql` después de las migraciones anteriores. Con ella:

* Solo el **Operador Municipal** registra entregas, y solo de beneficiarios en estado `Validado`. Al registrar la entrega, el beneficiario pasa automáticamente a `Entregado`. Las entregas no se pueden editar ni borrar.
* Ningún rol puede modificar beneficiarios con `UPDATE` directo: los cambios de estado pasan por `operador_actualizar_estado_beneficiario`, y un registro `Entregado` queda bloqueado.
* Al inscribir, la base de datos valida los RUT (módulo 11), los guarda con formato `12.345.678-9`, calcula edad y rango etario con la fecha de Chile, fija el estado en `Registrado` y registra quién hizo la inscripción (`created_by`).
* Los roles válidos son exactamente `Administrador Municipal`, `Operador Municipal` y `Dirigente de Junta de Vecinos` (ver `src/constants/dominio.js`).
* Los usuarios sin sesión no tienen acceso a tablas ni funciones, y las claves foráneas tienen índices.

## Entrega de regalos y edición de beneficiarios

Aplica `supabase/migrations/20261208000100_edicion_beneficiarios.sql` después de `20261208000000_security_hardening.sql`.

**Entrega de regalos** (pestaña *Entrega de regalos* del panel de operador): el operador busca por el RUT del menor o del adulto responsable. Si el adulto tiene varios menores a su cargo, aparecen todos. Solo puede entregar a beneficiarios `Validado`, después de confirmar que revisó la cédula de quien retira, y puede agregar observaciones (hasta 500 caracteres). Para registros ya entregados se muestra la fecha y hora de la entrega.

**Edición de beneficiarios** (botón *Editar datos*): corrige RUT, nombres, fecha de nacimiento, sexo y datos del tutor mediante la función `actualizar_beneficiario`, que valida los datos igual que una inscripción y deja el cambio en la auditoría.

| Rol | Puede editar | Estado después de editar |
|---|---|---|
| Administrador Municipal | Cualquier territorio | Se mantiene |
| Operador Municipal | Cualquier territorio | Se mantiene |
| Dirigente de Junta de Vecinos | Solo su territorio | Vuelve a `Registrado` para una nueva revisión |

Un registro `Entregado` no se puede editar.

## Código QR para retirar el regalo

Aplica `supabase/migrations/20261209000000_codigo_qr_entrega.sql` después de las migraciones anteriores.

1. **Inscripción:** se piden el correo y el celular (WhatsApp) del adulto responsable, ambos obligatorios. En ese momento la base de datos crea un código secreto para el beneficiario (tabla `codigos_qr`, sin acceso directo desde la app).
2. **Validación:** cuando el operador valida al beneficiario, se abre una ventana con el QR y los botones **Enviar por WhatsApp** y **Enviar por correo**. Cada botón abre la aplicación con el mensaje listo, que incluye un enlace (`/#qr=…`) que muestra el QR en el teléfono del tutor. El botón **Enviar QR** de la tabla permite reenviarlo. El código solo se obtiene para beneficiarios `Validado`.
3. **Entrega:** en la pestaña *Entrega de regalos*, el operador escanea el QR con la cámara (requiere HTTPS) y confirma la cédula. Si el QR no funciona, la opción **buscar por RUT** sigue disponible, con el motivo obligatorio. La entrega queda registrada como `QR` o `RUT_MANUAL`.

La función `registrar_entrega` verifica que el código corresponda al beneficiario y es la única vía para registrar entregas. Si cambia el RUT del adulto responsable, el QR enviado antes deja de servir y hay que reenviarlo.

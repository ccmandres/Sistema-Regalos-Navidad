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

## Git
`git checkout develop` significa

## Revisión de registros por Operadores

El panel de operador permite revisar inscripciones, detectar posibles duplicados y cambiar su estado a `Validado` u `Observado`. Antes de usar esas acciones en Supabase, aplica la migración `supabase/migrations/20261118000000_operator_review.sql` desde el SQL Editor del proyecto. La migración permite la lectura global para los roles operador, define una función que solo permite cambiar estados a esos roles y protege los registros `Entregado`.

El panel de Administrador Municipal permite descargar los eventos existentes en `audit_logs` como archivo Excel. Para habilitar la descarga, aplica también `supabase/migrations/20261118000100_admin_audit_export.sql` en el SQL Editor. La función limita la consulta al rol Administrador Municipal y entrega los registros paginados. El archivo incluye eventos, usuario, tabla afectada y datos previos/nuevos. Su contenido refleja únicamente lo que actualmente guarda `audit_logs`; no certifica por sí solo la integridad del registro ni el cumplimiento de un formato oficial. Confirmar con la Contraloría o el área de auditoría los requisitos y el canal autorizado para entregar el archivo.

Para registrar nuevas acciones desde ahora, aplica `supabase/migrations/20261118000200_audit_capture.sql`. Los triggers guardan altas, cambios y eliminaciones de `beneficiarios` y `entregas`, con usuario, fecha y snapshots previos/nuevos. Los registros históricos que no se guardaron antes no se pueden reconstruir. La tabla `audit_logs` queda restringida a consultas a través de la función segura de exportación.

Para permitir que los operadores cambien un beneficiario al estado `Validado`, aplica `supabase/migrations/20261118000300_allow_validated_beneficiary_status.sql`. La restricción conserva `Registrado`, `Observado` y `Entregado`, y agrega `Validado`.
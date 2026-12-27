# Anemoia — Documentación completa (Getting Started → Problemas y soluciones)

> Manual de autoservicio para ejecutar **Anemoia** en local, desplegarlo en **Vercel + Supabase** (nunca GitHub Pages), gestionar envíos literarios por invitación y resolver fallos comunes sin soporte externo.

- **Repositorio:** <https://github.com/Lott-Campuzano/anemoia>
- **Página de ayuda interactiva:** `./ayuda.html` *(se publicará en `/ayuda.html` al importar el repo en Vercel)*

---

## 1. Descripción y arquitectura

**Anemoia** es un archivo literario comunitario por invitación dedicado a poesía, prosa poética, ensayo breve, microcuento, crónica y epístola. Utiliza temas de lectura **Papel** y **Noche**, tipografía editorial (`Newsreader` + `JetBrains Mono`) y arquitectura **Vercel + Supabase** con textos demo auto-retirables.

```text
poemas (anemoia)/
├── index.html          # Portada editorial y modal de lectura
├── archivo.html        # Archivo completo filtrable por género
├── autores.html        # Índice de autores invitados
├── invitacion.html     # Envío de texto mediante código de invitación
├── admin.html          # Panel de curaduría y emisión de invitaciones
├── ayuda.html          # Centro de ayuda interactivo (autoservicio)
├── assets/
│   ├── css/anemoia.css # Tokens Papel/Noche y estilos de ayuda (.an-help-*)
│   ├── img/favicon.svg
│   └── js/             # data.js, supabase-client.js, main.js, help.js
└── docs/
    └── DOCUMENTACION.md# Este manual completo
```

---

## 2. Getting Started (Inicio rápido)

### Requisitos

- Navegador moderno.
- Python 3 (u otro servidor estático) para vista previa local.
- Para producción con datos reales: cuenta **Vercel** y proyecto **Supabase**.

### Ejecutar localmente

```bash
# 1. Clonar el repositorio
git clone https://github.com/Lott-Campuzano/anemoia.git
cd anemoia

# 2. Levantar servidor local
python3 -m http.server 4173
```

Abre `http://localhost:4173/index.html` y `http://localhost:4173/ayuda.html`.

---

## 3. Configuración (Vercel + Supabase)

- **Despliegue:** importa el repositorio en **Vercel** (mantén GitHub Pages desactivado).
- **Variables de entorno:** configúralas en **Vercel → Project Settings → Environment Variables**. Nunca subas claves privadas al repositorio.
- **Retiro automático de textos demo:** mientras Supabase no tenga obras reales aprobadas, se muestran ejemplos demo que se retiran solos al aprobar el primer texto real desde `admin.html`.

---

## 4. Problemas comunes y soluciones (sin necesidad de soporte)

### 1. Siguen apareciendo textos demo en portada y archivo
- **Causa:** Supabase aún no está conectado o no hay envíos reales aprobados.
- **Solución:** Conecta las variables en Vercel, aplica el esquema aislado de Anemoia y aprueba el primer texto real en `admin.html`.

### 2. El tema Papel / Noche no se recuerda
- **Causa:** Navegación privada o `localStorage` bloqueado (`anemoia.theme.v1`).
- **Solución:** Permite almacenamiento local o alterna el tema manualmente desde el botón de la cabecera.

### 3. Mi código de invitación aparece inválido o ya usado
- **Causa:** Los códigos son de uso único y pueden haber expirado o sido revocados.
- **Solución:** Solicita un nuevo código desde `admin.html` o mediante los canales oficiales.

### 4. Error de acceso en `admin.html`
- **Causa:** Sesión expirada, usuario sin permisos RLS de curaduría o variables faltantes.
- **Solución:** Cierra sesión, inicia de nuevo con tu correo admin y revisa `F12 → Console` por códigos `401/403`.

### 5. `file://` bloquea estilos o lectura de scripts
- **Causa:** Restricciones CORS en archivos locales sin servidor HTTP.
- **Solución:** Sirve la carpeta con `python3 -m http.server 4173`.

### 6. Cambios en Vercel Environment Variables no se aplican
- **Causa:** Vercel solo aplica variables nuevas en un nuevo despliegue.
- **Solución:** Haz **Redeploy** en Vercel después de guardar cambios.

### Checklist de autodiagnóstico (5 pasos)
1. ¿Abriste Anemoia mediante `http://localhost:4173` o tu URL de Vercel?
2. ¿Confirmaste que GitHub Pages esté desactivado?
3. ¿Revisaste errores de consola (`F12`) por `401`/`403` o red?
4. ¿Hiciste **Redeploy** en Vercel si editaste variables de entorno?
5. ¿Comprobaste que `localStorage` esté permitido para el tema Papel/Noche?

---

## 5. Contacto oficial (únicos medios)

| Canal | Enlace / Dirección | Qué incluir |
| --- | --- | --- |
| **GitHub Issue** | <https://github.com/Lott-Campuzano/anemoia/issues/new> | Página afectada, tema (`paper`/`night`), navegador y error exacto |
| **Correo electrónico** | [lott-campuzano@proton.me](mailto:lott-campuzano@proton.me) | Asunto `[anemoia] ...` (nunca envíes contraseñas ni claves privadas) |

---

Hecho con <3 por [Lott Campuzano](https://lott-campuzano.vercel.app/)

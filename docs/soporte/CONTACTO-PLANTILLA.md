# Contacto y soporte (plantilla, SIN PUBLICAR)

> Borrador para la página de ayuda y para sustituir el bloque «Contacto» de
> `public/privacy*.html` y de los textos de `src/modules/01-i18n.js` cuando
> exista el correo del dominio. No se enlaza ni se despliega hasta que Juanjo
> decida el dominio y el buzón. No usar nunca el correo personal.

## Bloque para la app (Ajustes → Ayuda)

**¿Necesitas ayuda?**
- Primero, «Pregúntame» dentro de la app: responde sin conexión.
- Si algo no funciona, escríbenos a **[A RELLENAR: soporte@<dominio>]**.
  Indica la versión de la app (Ajustes → Acerca de) y qué estabas haciendo.
- Respondemos en **[A RELLENAR: plazo, p. ej. 2 días laborables]**.
- Nunca te pediremos contraseñas, PIN, claves del banco ni códigos por correo.

## Bloque para la política de privacidad

**Contacto**
Para dudas sobre privacidad o para ejercer tus derechos:
**[A RELLENAR: privacidad@<dominio>]**.
Responsable: **[A RELLENAR: nombre o razón social y NIF si se vende]**.

## Estado del servicio

Si la app no carga, comprueba **[A RELLENAR: URL de estado, opcional]**.
Las caídas las vigila el workflow `uptime.yml` y abren un issue solo.

## Antes de publicar (checklist)
- [ ] Dominio y buzón creados (decisión con coste: ver monitor-soporte-resultado).
- [ ] Sustituir el correo personal en `public/privacy.html`, `privacy.en.html`,
      `privacy.ca.html` y `src/modules/01-i18n.js` (es, en, ca).
- [ ] Traducir este bloque a en y ca.
- [ ] Ningún `[A RELLENAR]` vivo: `grep -rn "A RELLENAR" public src`.

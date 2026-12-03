# Aely en iPhone (versión web instalada)

## 1. Instalar
1. Abre **Safari** (no Chrome ni otro navegador: en iPhone solo Safari instala bien la app).
2. Ve a `https://juanjoavila.github.io/Aely/`.
3. Toca el botón **Compartir** (el cuadrado con la flecha hacia arriba, abajo en el centro).
4. Baja y toca **«Añadir a pantalla de inicio»**. Deja el nombre «Aely» y toca **Añadir**.
5. Cierra Safari y abre Aely **desde el icono nuevo** de la pantalla de inicio (no desde Safari).
6. Entra con **correo y contraseña**. En los dos móviles de la casa se usa la **misma cuenta**: así los dos ven los mismos datos.

## 2. Qué funciona igual que en Android y qué no
Igual: todas las pantallas (Inicio, Gastos, Plan, Cartera, apuntar un gasto, Perfil), la cuenta en la nube, la lectura de bancos, las actualizaciones (se avisa con «Nueva versión» y se toca para actualizar).

No hay en iPhone:
- Leer avisos de otras apps (bancos, Trade Republic, Wallet) para apuntar solo: iOS no lo permite. Los movimientos llegan por la conexión con el banco, desde el Android si comparten cuenta, o a mano.
- Widget, vibración y avisos con la app cerrada.
- Saldo y posiciones de Trade Republic.

El detalle y los sustitutos están en `PLAN.md` (sección 3).

## 3. Si se olvida la contraseña
1. En la pantalla de entrar, pide recuperar la contraseña con tu correo.
2. El enlace del correo se abre en **Safari**, no en la app. Es normal.
3. Cambia la contraseña allí, en Safari.
4. Vuelve a la app (el icono de la pantalla de inicio) y entra con la contraseña nueva.

## 4. Lo que solo se puede comprobar con un iPhone en la mano
Quien lo pruebe, marca sí o no:
- [ ] Arriba (isla o muesca) y abajo (raya de inicio) nada queda tapado ni cortado.
- [ ] Al apuntar un gasto, el teclado no tapa la cantidad ni el botón de guardar.
- [ ] El icono de la pantalla de inicio sale bien (no una captura de la web).
- [ ] Al abrir desde el icono sale la pantalla oscura con el logo, no una pantalla blanca.
- [ ] Al cerrar la app del todo y volver a abrirla, la sesión sigue abierta.
- [ ] El candado con Face ID o huella se activa y abre.
- [ ] Exportar un fichero (copia o informe) deja guardarlo o compartirlo.
- [ ] Tras una actualización, el aviso «Nueva versión» sale una vez y al tocarlo se recarga.

## 5. Límite honesto de las pruebas
Lo probado aquí corre con el motor WebKit de Playwright en Windows, a tamaño de iPhone 14
(`playwright.ios.config.mjs`, `e2e-ios/`). Ese motor es pariente de Safari, pero **no es Safari
de iOS**: no prueba el modo «pantalla de inicio», las zonas seguras reales, el teclado, Face ID
ni la pantalla de arranque. Todo eso queda en la lista de la sección 4.

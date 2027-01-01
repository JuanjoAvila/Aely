# El lag al deslizar entre pestañas — expediente

## Inercia y filas horizontales · 31/12/2026

Con movimiento reducido, el carril cancela el impulso pendiente antes de fijar la única página vecina. Al apoyar otra vez durante un viaje se conserva la posición del contacto y se permite seguir o invertir. Las filas de meses, metas y filtros limitan la dirección táctil en cada extremo. Se mantiene el recorrido interior de la fila, el desplazamiento vertical y la navegación normal fuera de ella. Tirar de una meta tampoco abre Ajustes.

La WebView Android solicita `carrusel-android.js` al arrancar. Se incluye en el paquete y en la caché sin conexión. Si falla o tarda más de 400 ms, se arranca con el comportamiento web. La elección queda fija durante ese montaje para que una respuesta tardía no altere un gesto en curso. El [grupo de pruebas de inercia](TESTING.md#carrusel-en-android) reproduce los fallos en Chromium con datos inventados. Queda para un Android físico verificar los bordes del sistema y la sensación al retomar el movimiento.

## Desplazamiento nativo de pestañas en Android · prueba local del 27/12/2026

**Hay dos síntomas.** Durante un deslizamiento rápido faltan pasos alternos. Más adelante la presentación de toda la app se limita a unas 30 imágenes/s. En la medición temporal, el intervalo mediano entre cambios horizontales pasó de 8,31 a 33,21 ms. En el tramo lento 94 de 105 intervalos duraron cuatro muestras y ninguno menos. Al mismo tiempo el indicador táctil del sistema avanzó en ocho muestras seguidas en las que la página solo cambió una vez. Incluso al descansar la página se distingue el fondo a unos 33 ms. El cálculo descarta un temblor independiente de letras y filas. Queda por aislar el móvil, su WebView y la captura.

**El cambio de ritmo ya se ve en la lista.** Al medir por correlación de fase el desplazamiento de los bordes en los dos lados de la pantalla, la cadencia cae durante la inercia vertical. Después de once imágenes consecutivas con avance vertical, cuatro repiten posición. La pasada horizontal siguiente empieza unos 332 ms después del último avance a ritmo rápido. La frenada horizontal de esa pasada queda descartada como desencadenante. La grabación sola no permite distinguir asignación de frecuencia, entrega de la ventana, coste de dibujo y captura.

**Primer problema reproducido.** En la vía anterior, `touchmove`, el pintado con `translate3d` y la vuelta a la posición final necesitan tiempo del hilo principal. Se hicieron 14 pares de gestos de 340 ms en Chromium 149 de Windows a 60 Hz. Se ocupó el hilo 50 ms de cada 100 ms. La página mide 360 px CSS, DPR 4 y tiene 1200 gastos inventados. Siete gestos arrancan sobre una fila. Los otros siete empiezan más arriba. Desde `GestureScrollBegin` hasta la primera entrega de dibujo con avance, la base `1c601ab8b` tardó de 39,16 a 41,30 ms. Hubo entre 16 y 23 intervalos repetidos por gesto. Con el desplazamiento del navegador tardó de 0,79 a 13,82 ms y hubo cero repetidos. Al levantar el dedo, la mediana del intervalo entre los dos dibujos que rodean ese instante pasó de 60,05 a 16,58 ms. No hubo retroceso y se llegó a 720 px CSS. Son estimaciones de traza con pantalla virtual. En el teléfono se mide aparte.

### Decisiones que cambiaron el resultado

**Volver a tocar al final de la inercia en Android.** En el PC se repitieron 24 inversiones distribuidas en dos grupos, con una tarea de 50 ms de cada 100. En cinco, el primer avance de vuelta llegó después de levantar el dedo. En una, Chromium reconoció el movimiento a los 41,74 ms del apoyo. Se había pedido la parada en la posición visible y llegaron dos avisos más de la ida. Al segundo se reconstruyó el contenedor. El movimiento de la vuelta llegó a la aplicación a los 46,59 ms y encontró otro contenedor.

Si el navegador sigue moviendo la página y han pasado más de 144 ms desde que se soltó con impulso, el primer intento de detenerlo conserva la entrada horizontal cuando el primer aviso de dibujo cubre menos de 24 ms desde el apoyo o el de parada aún no llega a 48 ms. Así sigue entrando la vuelta que ya empezó, incluso si el primer turno fue completo. Con el eje abierto se confirma el primer avance posterior a la parada y se deja pasar el movimiento de los primeros 48 ms. Si un aviso se retrasó más de 24 ms, se pide una posición más antes de reconstruir. Con el dedo quieto esta última espera solo se concede una vez. Se conserva la parada anterior cuando los avisos ya llegan tarde.

Al reanudar una página que quedó a medio camino, el impulso del dedo ya terminó. Se descarta su hora al pedir la llegada. Sin ello, al apoyar el dedo para bajar por Gastos la página aún avanzó 17 px en el PC. Con la corrección se detuvo en las doce repeticiones.

Se añadieron catorce pruebas que simulan estos avisos, la bajada de Gastos, el apoyo quieto y la vuelta durante la recuperación. Diez fallaban con la versión anterior. Se comprueban también los 176 casos previos. Al leer el dedo se reutilizan las diferencias de posición y tiempo. En Ajustes se comparte la escritura de la posición entre arrastre y llegada, con la escala local a cada animación. La prueba de peso conserva su límite. Son comprobaciones en el PC. Falta contrastar este cambio en una WebView física.

**Ajustes al levantar el dedo en Android.** El panel que mueve el compositor arrancaba en la misma posición que ya se había pintado. A 120 Hz simulados, con un último avance de 9, 28 o 48 puntos de pantalla, el siguiente era siempre cero. Después llegaba un salto de hasta 59 puntos. Se reprodujo al abrir y cerrar, también con el tamaño de letra cambiado.

Se conserva el muelle común. En el móvil Android se calculan sus posiciones una sola vez al soltar y se entregan al compositor en porcentajes. La primera muestra continúa a la velocidad que llevaba el panel si va hacia el destino y cabe el paso. La entrega conserva la última posición hasta que se devuelve el control al CSS. En el mismo reloj, los primeros pasos fueron 9, 28 y 48 puntos, sin repetir la última posición. Al abrir se alcanzó el 99 % del recorrido en 192, 200 y 242 ms respectivamente. Al cerrar, en 167, 175 y 208 ms. La comprobación de `gestos-sin-temblor` se ejecuta en el motor por JavaScript y también con Android simulado, con las mismas exigencias y un límite adicional de un punto para la diferencia de ese primer paso en Android.

**Un toque tras bajar por la lista.** En Cartera, la prueba que vuelve a abrir el editor de un bien acerca la fila mientras se cierra la hoja. Sin anclajes después de bajar, el navegador también desplazaba el carril 18 px en horizontal. Al tocar un milisegundo después, el controlador creía que se estaba sujetando una página en marcha. El clic no llegaba a la fila. Sucedió en los tres idiomas con letra normal. Dejar que la hoja se cerrara antes de buscar la fila evitaba ese ajuste en el control de diagnóstico.

El carrusel vuelve a centrar la página cuando se recibe el ajuste en reposo, sin anclajes, sin dedo y sin la primera posición pendiente de un gesto. Se conserva la altura de la lista elegida por el navegador. Sigue siendo posible agarrar una página en marcha. El reloj prueba el mismo desplazamiento en ambos sentidos, también con una primera posición real que se recibe después de levantar el dedo. En Chromium se mantiene la prueba de Cartera completa, con la reapertura inmediata tras guardar.

**Cuando solo llegan los extremos de una pasada.** Al retener el primer avance del segundo gesto de una racha durante 119 ms en el emisor del PC, Chromium entregó a la página un inicio y una suelta separados entre 3,8 y 5,2 ms, sin ningún movimiento intermedio. El desplazamiento entre extremos era de 183 px. En las cuatro series de tres faltó la marca de Plan en la segunda pasada y ninguna terminó en Cartera. Con el emisor a ritmo normal acertó las cuatro series. El retraso se eligió a partir del peor intervalo de una de las rachas de cuarenta. Se desconoce en qué gesto apareció. Los 94 gestos laterales del teléfono contenían movimientos intermedios.

Al levantar se comprueba la dirección, duración y distancia antes de decidir que el dedo solo quería parar el viaje anterior. Si faltan tanto los movimientos intermedios como la primera posición del navegador, se pide la pestaña contigua una vez. Se conserva la frenada habitual cuando hay reloj rápido y se respetan el movimiento vertical, las cancelaciones, los filtros y el segundo dedo. El reloj prueba también la falta de respuesta del navegador después de la orden.

**Hora del último dibujo al soltar en Android.** En la última revisión probada en el OnePlus se hicieron once vueltas de Plan a Gastos con la lista larga. Llegaron en 214,4 ms de mediana, 259,2 como máximo, sin reiniciar la frenada. En otra tanda, sin esa lista y con el fondo de invierno, el propietario vio bien tanto el ritmo como los cambios de sentido. En 63 de 64 pasadas laterales no transcurrieron más de 27 ms entre dos avisos de movimiento tras levantar. En una pasaron 132 ms. La ventana y el contenido tienen relojes distintos. Ese hueco entre avisos no indica cuántas imágenes vio el usuario.

En la excepción de Inicio a Gastos, Android indicó que había cortado el impulso. La web pidió una animación al navegador 111,3 ms después de soltar. En otra salida de Gastos hacia Plan la pidió a los 13,3 ms. El último `requestAnimationFrame` había llegado 12,7 y 12,9 ms después de la hora que llevaba. En el primer caso el sello quedaba justo en los 24,0 ms del límite, con la precisión de la medida. En el segundo tenía 31,8 ms. Las entregas en cambio solo llevaban 11,3 y 18,9 ms. En el primer caso el redondeo impide afirmar de qué lado del límite quedó el gesto real.

Para decidir si se continúa la frenada al levantar, se toma la hora de entrega, como máximo un periodo medido después del sello. Se siguen exigiendo dos intervalos rápidos y el mismo plazo del evento de suelta. El permiso previo de la WebView sigue caducando a los 24 ms. Una devolución tardía no habilita por sí sola el corte en Android. La prueba de reloj cubre ambos lados del límite, las dos direcciones y los casos de reloj realmente parado o suelta retrasada. Chromium comprueba la primera orden, el sentido y el centro en los dos casos de aviso tardío.

**Vuelta a Gastos con una lista larga.** Con el fondo de invierno en el teléfono y una lista de prueba, hubo ocho bajadas sin cambio de pestaña. Al pasar luego de Plan a Gastos tres veces se notó una diferencia. La mediana de la llegada fue de 272,5 ms, pero en esas tres vueltas fueron 445,2, 517,8 y 555,8 ms. La ventana siguió entregando unas 120 imágenes por segundo. La web recibió tres turnos seguidos cada dos refrescos en cada una de las vueltas lentas. Pasados 16, 7 y 3 avances respectivamente, la aplicación pidió otra animación al navegador partiendo desde parado. El siguiente paso tardó entre 24,4 y 33,4 ms y avanzó apenas medio píxel CSS. En el caso más corto de distancia pendiente quedaban 58 px y el paso anterior había sido de 9,8 px.

Con la frenada rápida ya iniciada, un único retraso continúa con el paso previsto. Si el periodo se duplica varios turnos, la aplicación adapta el paso gradualmente al tiempo disponible hasta un máximo de dos periodos. Mantiene la trayectoria hasta la pestaña contigua. Si la llegada ya lleva al menos 50 ms de avance, también conserva el paso ante un único retraso de 58,1 ms como el de la segunda entrada a Plan. Se devuelve el control al navegador si la frenada arranca bloqueada, vuelve a bloquearse, pierde 72 ms de una vez o recibe tres turnos seguidos de al menos 24 ms. La elección del motor **antes** de soltar sigue igual. Con una pantalla ya a 60 Hz al pasar el dedo, la frenada sigue correspondiendo al navegador.

Una prueba del reloj de la propia rama pedía literalmente reiniciar al tercer intervalo de 16,67 ms. Exigía el comportamiento que se vio lento en el teléfono. Se conservó la comprobación de cesión al navegador con tres turnos a 30 Hz y se añadió la comprobación a 60 Hz en ambos sentidos, con límites de duración y tamaño de paso, dirección y centro. Con el reloj de la página en Chromium se inyectan los intervalos de la segunda vuelta lenta en la vuelta de Plan a Gastos a 3331 px de profundidad, con letra pequeña y muy grande. Se comprueba también la restauración de la altura.

En la grabación del 28/12, con la primera corrección de las entregas agrupadas, la página osciló en cinco imágenes seguidas. Cinco franjas coincidieron en +144, −152, +145, −151 y +144 px de vídeo. En un registro de la misma versión se recibió una X 43 px por detrás del centro después de una llegada. Al corregir cada aviso atrasado el siguiente desplazamiento podía llegar en sentido contrario. La primera solución descartaba el anclaje al llegar. En el teléfono quedaron dos saltos de 44 px al apoyar de nuevo el dedo cuando aún faltaban 3 o 4 px para llegar.

La frenada rápida retira el desplazamiento del navegador al aceptar el gesto, antes del primer dibujo. Durante el cambio se conserva la cuadrícula. Un cambio a bloque y vuelta a cuadrícula ocupaba de 8,3 a 12,4 ms en la WebView. Al aplicar `overflow:clip` durante el recálculo de estilo, sin un dibujo intermedio, la mediana del ensayo al iniciar el primer paso fue de 0,2 ms en 53 gestos. Se vuelve a habilitar el desplazamiento programático en X y se conserva la Y. El primer paso parte del desplazamiento que haya llegado, incluso si se recibió después de levantar el dedo. Al descartar una pasada corta se mantiene su corte específico. La prueba con reloj simula una inercia pendiente en ambos sentidos, al llegar y al retomar en marcha. Los gestos nativos del PC no reprodujeron por sí mismos el rebote del teléfono.

Al abrir Perfil se estiraba también Inicio. En dos aperturas, el borde inferior se desplazó 29 y 48 px de vídeo. Cuando Inicio está en el origen, `touch-action` reserva al perfil el movimiento del dedo hacia abajo. Para bajar por la página se mantiene el sentido opuesto. Con la página desplazada se conservan ambos sentidos y la ola nativa. El permiso lo decide Chromium antes del primer movimiento. Se comprueba que al abrir el panel no se entregue además el puntero al desplazamiento nativo y que se pueda volver desde mitad de la página.

**Ajustes en plena entrada (28/12/2026).** En una racha del OnePlus llegó un nuevo toque al carril aún con Ajustes abierto. Hasta soltar no cambió la X. La regla que admite un último movimiento en cola lo trató como una pasada a Gastos. Cerrar el cajón reveló la página que se había movido por debajo. En Android se comprueba al empezar si hay un panel encima. Si es Ajustes se cierra con el mismo gesto, tanto en el panel como en la zona todavía sin cubrir. Al invertir se parte del lugar visible del panel. En el reloj de Chromium el primer movimiento de 14 px tenía un desfase de 178 px si se cogía el panel a media entrada. Se comprueba también que el carril no se mueva si el navegador había asignado el contacto al fondo.

**Prueba temporal del impulso horizontal.** El [controlador de Chromium](https://github.com/chromium/chromium/blob/main/components/input/fling_controller.cc#L396-L406) puede contar la inercia desde la última actualización del arrastre. [WebView](https://github.com/chromium/chromium/blob/main/android_webview/java/src/org/chromium/android_webview/AwContents.java#L3480-L3499) transmite una llamada a `flingScroll(0,0)` al [gestor de eventos](https://github.com/chromium/chromium/blob/main/ui/android/event_forwarder.cc#L359-L375), que en ese código cancela el impulso y sale sin iniciar otro. Es una pista de la fuente pública, no una garantía de la implementación instalada.

En la APK de depuración, con la app delante y solo para alternar pestañas, `adb shell dumpsys activity com.micartera.app.debug/com.micartera.app.MainActivity fuvy-fps impulso` activa una comparación durante un máximo de 48 s. Repetir con `impulso-fin` para detenerla y leer una marca por contacto. El guion indica gesto fuera de la selección. Los valores 0, 1, 2 y 3 indican respectivamente control, llamada inmediata, en la cola de la vista y antes del siguiente dibujo. Una x indica error. Al salir de la app o terminar el plazo se deja de intervenir. No se guardan las coordenadas. El ensayo no está activo en uso normal y no se habilita en la APK de distribución.

**El impulso de la WebView sí cambia el primer avance.** En el OnePlus se compararon cuatro turnos, intercalados en bloques de cuatro. Se emparejaron los 86 contactos de Android con los 86 de la web. El pico es el mayor incremento de posición en el sentido del gesto durante los primeros 32 ms tras la hora de levantar. Se usan píxeles de `scrollLeft` con una página de 391,3. Los avisos de la página pueden agruparse. No son fotogramas de la pantalla.

| Intervención al soltar | Gestos | Duración del dedo, mediana | Pico mediano | Más de 30 px |
| --- | ---: | ---: | ---: | ---: |
| Sin intervención nativa | 21 | 112 ms | 31,5 px | 12 |
| Inmediata | 21 | 113 ms | 15,0 px | 1 |
| Cola de la interfaz tras despachar el toque | 22 | 113 ms | 14,2 px | 0 |
| Siguiente dibujo | 22 | 109 ms | 27,9 px | 9 |

En 20 de 21 bloques completos el pico de la cola fue menor que el del control. En los 21 fue menor al dividirlo por la media de los pasos vecinos. La mediana de ese cociente bajó de 2,4 a 1,1. El paso anterior es el último avance en los 35 ms previos y el posterior el primero entre 32 y 75 ms. Comparación exploratoria en ambas direcciones con un solo usuario. No mide la nitidez de la pantalla ni aísla lo que se sintió en cada gesto.

**Uso normal desde Android 12.** Durante un desplazamiento lateral de un dedo se pregunta una vez al propio carril qué vecinos admite. La llamada asíncrona solo devuelve dos bits. La página puede responder antes de que llegue el primer `touchmove` agrupado. Requiere que esté recibiendo el toque y se hayan observado dos intervalos rápidos y recientes. Sin esa respuesta antes de levantar, con filtros, paneles, movimiento reducido o una web antigua se conserva la inercia del navegador. Se descartan también los giros del dedo, movimientos verticales, varios dedos, cancelaciones y sueltas que llegan tarde. La orden se encola después de entregar el toque a la WebView, sin esperar al próximo dibujo. Caduca con el apoyo siguiente, al pausar, al cambiar el ancho o al pasar 24 ms. La página mantiene el control del destino.

Para observar la integración sin alternar tratamientos, usar `impulso-ver` en la misma orden de depuración y terminar con `impulso-fin`. Un 2 indica que llegó a ejecutarse la llamada y un guion que se conservó el comportamiento normal. Una x indica error. La observación termina al pausar o tras 48 s.

**Primera pasada al salir del reposo.** Tras la recarga, el OnePlus mostró la marcha atrás que se percibía al empezar. Se registraron las órdenes de `scrollTo` del carril y las posiciones notificadas por `scroll`. De 32 pasadas, la primera ya iba por 113,86 px. La orden a 127,86 recibió una posición de 14,13 a los 10,7 ms. La orden siguiente fue a 34,14, unos 94 px por detrás de la petición anterior. La lectura se parece al incremento de la orden, sin la posición inicial. No se observó en qué punto del compositor se perdió la posición. Al salir del reposo, la ventana había pasado de 60 entregas en un segundo sin contacto a 81 en el del primer toque y 120 en el siguiente.

Para tomar la frenada se retira el anclaje y se cierra la X al dedo. El paso por `overflow:clip` pasa a hacerse una sola vez cuando ya va a reabrirse la X, incluso si se toca antes de llegar al destino. Así no se desmonta la caja de desplazamiento al recibir el último avance del dedo. Se conserva la distancia pedida en el dibujo anterior. Si llega una lectura retrasada, no añade esa distancia al recorrido pendiente. Si el navegador ya ha avanzado, se usa su nueva posición. La prueba de reloj inyecta la misma pérdida de desplazamiento en ambos sentidos y la de Chromium cambia la lectura tras la primera orden, con dos tamaños de letra. Es una reproducción del efecto en el controlador. Al introducir la lectura retrasada, la segunda posición de Chromium con letra pequeña fue de 33,70 px, frente a los 34,14 de la orden de la toma. El PC no reproduce por sí solo el salto del compositor.

En otra primera pasada de la misma instalación, los pasos pasaron de unos 16 px a 0,6 y el trayecto se prolongó hasta 545 ms. Un intervalo aislado de 25 o 33 ms podía transferir el viaje restante a una animación nativa desde reposo. Se conserva un solo paso tras ese retraso. Un bloqueo de 50 ms o tres intervalos lentos sucesivos siguen delegando la llegada al navegador.

**Primera pasada al salir del reposo, antes de levantar.** En la siguiente prueba del teléfono, de 66 cambios medibles, el primero ya no retrocedió los 100 px. Sí se quedó parado. El nativo recibió autorización del carril y detuvo el impulso. Tras levantar, con la página en 70,11 px, un retroceso a 69,02 activó la recuperación `smooth` al superar 1 px en sentido contrario. La aplicación pidió el centro en 391,3 a los 15,3 ms de levantar. Entre los avisos de movimiento hubo un hueco de 38,7 ms. La página avanzó entonces solo 0,55 px. Llegó al centro a los 609,2 ms, frente a los 312,5 de la segunda pasada. En los 65 cambios siguientes no volvió a haber un intervalo de más de 25 ms entre avisos de avance durante los primeros 132 ms de la suelta. En la prueba con la lista en movimiento los 18 cambios terminaron en su sitio y el mayor intervalo fue de 17,3 ms.

En el laboratorio se reprodujo la elección de `smooth` con un intervalo de 25 o 33 ms entre dibujos durante el arrastre, después de que Android consultara el reloj. Es una causa suficiente para la recuperación observada. En esa ronda no se instrumentó el reloj del teléfono para distinguir cada intervalo de dibujo. Se exige igual que antes haber medido dos turnos rápidos en ese mismo apoyo. Se conserva esa medida tras un intervalo aislado, igual que durante la frenada. Se descarta tras tres intervalos lentos sucesivos o una tarea de 50 ms. Las pruebas incluyen las dos direcciones y dos tamaños de letra. No se ha modificado la curva de llegada.

**Al encadenar Perfil y Ajustes.** El usuario percibió un parpadeo al entrar en uno de los dos. En la ronda se abrieron y cerraron tres veces Perfil y siete Ajustes sin movimiento del carril. Al repetir sus tiempos en Chromium con una página de prueba, el velo de Perfil al soltar pasó por tres cambios de filtro, poner, quitar y volver a poner. Caben en un mismo fotograma. Al crecer el panel se veía el cambio de fondo con la tarjeta aún a media escala. En el móvil Android, donde Perfil ocupa todo el ancho, se mantiene el velo del arrastre y su fundido sin activar desenfoque bajo un panel opaco. La vista ancha y las demás plataformas conservan el filtro.

Al repetir aún más rápido la reapertura de Ajustes, el carril estaba quieto pero el borde visible del cajón se iba a la izquierda al reclamar el nuevo gesto. Al interrumpir el cierre en el reloj de la prueba, desaparecían 146,1 px con los dos tamaños de letra. Ahora se conserva el borde al reabrir, igual que al agarrarlo para cerrar. El nuevo dedo sigue decidiendo por sí solo si se abre. El registro del móvil no midió en qué fotograma cambió el aspecto de los paneles. No se puede atribuir aquel parpadeo a uno de los dos con certeza.

**Segunda pasada tras el arranque.** La primera se sintió bien y llegó a menos de 1,1 px del centro en 271,8 ms. En la segunda, tras catorce avances, el intervalo entre dos turnos pasó de 8,3 a 41,5 ms. Aún quedaban 129 px. La aplicación abandonó la llegada en curso y a los 170,3 ms de levantar pidió otra desde parado. El siguiente aviso de movimiento llegó 26,3 ms más tarde y solo avanzó 0,55 px. La orden y los intervalos constan en la web. Falta identificar qué demoró el turno, y no se sabe cuántos dibujos llegaron al panel físico.

Se conserva el siguiente paso de la misma trayectoria tras un intervalo aislado de menos de 50 ms. No se avanza cinco veces más al recuperar el turno. Se mantiene la cesión al navegador al detectar una tarea larga o tres turnos lentos sucesivos. Con 41,5 y 41,67 ms entre avisos, en los dos sentidos, la secuencia de posiciones y el destino son los mismos que sin pausa. También se ensayan la pausa antes de soltar, el primer turno tras levantar y los 50 ms de bloqueo.

**Perfil, vuelta a Inicio y entrada en Ajustes.** El usuario situó un parpadeo en el botón de primera cuenta. Las tres veces que repitió la secuencia empezó el contacto de Ajustes entre 244 y 310 ms después de cerrar Perfil. En Chromium se repitieron sus tiempos y desplazamientos con datos inventados. El botón mantuvo su nodo, tamaño, posición, color y opacidad. Al alternar `overflow` en la raíz, el navegador cambió seis veces por secuencia la capa que dibujaba Inicio. Cuatro cambios correspondían a Perfil y dos a Ajustes. Por separado, cambiar `pointer-events` en el contenedor invalidaba el estilo de los descendientes incluso cuando la capa se mantenía.

En el carril nativo se conserva la raíz desplazable y la misma cubierta transparente de los paneles recoge los nuevos toques desde que se reconoce el gesto. El primer dedo ya está separado por `touch-action`. Se mantienen los bloqueos de las hojas, los recibos y la reordenación de filas. Al repetir las tres secuencias ya no cambió la capa de Inicio. Se comprueban además la cancelación y el acceso al botón una vez despejado el fondo. El cambio de capa se observa en el ordenador. Para atribuirle el destello hace falta contrastarlo en el dispositivo.

**Primera inercia tras actualizar.** El teléfono confirmó que ya no se veía el destello del botón al volver de Perfil y abrir Ajustes, pero aún se notaban dos tropiezos iniciales. En el primero, con el corte solicitado por Android, la página avanzó más de lo pedido en varios turnos sucesivos. La segunda orden fue de 95,44 px y se leyó 132,34. Los seis adelantos consecutivos fueron de 36,90, 32,75, 40,42, 45,01, 45,32 y 40,65 px. La página llegó a 448,91 px para un centro en 391,30. En el segundo gesto hubo otra espera de 40 ms entre avisos. Ya no reinició la llegada.

En tres tandas con descansos y otras tres tras recargar la web sin instalar nada, el propietario consideró buenos todos los recorridos. Tras la recarga hubo una lectura aislada de 9,51 px al pedir 99,93, justo tras leer 90,49. El siguiente paso se pidió a 109,89 y se leyó 109,78. Una notificación retrasada no demuestra un salto visible. Ni el reposo ni recargar la web bastaron para repetir el exceso de 57,61 px ni la pausa en la segunda llegada.

Si el compositor añade más de 2 px a lo que se le acaba de pedir, se descarta ahí el impulso pendiente y se sigue desde lo que ya ha recorrido. Se conserva la caja en el primer dibujo, ante un redondeo o una posición atrasada. No se repite el corte al reabrir el eje. En el ensayo que inyecta la secuencia mientras siga el impulso, antes se superaba el centro. Ahora se llega sin pasarse, también con 1375 px de lista bajada. La prueba de reloj cubre ambos sentidos y la de Chromium dos tamaños de letra. Se inyectan los avances observados. El ordenador no genera por sí mismo la misma inercia.

**Barra y cabeceras con nieve.** En el fondo de Inicio, abrir Ajustes quitaba la clase que mantenía la barra oculta. En el carril nativo se mantiene mientras se abre y se cierra. Subir al tope o cambiar de pestaña sigue mostrándola. Se retira el temporizador antiguo de la transparencia del borde superior, cuya condición de entrada ya nunca se activaba.

Al mover Gastos sobre el lavado fijo de Invierno se recortaba otra copia opaca del fondo detrás del título. En la prueba de 360 px con letra pequeña se veía un rectángulo de unos 103 px de alto. Había otro de unos 48 px sobre Plan. La misma franja en color liso se confundía con el fondo. Ahora ambas cabeceras solo cubren contenido cuando lo tienen por debajo al hacer scroll. La prueba mantiene el dedo entre las dos páginas con Invierno y Navidad. Otra comprueba que al salir de una lista ya bajada y volver desde ambos lados se conserva su altura y el fondo de la cabecera. Queda por distinguir el parpadeo aislado observado al pasar por Gastos.

Con los copos detenidos en el mismo instante, se compararon 8496 píxeles de la franja superior contra el fondo de Inicio. Se cuenta una diferencia si algún canal varía más de 2 sobre 255. En mitad de la entrada de Gastos cambiaron 3593 con Invierno y 4099 con Navidad. A mitad de la salida hacia Plan, 7252 y 8202. Con el cambio no varió ninguno. Sin decoración tampoco variaron, antes ni después. El ensayo separa la diferencia de fondo del coste de animar la nieve.

1. **Una raíz de desplazamiento.** La primera versión horizontal con scroll vertical dentro falló el control de ola. [Blink excluye una raíz implícita con un antepasado que recorta](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/core/page/scrolling/root_scroller_controller.cc). Usar el documento para X perdía la salida de Inicio con la promoción implícita activa. Ahora `.track.track-nativo` ocupa la pantalla y lleva ambos ejes, sin transformaciones, filtro ni promoción forzada. Las columnas vecinas están listas para pintar. La página que da altura a la fila cambia al llegar y entrega su Y. Mantener el ancho de pantalla al girar y extender el margen de snap vertical de las vecinas permitió volver sin perder los 4000 px de una lista de prueba.
2. **El primer movimiento importa.** Un solo `touchmove` cancelable sobre las filas mantuvo la demora incluso con scroll nativo. En la prueba dirigida dentro de Gastos dio entre 37,70 y 44,38 ms antes y entre 1,12 y 12,58 ms con escucha pasiva. Al levantar una fila para reordenar se bloquea la caja. [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) reserva el recorrido hacia Ajustes en Inicio y se respeta el scroll horizontal interior. Cerca de 45 grados se protege Y para que el navegador no cambie a la vez de pestaña.
3. **Un destino por gesto.** Con `scroll-snap-stop:always`, en una pantalla de 393 px un recorrido de borde a borde llegó de Gastos a Cartera. Ofrecer anclajes solo en el origen y sus vecinas evita ese salto. Al arrastrar se limita la elección cuando ya hay movimiento real y se supera el umbral. Esperar siempre a `touchend` dejó que, tras una pausa breve, el navegador retrocediera 11–12 pasos y después corrigiera de golpe. Quitar el anclaje de salida sin que hubiera empezado el desplazamiento provocó un salto de una pantalla. Si Android cancela, si el dedo rectifica o si se mantiene quieto tras un gesto insuficiente, también se revoca la inercia provisional. En una pasada que solo cuenta por velocidad el temporizador puede caducar antes de que se entreguen los últimos eventos. Se pausa el anclaje sin bloquear el arrastre y se decide por las marcas de entrada. Esperar a que empezara la vuelta y reponer el anclaje dejó que un avance de 32 px volviera a cero y saltara a 393 px de golpe. Se prueba el recorrido intermedio en los dos sentidos con los últimos eventos retrasados 125 y 130 ms. Si se retoma la inercia se puede detener, invertir o continuar. Al llegar, [scrollend](https://developer.chrome.com/blog/scrollend-a-new-javascript-event/) confirma la posición. Si dejan de llegar posiciones se reanuda el viaje con el motor nativo. En 2 de 16 series de tres pasadas por sentido, esa orden se cruzó con el siguiente dedo y terminó en la pestaña anterior cuando la barra ya señalaba la nueva. Si llega una parada anterior se conserva el último destino confirmado y se pide al navegador el tramo que falta. La barra admite saltos de varias pestañas. Reducir movimiento lleva al destino al soltar.

   Un toque al principio de la inercia puede interrumpir el lanzamiento y aun así dejar activo [el anclaje de fin de gesto de Chromium](https://raw.githubusercontent.com/chromium/chromium/149.0.7827.55/cc/input/input_handler.cc). Con la X oculta y una orden instantánea la página continuó bajo el dedo en 7 de 12 controles. En la primera solución se esperaban dos turnos de dibujo. Si el dedo seguía quieto se renovaba la caja de desplazamiento conservando ambos ejes. Una orden de la barra sí se puede detener directamente. Si el dedo se mueve, se aprovecha ya ese primer movimiento para escoger dirección. En el control de apoyo quieto se mantuvieron las doce posiciones. La renovación puntual costó 5,7 ms de mediana en el PC, incluida la lectura de tamaño para medirla. Con una tarea de 50 ms cada 100 ms y el segundo dedo quieto se encontró otra diferencia. La posición leída en el hilo principal puede ir por detrás de la imagen. Si el segundo turno de dibujo llega más de 16 ms tarde, se espera uno más como máximo. En 18 controles ópticos por versión, la anterior (`3c275230f`) retrocedió siete veces y la segunda (`0931cd455`) ninguna. La mediana del último cambio tras tocar pasó de 65,28 a 59,58 ms. Al retomar a los 5 ms, una pasada siguió avanzando hasta 90,62 ms. La página puede tardar en detenerse bajo carga.

   Al separar el primer toque de la vuelta a tocar se encontró un caso que depende del reloj. En Chromium completo sin limitar la GPU, 9 de 72 pasadas rápidas mostraron un retroceso de 4–7 px en una franja de referencia. Se pedía parar al segundo turno de dibujo, antes de recibir el movimiento que ya se había producido. Si el dedo siguió moviéndose hasta soltar, hay menos de 12 ms entre turnos y han pasado más de 24 ms desde que se soltó, se concede un turno más como máximo. Se intenta parar sin reconstruir la caja y solo se renueva si la posición sigue cambiando. La barra, el segundo toque inmediato y la pausa antes de soltar conservan la parada en dos turnos. Cuando Chromium agrupa la última muestra con el final, el intervalo entre las dos últimas muestras permite reconocer que el dedo había frenado. En el motor reducido la llegada de una orden anterior hizo retroceder la imagen 56 px. Se cancela con los anclajes en pausa si se envió justo al entrar el siguiente contacto. Cuando ya llevaba más de 24 ms en marcha, imponer la posición anterior llegó a hacerla retroceder 18 px. Estos controles usan imágenes sintéticas del PC. No miden la pantalla del teléfono.

   **Al volver a Gastos también se puede querer bajar.** En una secuencia de dos pasadas y un tercer contacto vertical, dos de siete intentos se quedaron en cero pese a tener 5843 px de lista por recorrer en el ejemplo. El navegador reconoció el gesto a los 25 ms. La orden para detener la inercia reconstruyó la caja en ese mismo turno. Las dos renovaciones que coincidieron con el comienzo del desplazamiento en el contraste con distintos tiempos de entrada lo cancelaron. Evitar siempre esa renovación al segundo turno introdujo otro fallo. Al agarrar la página con el dedo quieto, avanzó otros 7 px en dos de tres intentos.

   Cuando el primer aviso de dibujo llega inmediatamente al tocar, dos avisos aún no equivalen a dos periodos. Se compara el tiempo desde el contacto con el intervalo entre avisos. Si el primer intervalo fue parcial, se detiene la X conservando la caja y solo se renueva si sigue avanzando sin movimiento del dedo. Cuando ya han pasado dos periodos, sigue la parada directa. Si el dedo se detuvo antes de soltar, Chromium puede iniciar un segundo anclaje. Dejarle el mismo margen tras un primer intervalo de 15 ms hacía avanzar otros 54 px con el dedo quieto. Tras esa pausa solo se da margen si el primer turno fue corto (menos de 12 ms).

   En el contraste con tres contactos se adelantó la entrada vertical hasta dejar unos 7–32 ms desde la suelta. Decidir por el tiempo entre contactos dejó seis de doce bajadas en cero. Con la distinción anterior la lista bajó entre 508 y 542 px en las doce. Todas acabaron en Gastos, aunque en tres la selección aún no se había actualizado al volver a tocar. El navegador puede haber avanzado más de lo que indica la última posición que ve JavaScript. Al imponer la lectura del inicio del contacto en lugar de esperar al dibujo, la página retrocedió hasta 43 px en el control óptico a 60 Hz. Se ha descartado esa variante. La primera solución aún perdía el scroll tres de ocho veces cuando la bajada se hacía más despacio.

   **Si el dedo ha frenado, parar el anclaje antes de soltar.** En el primer ensayo se pausaron los anclajes al pasar por distancia y estar 24 ms sin recibir otro movimiento. El apartado sobre la inversión explica el cambio posterior a 72 ms. La primera muestra tras la pausa puede venir junto con el final del contacto, así que los anclajes se reponen al confirmar la reanudación con la muestra siguiente. Si se suelta en reposo, el navegador termina la pasada con su desplazamiento suave. Hacerlo desde la última posición que ve JavaScript al levantar el dedo llegó a hacer volver la página 6,5 px. En el primer control de diez pasadas, tras dar un dibujo completo para recibir la última X, hubo un retroceso de 0,5 px. En la repetición hubo cinco de entre 0,25 y 0,5 px. El siguiente contacto puede cancelar la orden en espera. Con los anclajes aún en pausa, se conservó la altura de Gastos en los seis apoyos y respondieron las ocho bajadas lentas. Son pruebas sobre listas sintéticas de PC. Falta el contraste en el teléfono.

   **Interrumpir el ajuste en curso.** Si justo después de frenar y soltar se invierte el arrastre, el desplazamiento suave anterior puede seguir empujando. Dos de tres inversiones recorrieron más de 150 px en contra del dedo, aunque al soltar acabaron en la pestaña correcta. Si se cancela la orden al tocar pero se repone el anclaje en el primer movimiento, la página puede saltar al origen (96–127 px). Por eso se corta la orden que ya arrancó y se mantienen pausados los anclajes hasta decidir el destino del nuevo arrastre. Se comparó la posición en cada turno durante el contacto. Tres pasadas en cada dirección avanzaron 62–109 px sin pasos contrarios.

   **Dos muestras entregadas juntas al soltar (28/12/2026).** Al frenar 112 ms antes de levantar, Chromium puede entregar una muestra de los 79 ms a los 190 ms. En el registro de órdenes se había pausado el anclaje en el 103. La muestra era de antes de esa pausa y lo reactivaba a tiempo de iniciar un viaje que siguió otros 253 px después de pedir la parada. En el control de escritorio con dos relojes, se reactivó en 30 de 32 pasadas. Se compara la hora del movimiento anterior con la del temporizador para exigir dos movimientos posteriores a la pausa antes de reanudar. Si una parada pedida tras frenar no detiene la X, se comprueba la posición en el siguiente desplazamiento antes de renovar la caja. Al repetir el control no se reactivó el anclaje en ninguna de las 32 y ninguna necesitó la renovación.

   **Invertir sobre la parte de Inicio que aún se ve.** Si el siguiente contacto llega antes de actualizar la barra y el propio contenido, `touch-action` de Inicio todavía puede reservar para Ajustes el sentido de vuelta. En un contraste con apenas 3 ms entre dedos se llegó las cuatro veces al destino, pero solo una inversión avanzó a favor del dedo durante el contacto. Con la corrección del reloj a solas las otras tres se quedaron quietas. Al limitar la reserva a Inicio en reposo, las cuatro avanzaron en el sentido esperado, 77–114 px. Se mantuvo la posibilidad de abrir Ajustes al volver. Contar desde la pestaña marcada al tocar también puede dar una expectativa equivocada. Se contrastan la secuencia completa, la posición real durante el contacto y el destino al terminar.

   **Fin breve e inversión (28/12/2026).** En los once últimos contactos laterales medidos el indicador queda quieto entre 32 y 44 ms antes de desaparecer. La hora de levantar el dedo no se conoce. Al simular la suelta en ese instante y bloquear el hilo 50 ms de cada 100, el umbral de 24 ms provocó 40 órdenes de ajuste en 44 contactos. En ocho se vio un paso atrás de más de 1 px CSS, con un máximo de 46 px. En otra tanda llegó a 96 px. La orden podía partir de una posición que el compositor había dejado atrás. Se variaron solo los milisegundos de espera. A 48 ms hubo un paso atrás de 3 px y a 60, 72 y 84 no hubo ninguno en esas cuatro rachas desde Plan. Se usan 72 ms para cubrir también una muestra agrupada, con margen antes de la parada larga de 112 ms del control. Cambia la decisión de interrumpir el anclaje. El primer movimiento sigue a cargo del navegador. Se comprueba también la hora del freno cuando la pasada se anticipó solo por velocidad.

   **Recuperar solo si se ha parado.** En otra racha la imagen pasó de 74 a 348 px y después volvió a 237 px. Al vencer el plazo de 96 ms, el hilo principal aún leía 74 px y lanzó un segundo viaje. Se espera a que el navegador entregue los eventos de desplazamiento del siguiente dibujo antes de decidir si hay que recuperar una inercia perdida. La comprobación queda anulada si se vuelve a tocar, si se llega al centro o si se desmonta la página.

   **Último toque antes de la primera posición.** En una prueba de espera aislada, al empezar el nuevo gesto el anclaje anterior ya estaba centrado y faltaba su aviso de fin. Llegó la suelta y el hilo principal aún veía la misma X. Al quitar el anclaje de salida sin esperar el primer avance, la imagen llegó a ir de 583 a 203 y de 186 a 529 px. En la prueba de reloj se reprodujo la retirada anticipada del anclaje en ese orden de eventos. Ahora se conserva hasta que llegue una posición distinta, también si se recibe antes el aviso de fin. En el control de los dos sentidos se verifica que al avanzar solo quede el destino correcto. Los 20 casos anteriores seguían pasando. Los seis nuevos fallaron con el código anterior y ahora pasan los 26. El reloj prueba el orden de los eventos. La llegada visual se comprueba por separado.

   **Inercia de la ida al cambiar de sentido.** Al invertir con el hilo principal ocupado se llegó a ver un salto de 352 px CSS aunque la pestaña final fuera la correcta. En otro ensayo de dos gestos, uno de los siete cambios de vuelta pasó de 696 a 306 px en 16,61 ms y siguió hasta Inicio, saltándose Gastos. Se leyó una franja de color en cada imagen del navegador de laboratorio. La X que se lee al tocar puede seguir cambiando por la inercia de la ida hasta que se sujeta la página. Además, el viaje anterior puede finalizar en el centro con el dedo nuevo ya puesto. Conservar el anclaje en ambos casos hasta salir del centro y de la última posición que se sujetó. Tres controles del reloj reproducen la llegada al centro, una parada a 6 px y un último avance antes de sujetar, incluso con un aviso repetido en la misma X. Los tres retiraban la parada antes de tiempo con el código anterior.

   **Si sigue en la salida después de invertir en marcha.** En una de veinte inversiones, tras levantar se llegó al centro de la ida y se permaneció allí unos 135 ms hasta el primer avance de la vuelta. Si aún no hay primera posición nueva y se volvió a tocar en plena inercia, hacer la comprobación a los 24 ms y esperar a los avisos del siguiente dibujo. Si la página se mueve o ya hay una recuperación en curso, mantener el margen de 96 ms. Otro par de controles cubre tanto la parada como la posición que llega justo a tiempo y evita una segunda orden. Con las cinco secuencias nuevas, el código anterior pasaba 26 de 31 y ahora pasan las 31.

   **Conservar la primera bajada tras una suelta breve.** Con el margen de 72 ms, tres de 48 bajadas tras dos pasadas se quedaron en cero. Las tres coincidieron con la renovación del contenedor a los 38–48 ms. El navegador había reconocido la bajada a los 33 o 43 ms. Atender antes al puntero no bastó. Adelantar la renovación podía hacer retroceder la imagen hasta 103 px al interrumpir una inercia bajo carga.

   En el primer cambio, si al soltar ya no hay impulso, los dos intervalos finales son menores de 72 ms y se vuelve a tocar pasados más de 24 ms, se conservaba la caja original durante los primeros 48 ms del nuevo contacto. El primer movimiento horizontal o vertical cancela la parada en cuanto se reconoce. En ocho bajadas con el ritmo más lento se pasó de cinco respuestas de más de 40 px a ocho. Hay una contrapartida al apoyar sin arrastrar. En diez contactos sin carga el último cambio de posición pasó de 47,55 a 61,03 ms de mediana. Con una tarea de 50 ms cada 100 se registraron dos pasos atrás de hasta 44 px en diez contactos y tres movimientos tardíos. En el control hubo un paso atrás de 40 px y un movimiento tardío. En las ocho continuaciones horizontales, cuatro por sentido, la banda se desplazó hacia el destino antes de terminar el contacto y acabó en el centro previsto. Se mantienen los controles para la inercia normal, la barra y el freno largo. Las siete pruebas nuevas de llegada, recuperación y cambio de eje fallaron con el código anterior.

   **Una bajada puede estar en cola más de 48 ms.** En otra racha bajó la lista en 47 de 48 intentos. En el restante Chromium ya había reconocido el eje a los 57,5 ms. El turno previsto a los 55,1 ms llegó 12,7 ms tarde, renovó la caja y anuló el primer movimiento vertical, que se recibió 4,8 ms después. Al reproducir esta carrera con y sin retraso en el dibujo, el margen de 48 ms dio 9 de 18 bajadas de más de 40 px. Con 60 ms fueron 18 de 18. El margen solo se aplica al volver a tocar en marcha después de una suelta breve sin impulso. Si se apoya el dedo para detener la página, en diez pruebas con carga el último movimiento pasó de 64,34 a 66,61 ms de mediana.

   **Contar desde el toque.** En tres de 16 apoyos medidos, tras el segundo dibujo la página avanzó otros 17–18 px. En otra tanda dos avisos a los 48,7 y 48,8 ms se tomaron por dos turnos rápidos y la página avanzó otros 19 px. Limitar la protección según el tiempo desde la suelta anterior costó tres de 40 bajadas. En la siguiente prueba se conservó solo si el primer turno empezó en los primeros 24 ms del toque nuevo. En el ensayo de parada pasaron 42 de 42. Al retrasar el hilo principal hubo una bajada perdida de 40. Se estaba renovando el contenedor a solo 5 px de llegar. En los últimos 8 px, el mismo margen en que ya no se sujeta al tocar, se pide la parada sin reconstruir el contenedor. Al insistir en esa ventana pasaron 20 de 20 bajadas frente a 17 de 20. Una de las tres pérdidas del control ocurrió a 20 px del centro. Esa puede seguir ocurriendo. La prueba de tiempos se conserva en `tests/carrusel-android-apoyo.test.mjs`.

   **La pausa anterior también caduca.** En la recompilación, una de 40 paradas falló. Al repetir solo esa prueba con registro, en una de 21 se volvió a ver el mismo avance de 18 px. Se había soltado el dedo anterior 207 ms antes y el primer dibujo llegó a los 23,4 ms. Conservar la lista hasta los 60 ms todavía era necesario en las vueltas rápidas. Se combinó el control del primer aviso con un límite de dos pausas (144 ms) desde la suelta anterior. Pasaron 21 de 21 en la nueva serie y 50 de 50 en el reloj controlado.

   **Al cancelar, comprobar también después de llegar.** En Chromium 149 de Windows, con el hilo ocupado 50 ms de cada 100, un intento de 24 px volvió al origen y pareció terminado. Al abrir la X seguía el lanzamiento anterior. Durante medio segundo el compositor y el hilo principal alternaron posiciones separadas hasta 325 px. Para los intentos de 24 y 31 px se compararon seis formas de pararlo. Al volver al origen por una orden de corrección, renovar una vez la caja antes de abrir la X eliminó en esa muestra los cuatro saltos de más de 130 px en ocho intentos. Sigue siendo posible ver avance de la inercia antes de que llegue la corrección. La altura de la lista se conserva. Si el dedo volvió al origen antes de recibir el primer scroll, recordar que ya había salido en X permite frenar también el impulso de vuelta.

   **Al avanzar, dar tiempo al compositor.** En otro recorrido corto se llegó hasta 72 px, se volvió a cero y se pasó a 360 en un solo cambio de imagen. El aviso `scrollsnapchanging` indicaba ya la parada de destino. El compositor seguía frenando hacia la anterior. Al anticipar la dirección por velocidad en cuanto se supera el eje de 9 px, de siete saltos de una pantalla en doce intentos se pasó a cero. La página tiene que haberse movido para retirar la parada del origen. Para confirmar un cambio por velocidad al soltar aún hay que superar 32 px. Si ya avanza hacia el destino confirmado y, sin otro dedo, empieza a volver hacia el origen, se pide al navegador completar el desplazamiento. Se excluyen tanto el último avance del gesto anterior como la vuelta desde más allá del centro.

   **Dos avisos pueden abarcar poco más de un periodo.** Tras una suelta agrupada, al volver a tocar unos 304 ms después se cerró el eje horizontal a los 21 ms. El navegador reconoció el nuevo arrastre a los 46 ms y la primera imagen en la dirección nueva se hizo esperar otros 77. En otra repetición, la fecha del primer aviso era 7,3 ms anterior al contacto. Si desde el toque hasta el primer aviso ha pasado menos tiempo que entre los dos avisos y el primero llegó pronto, se conserva el margen para el movimiento en cola, incluso pasados esos 144 ms. Si había impulso, se puede detener la inercia sin cerrar aún el eje. En el ensayo por color sin marcas dentro del carrusel, con tarea de 50 ms cada 100 y dos duraciones de contacto, se pasó de 7/40 vueltas en dos periodos a 40/40. La mediana desde el umbral bajó de 59,45 a 21,83 ms. Las dos opciones dieron 40/40 destinos. En la prueba de sujeción, 40/40 paradas sin avance tras el segundo aviso. En esas 40 el primer intervalo era completo.

   **El plazo de velocidad incluye el tiempo en cola.** En una pasada de 42 px seguida de una pausa de 90 ms, el movimiento de los 48 ms llegó a los 83,3 ms. El temporizador volvía a conceder los 35 ms perdidos. Al levantar, el compositor pudo mantener a la vez el anclaje que iba hacia Plan y el que volvía a Gastos. En una pasada se vio Gastos ya centrada y una captura después se vio Plan a 360 px. El tiempo que falta para retirar el anclaje se calcula desde la hora actual, conservando el margen de 16 ms. Para confirmar la pasada al levantar manda la hora del evento. En 24 comparaciones bajo carga, los saltos de más de 130 px pasaron de cuatro a cero y el mayor paso de 360 a 21 px. Las dos versiones acabaron donde correspondía en esas 24 y en otras 28 de distinto recorrido.

   **Volver a tocar mientras la pantalla lleva ventaja.** En una parada, el avance de 562 a 578 px llegó tras unos 51 ms. La imagen ya estaba cerca de 700. Al interrumpir una orden de ajuste se evita imponer al tocar una lectura de hace más de 24 ms. Si tras la parada llega tarde otro aviso de desplazamiento, se espera una posición distinta antes de renovar la caja, solo una vez. Con una tarea de 50 ms de cada 100 y el dedo quieto tras volver a tocar, en 32 pruebas a 60 Hz el peor retroceso pasó de 119 a 5 px. En otras 32 con el reloj rápido bajó de 139 a 10 px. Las 64 acabaron centradas y sin clic accidental. A 60 Hz aún hubo seis paradas con movimiento después de 67 ms, de hasta 25 px.

   **Interrumpir el ajuste al invertir.** Tras una pausa de 112 ms antes de levantar, se volvió a tocar entre 36 y 92 ms más tarde y se arrastró en sentido contrario. El primer movimiento y el toque podían llegar juntos tras una tarea larga. La comprobación de la posición pendiente se cancelaba y el ajuste anterior seguía su viaje durante el nuevo arrastre. Al cortarlo en el primer movimiento se vio un paso de 163 px al imponer una X de 484 cuando la página ya se veía en 654. Se aprovecha el segundo aviso de dibujo para cancelar la orden con una X más reciente si aún se mantiene el contacto horizontal. Si ya cambió el dedo, la lista baja o se desmontó el carrusel, se descarta la parada pendiente. Al levantar después de invertir, mientras llega la X final se cierra el eje a la inercia antes de pedir la llegada.

   Se comparó con mantener el anclaje nativo al frenar cuando el navegador ya había confirmado el cambio por distancia. En 18 inversiones con tarea a 60 Hz arrancó en dos periodos las 18 veces, frente a 15 sin ese cambio. Pero al volver a tocar para parar, en 24 apoyos la mediana del avance bajo el dedo subió de 71,5 a 98,5 px y la del último cambio de 50,33 a 65,38 ms. Pararlo en el primer aviso si la lectura era reciente dio 99 px y 64,93 ms. Se descartaron las dos alternativas. La opción elegida llegó a Gastos en las 36 inversiones de los dos relojes sin abrir Ajustes y a Plan en 48 paradas sin clics. La inversión tras una pausa larga aún puede empezar tarde. En el reloj rápido se vio una primera imagen de vuelta después de levantar y se observó un retroceso de 8 px en una de las 18 pruebas.

   **El giro que se notaba en la pasada siguiente.** Al volver durante la inercia se podía recibir un último avance de 5 px a los 43 ms. Renovar la caja en ese instante anulaba el movimiento que se tomó a los 46 ms y se entregó a los 52. La vuelta terminaba después, mediante una orden que aún se estaba ejecutando al empezar el tercer gesto. La franja del navegador mostró un paso de 174 px aunque la barra acertaba las tres selecciones. Si la X sigue abierta se confirma el avance una vez antes de cambiar la caja. En el ensayo con 12 secuencias por variante los saltos de más de 130 px en la tercera pasada bajaron de seis a cero. La confirmación tiene coste si el dedo se queda quieto. En 12 apoyos sin carga la última variación superior a 1 px pasó de una mediana de 43 a 65 ms.

   **El temporizador y la posición se pueden adelantar al hilo principal.** En otra pasada se leyó un primer movimiento de 11 px y venció el tiempo para pasar por velocidad a los 40 ms. La muestra de los 50 ms y la suelta se entregaron juntas al salir de una tarea de 50 ms. Rectificar al instante desde la lectura anterior causó un retroceso de 94 px. Si el dedo volvió a moverse después de pausar el anclaje, se espera la última posición del navegador. Si se había levantado antes de esa pausa, la orden puede salir ya.

   **El primer movimiento de la lista también actualiza la X.** En una vuelta a Gastos seguida de una bajada, centrar antes de recibir esa posición llevaba la página hasta 42 px más allá de la parada. En la franja se veía cómo volvía al centro y la altura no avanzaba. La lista solo se desplazó 29 px en lugar de unos 200. Al pasar directamente de la inercia a la vertical se entrega la lista en ese momento y se espera a la primera altura distinta para centrarla. Si la altura no cambia, por ejemplo en el borde, se comprueba después de un dibujo completo. La suelta, la barra y el cambio de dedo invalidan esa espera. El centrado puede seguir siendo de un solo paso largo en X.

   **Retomar una orden en sus últimos 8 px.** El margen que permite tocar el contenido sin sujetar el carrusel dejaba correr el ajuste hasta el final. En siete pasadas empezadas entre 1 y 8 px del centro, la mediana de la espera subió a 49 ms. Si solo se corta el viaje y se reactiva el anclaje, al anticipar la dirección el navegador puede saltar una página entera, hasta 381 px en la prueba. Se distingue interrumpir una orden de sujetar el contenido. Se conserva la pausa del anclaje para la orden que aún no ha llegado, sin exigir otro toque para activar el contenido.

   Al repetir dos veces las 17 fases del triple gesto sin carga, los segundos y terceros movimientos empezaron en dos periodos a 60 Hz en 16/34 y 16/34 sobre `4f9deb543` y en 34/34 y 34/34 con el cambio. Los terceros con pasos de más de 130 px en 25 ms o menos bajaron de 14 a cero. En otros 20 triples con carga hubo una entrega incompleta de los tres contactos y dos esperas de más de dos periodos entre los 57 desplazamientos reconocidos. Se conservó la visita incompleta y se repitió su fase tres veces. Se reconocieron las nueve entradas y las nueve iniciaron en el plazo. En 40 bajadas rápidas de Gastos se superaron los 120 px en 34 antes y en las 40 después. Las medidas se hicieron en el navegador de escritorio antes de compilar, aplicando los cambios en memoria. No establecen el comportamiento en un móvil.

   **El tiempo que se tarda en recibir el contacto no es una pausa del dedo.** Al volver de Gastos a Inicio con el hilo de la página ocupado, una pasada tardó 144,782 ms en mostrar el primer avance. La aplicación recibió el contacto 37,3 ms tarde. El segundo aviso de dibujo cerró el eje horizontal antes del primer movimiento. Se vio todavía un avance de 334 a 360 px en dirección a Gastos. Solo tras levantar empezó la vuelta a Inicio.

   En otras 32 repeticiones ocurrió cinco veces, una de ellas sin añadir marcas al código. En una pasada, al segundo aviso habían transcurrido 50,8 ms desde el contacto y apenas 14,7 ms desde su recepción. Para la inercia avanzada se mantiene la posibilidad de mover la página durante los primeros 48 ms de atención al dedo. La parada se sigue solicitando en la misma posición. Si el dedo sigue quieto y la página avanza, se conserva la comprobación de la parada. Para calcular la velocidad y medir la separación entre dos gestos se usa siempre el reloj del dedo.

   **Al encadenar desde lejos, la parada intermedia podía frenar el tercer gesto.** En cinco rachas de 40 gestos sobre una banda de color en Chromium de Windows, la barra acertó las 200 veces. En 20 de esos gestos, todos al volver desde Cartera, la banda volvió entre 24 y 101 px después de empezar a moverse con el dedo. En una ida desde Inicio hasta Cartera se tocó por tercera vez a 542 px. El carrusel siguió tratando las posiciones de 555, 589 y 625 px como parte de la llegada a Plan. Mantuvo la parada de 720 px en lugar de preparar la de 1080. El cuarto contacto empezó en 707 px y al volver hacia Plan la posición pasó por 617 px antes de recuperar 52 en sentido contrario.

   Solo se protege la llegada al centro anterior dentro del umbral de una pasada, 72 px en una pantalla de 360 px CSS. Desde más lejos se puede preparar la página siguiente en cuanto la primera posición confirme el avance. Se conserva la protección al volver a tocar cerca del centro. En una racha con tarea de 50 ms de cada 100 y otra sin esa tarea se probaron tres condiciones para reconocer el último tramo. Con media página de margen quedaron nueve retrocesos. Al mirar solo la distancia en el momento de tocar quedó uno. Con la posición actual y el umbral de la pasada no se observó ninguno en esos 80 gestos.

   En la primera comprobación tras compilar se repitieron las cinco rachas de 40. Se marcaron los 200 destinos, no hubo retrocesos tras el primer avance y las cinco series terminaron centradas. En 26 gestos se volvió a tocar antes de que la nueva página fuera la más cercana. La franja empezó a moverse en dos periodos de 60 Hz en los 200 y entre posiciones distintas se estimó una repetición en total. Son datos de Chromium de Windows con gastos inventados. Falta comprobar este cambio en el móvil.

   **El último avance de la ida podía quitar la parada justo al volver.** En un ensayo con una tarea de 50 ms cada 100 ms, el nuevo dedo llegó cuando la página llevaba 690 px. Al decidir si se podía retirar el anclaje de Plan, el hilo principal ya leía 713. Esos 23 px eran de la ida. El compositor ya había llegado a 720 y volvía a Gastos. Al dejar solo el anclaje de Gastos, el navegador recibió la última posición de la ida y desplazó también una pestaña entera. La franja de prueba pasó de 691 a 306 px en 16,77 ms. El destino y la barra coincidían. Con la versión anterior se vieron cinco saltos de 385 px en 24 inversiones y dos de 330 y 332 px en 16 continuaciones hacia Cartera.

   Se actualiza la última posición de la ida mientras se acerca al centro, también al encadenar dos gestos hacia el mismo lado. Si el desplazamiento se invierte antes de llegar, basta que se aleje más de un píxel de esa última posición para confirmar la salida. Se conserva el anclaje de origen hasta entonces. Con el dedo quieto se mantiene la referencia del apoyo. Moverla durante la sujeción rompía la parada y el paso al eje vertical.

   **Al final de la inercia dos avisos pequeños podían anular la vuelta.** El nuevo desplazamiento se reconoció a los 58,5 ms del apoyo. Antes, a los 55 ms, rehacer la caja para detener un avance residual de ocho píxeles había cancelado el gesto del navegador. En 24 recorridos de control, ocho tardaron más de dos periodos en arrancar y el peor tardó 152,56 ms desde el umbral. Si el eje horizontal sigue abierto, la inercia es nativa y el desplazamiento neto desde la parada es menor que el umbral de nueve píxeles, se amplía de 48 a 72 ms el margen del segundo aviso. Si el dedo sigue quieto, todavía se frena la inercia. A partir de nueve píxeles se conserva la respuesta anterior.

   Para no duplicar la cancelación del reloj al soltar, se usa la misma función que al empezar. El viaje previo ya se interrumpió al apoyar el dedo. Una orden de la barra cancela el toque antes de iniciar su propio viaje. Al montar y desmontar el carril se recorren los mismos nombres de evento, solo los del objeto de escuchas.

   **El primer aviso de la vuelta puede llegar después de la suelta.** En una inversión con una tarea de 50 ms cada 100 ms, el navegador ya dibujaba la vuelta pero el programa aún leía la posición de la ida. Una orden enviada entonces deshizo hasta 53 px que ya se veían. Al interrumpir una orden hay que esperar también si falta la primera lectura. Mientras el dedo está apoyado se corta la orden anterior sin cerrar el eje. Si se agruparon los dos últimos movimientos de la ida y la suelta, puede haber inercia aunque la última pareja de movimientos se haya tomado con más de 24 ms de diferencia. Se conserva esa posibilidad solo si la última muestra es reciente y la primera X sigue pendiente. En 16 inversiones por alternativa, sin marcas internas, se pasó de 10 a 16 arranques en dos periodos y de tres a cero con retroceso superior a 1,5 px. El ensayo compara las decisiones por separado en Chromium a 60 Hz.

   **La lista de Cartera también intervenía al pasar de página.** Su escucha de movimiento permitía cancelar el desplazamiento aunque todavía no se había levantado una fila. Con la misma carga y el dedo sobre la lista, solo tres de 20 pasadas arrancaron en dos periodos. Cambiando únicamente la escucha a pasiva, las 20. Fuera de la lista, ocho de ocho en ambos casos. En el carril nativo se bloquea el desplazamiento al cumplirse la pulsación larga. Cuando la fila consume los movimientos intermedios, el carrusel recuerda que los dos extremos del gesto le pertenecen a la fila. Así se puede arrastrar de lado sin que aparezca otra pestaña al soltar. El arrastre fuera del carril conserva la posibilidad de cancelar el movimiento.

   **Regreso al origen de una pasada corta.** Si la suelta se recibe con más de dos turnos de retraso y no se supera el umbral, se espera la última posición incluso si ya llegó una lectura intermedia. Solo se aplica si el centro más cercano sigue siendo el de origen y el movimiento pertenece al carril. En 24 intentos de 31 o 45 px por variante, con las marcas de ejecución activas, la mayor vuelta en un solo fotograma pasó de 105 a 36 px. Los 48 acabaron en la pestaña de origen. La espera limita el salto de vuelta, pero el desplazamiento antes de volver aún llegó a 99 px.

   **El eje que se elegía al soltar una lista, comprobado en Android.** El anclaje horizontal de Chromium puede convertir una bajada en un cambio de pestaña después de levantar el dedo. Al descartar únicamente las diagonales nos quedaba sin proteger el caso más corriente, una bajada casi recta. El primer movimiento vertical suspende también el anclaje de la X y se conserva la pausa durante la inercia. En una bajada recta con la lista ya activa no se cierra ni se renueva la caja que recibe el gesto. Solo se vuelve a ofrecer el anclaje cuando se inicia otro arrastre horizontal.

   En una WebView Android con una lista ficticia, un desplazamiento de 124 px hacia arriba y 5 px de lado no movió la X hasta después de soltar. Catorce milisegundos después, la X avanzó 39 px de una vez hacia otra pestaña. En siete de diez intentos verticales la página se movió entre 368 y 388 px. Se reprodujo el cambio de pestaña desde la lista centrada con cuatro recorridos simulados de ambos signos. Con el anclaje en pausa, cero en ocho pruebas. Al repetir a mano, en 22 movimientos verticales se mantuvo exactamente la misma X. Los contadores de ventana rondaban 120 incluso con el fallo. Se necesita comprobar el eje además de la cadencia.

4. **Ajuste del motor y frenada a alta frecuencia.** La [implementación de Chromium](https://chromium.googlesource.com/chromium/src/+/HEAD/cc/input/snap_fling_curve.cc) utiliza la distancia que falta y tiene parámetros distintos en Android. En el gesto de referencia las medianas de los tres intervalos antes y después del contacto final fueron 0,75 y 0,74 px CSS/ms. El paso que cruza el instante de levantar oscila entre 0,50 y 1,16. Al recorrer solo 65 px de los 360 con un gesto rápido, el navegador puede acelerar para completar los 295 restantes. La llegada exacta y la ausencia de huecos no equivalen a velocidad continua. En otro ensayo se amplió la zona de anclaje para dejar pasar la [inercia sin corregir de Chromium](https://raw.githubusercontent.com/chromium/chromium/149.0.7827.55/cc/input/input_handler.cc) y se restauró tres turnos después de soltar. En la pasada lenta se evitó el salto de 4 a 42 px justo al soltar, pero la página frenó hasta 0,5 px para volver a acelerar hasta 42. Al encadenar 40 gestos hubo vueltas de hasta 83 px bajo carga. Se descartó. En web, iOS y WebViews sin soporte se conserva el motor por rAF, con sus guardianes.

   **La excepción que se vio en el teléfono a 120 Hz.** Una vez resuelto el eje vertical, el ajuste nativo tardó entre 575 y 738 ms en las tres pasadas de referencia. Se hicieron ensayos temporales con una lista ficticia en la WebView. En los 132 ms posteriores a soltar había separaciones de más de 25 ms entre dos avisos de avance horizontal en 13 de 18 gestos. Una primera alternativa más corta, pero que actualizaba toda la pantalla y partía de una posición antigua, empeoró el resultado a 47 de 48. Al diferir esa actualización y tomar como origen la X del siguiente dibujo quedó 1 de 25. El reloj que no duplica el avance por un dibujo tardío dio 0 de 23. Al medir la velocidad sin contar dos veces la misma posición del dedo, 0 de 15. Se cuentan pasadas con al menos 32 px de recorrido, vecino en la dirección del gesto y dos avisos de posición suficientes para medir el intervalo. Son avisos en la página, no imágenes del panel. Los gestos y la rapidez de la mano variaron. En el último ensayo se percibieron mejor el ritmo y la estabilidad del texto, pero dos vueltas a Inicio reanudaron el movimiento 30 y 43 px después de alcanzar el centro.

   Con el dedo apoyado sigue moviendo Chromium. Si el reloj entrega intervalos inferiores a 12 ms, al soltar se puede resolver solo la llegada con la posición que tiene el navegador, la velocidad de las últimas muestras y la separación entre gestos. El siguiente toque corta el recorrido. Con el hilo ocupado, una pausa del dedo o una pantalla lenta queda el ajuste nativo. Una orden de llegada impide que una posición antigua del navegador vuelva a sacar la página del centro. La barra puede marcar el destino sin lanzar el render de toda la app justo al soltar. Se confirma al llegar y se cancela al interrumpir. Evitar el temporizador fijo de 345 ms del ensayo, que dejaba otra pestaña marcada al tocar otra vez.

   **Ajustes solo desde Inicio.** El origen se fija al tocar con la pestaña de destino y la columna que está a la vista. Se necesita un nuevo gesto para abrir el cajón. Antes podía abrirse desde Gastos con Inicio aún marcado o perderse la entrada desde Inicio si React todavía indicaba otra pestaña. En móvil Android la frenada del cajón se entrega al compositor en su propia capa, con la posición en porcentaje y hasta 295 ms de duración. En tableta se conserva el recorte, en iOS su transición y con movimiento reducido se omite la animación adicional.

   **Diferencia entre la prueba en memoria y la APK.** Con la frenada integrada se midieron cuatro separaciones de 31 a 40 ms en 28 movimientos con vecino. En todas se volvía desde Gastos y el reloj de la ventana registraba 117–121 fotogramas por segundo durante la actividad. El navegador podía enviar juntos el último movimiento y la suelta. En un caso pasaron 73 ms entre las marcas de dos movimientos. El temporizador de velocidad había vencido y el código renunciaba a la frenada corta. Con los mismos tiempos y un reloj de prueba la ruta corta pasaba de 21 a 27 de los 28 gestos. El restante era de 42 px en 105 ms. Se comprueban los dos intervalos del dedo y el ritmo de la pantalla antes de recuperar el impulso. Con una parada real o poca frecuencia sigue decidiendo el navegador.

   Al volver a tocar cuando todavía se veía casi media página de Gastos, el panel llegó a abrirse sobre la lista. La segunda pasada completa primero la vuelta. Solo puede abrir el panel si empezó con Inicio ya como destino y como página predominante. El arrastre del cajón se habilita en los últimos 8 px, sin retraso fijo. La prueba con reloj comprueba que si el dedo no alcanza el centro la segunda pasada solo completa la vuelta. La prueba con entradas de Chromium cubre un recorrido mayor que alcanza Inicio y sigue tirando para abrir.

   Las pruebas de navegador con reloj de 120 Hz hacen la ida y vuelta sin dejar terminar el primer viaje, comprueban apertura y cierre de Ajustes en menos de 325 ms con dos tamaños de letra y pulsan Atrás durante la entrada. Al cancelar directamente la animación del compositor el cajón saltó 190 px. Se conserva la posición visible al soltar su capa para que la transición de salida arranque en ella. Pasaron los cuatro casos en tres repeticiones. La duración en el teléfono se mide por separado.
5. **Menos trabajo al cambiar.** La lista de pendientes de Bizum construía el índice completo de identidades para pasarlo a una función que ya no lo consultaba. Se conserva la validación al escribir. Alternando solo el recurso diferido con la misma portada, V8 muestreó entre los gestos 3 y 30 una mediana de 8805 KiB asignados con el código anterior y 3647 KiB con el nuevo, en tres parejas. Los 5177 KiB de mediana del índice y sus llamadas pasan a cero. La llamada de React para volver a montar una pestaña ya montada también se evita en Android. En series de 30 pasadas se midieron 61–62 ejecuciones de App y luego 32–33. Se sueltan las capas de entradas terminadas y de dígitos en reposo.

En seis pares de series de 30 pasadas se midieron 19–20 capas en movimiento frente a 36–38. La diferencia de tiempo medio por imagen del gesto 30 respecto al tercero quedó por debajo del 1 % en la ruta nativa. En otras seis parejas, con recogida antes de empezar, el crecimiento de memoria privada de Chromium fue de +6,82 a +9,39 % frente a +10,50 a +12,66 %. JS y Blink vivos después de recoger objetos cambiaron entre +5,31 y +5,75 % con el carril nuevo. La suma instantánea de ambos alcanzó +13,38 %. Estos contadores cubren magnitudes distintas y dependen de la recolección de memoria.

### Primer desplazamiento y lecturas tardías al soltar

En Chromium de escritorio se reprodujeron dos retrocesos aunque la barra y el destino final fueran correctos. Si el primer avance del dedo solo cumplía por velocidad, el plazo podía vencer y dejar los anclajes en pausa. Cuando la suelta se recibía antes de la primera X, el controlador aplazaba la decisión. En dos de 16 pasadas de Plan a Gastos, la inercia llegó a Inicio y luego se corrigió una página entera. Ahora se confirma el viaje al levantar si ya había caducado el plazo y se tramita como un final en cola.

Cuando la decisión estaba tomada, una tarea de 50 ms podía retrasar el segundo aviso de dibujo. Al pedir desde JavaScript el ajuste desde 611 px, el compositor ya iba por 491. Se compara la hora del aviso con la de su entrega. Si difieren más de 16 ms se espera una posición más y se vuelve a comprobar que el contacto y el destino sean los mismos. Con la tarea colocada en ese turno se pasó de 16 retrocesos de más de 1 px en 24 pasadas a ninguno de 24 al ensayar el cambio en memoria. Tres de las últimas repitieron dos imágenes. La prueba fuerza una separación de unos 35 ms en el envío del movimiento.

En la parada del segundo contacto también se puede leer una X vieja. La primera llamada de dibujo puede llevar la hora de antes de tocar. Se usa el tiempo transcurrido desde el toque hasta el segundo aviso para decidir si basta la parada directa. Si la primera posición llega tarde, se conserva su hora para detectar una segunda demora sin esperar indefinidamente. Al dejar margen para bajar la lista se distingue si la página siguió avanzando. Si avanzó y el aviso final se retrasó, se confirma la posición antes de rehacer la caja. Un movimiento vertical durante esa espera cancela la parada.

Las medidas anteriores son del PC. Una banda de color en cada página de prueba permitió ver que al cambiar de caja la imagen volvió de 705 a 597 px mientras la traza del compositor seguía marcando 705. El reloj de Node reproduce el orden de los avisos y el cambio de posición con datos inventados. La imagen dibujada requiere una prueba con navegador.

### Dos límites que solo aparecieron al ampliar las pruebas

En el borde inferior, un arco de 55 px en horizontal y 10 en vertical que acaba empujando la lista mostraba la barra. La primera deriva horizontal podía activar la navegación durante el rebote. Se conserva la barra oculta hasta confirmar el cambio y se comprueba la dirección también al soltar. Una pasada recta de 38 px por 1 sigue moviendo la página enseguida. En Android se comprueba esa posición, porque la misma caja conserva la ola aunque ya esté desplazándose en horizontal.

En tableta se mantiene el umbral de distancia de la columna, 104 px con el tamaño normal. Calcularlo con el ancho total hizo fallar el control de 130 px en vertical y horizontal. En un salto de la barra de Inicio a Cartera, con 1366 px de pantalla y tras cambiar el tamaño de letra, el desplazamiento automático tardaba 1051–1065 ms. Para esos saltos programados entre pestañas separadas en tableta se reutiliza la entrada de 420 ms que ya tenía el botón, aplicada a `scrollLeft` durante 426–431 ms en el control. Se interrumpe al tocar, girar o pulsar otra pestaña. El movimiento con el dedo se mantiene en el navegador. El control de 900 ms tras cambiar de letra mide posiciones distintas del carril y conserva el límite de llegada.

### Diagnóstico de los 30

No se ha encontrado un arreglo publicado que identifique este patrón concreto. Hay [informes de lentitud tras hacer scroll en Capacitor](https://github.com/ionic-team/capacitor/issues/4187) y [diferencias por aplicación en OnePlus](https://community.oneplus.com/thread/1276170509935443976). El [manual de OxygenOS 14](https://service.oneplus.com/content/dam/support/user-manuals/common/OxygenOS_14.0_User_Manual.pdf#page=162) documenta la frecuencia por app. El fabricante puede haber cambiado la ruta en otras versiones. La [frecuencia adaptativa de Android](https://developer.android.com/develop/ui/views/animations/adaptive-refresh-rate) admite preferencias de la ventana y de la vista. Se prueban con y sin ellas en la misma APK, respetando ahorro y temperatura. No se atribuye a OxygenOS un resultado sin medirlo.

También se ha registrado [una congelación de WebView con animaciones vinculadas al scroll](https://issuetracker.google.com/issues/572898003) en una app con Capacitor. El caso publicado afecta al soltar, con una animación que sigue al propio desplazamiento. Aquí cae también durante el contacto y en el fondo en reposo. El carril no usa animaciones gobernadas por una línea de tiempo de scroll. La versión de la WebView del móvil se consulta por USB antes de hacer la comparación.

La orden `-Accion cruce` del lector repite las dos direcciones y la lista vertical con las cuatro combinaciones de petición de frecuencia y pulsos de diagnóstico. Las pasadas que apagan los bucles conservan la observación de la ventana y de los cambios en X e Y. Permiten comprobar si pedir fotogramas para medir oculta el síntoma.

Repetición local en [TESTING](TESTING.md#carrusel-en-android). Para el teléfono, [guía de medición por USB](../tools/movil/README.md) y [cambios nativos](SETUP-ANDROID.md#frecuencia-durante-el-gesto-y-diagnóstico-usb). La ola real, la frecuencia finalmente concedida y la sensación en el panel de 120 Hz requieren probar la APK.

---

## Registro anterior

> **Léete esto entero antes de tocar una línea.** Es el registro de una cacería de un día completo
> (2026-07-26 y 27) con **todo lo que se probó y NO funcionó, con su número**. La mitad del valor de
> este documento es evitarte repetir ocho experimentos que ya están hechos.
>
> Al abrir este expediente estaban la beta **4.12.0** en el canal de pruebas y la 4.11.0 en producción.

## ⚠ CAUSA BUENA (7ª vuelta, 2026-07-27 noche): el ASENTAMIENTO CSS a 120 Hz

**Medido en SU móvil** (huecos entre frames *presentados* por el compositor, beta .43):

```
arrastre con el dedo:   8 8 8 8 8 …          ← 120 Hz, impecable
al soltar (0,42 s):     25 8 25 8 25 8 …×13  ← judder 60/120
al acabar:              8 8 8 8 …            ← 120 Hz otra vez
```

Eso es **exactamente** su frase («se pierde la fluidez de golpe»). La `transition: transform .42s`
del `.track` pelea con la pantalla de 120 Hz. A/B en el mismo banco:

| asentamiento | saltos >12,5 ms |
|---|---|
| CSS transition (como estaba) | **14, 14, 13, 14** |
| WAAPI (`element.animate`) | 13, 13, 13, 13 |
| CSS acortada a 0,18 s | 7, 6, 6, 5 |
| **`requestAnimationFrame` escribiendo transform** | **0, 0, 0, 0** |

Arreglo: `asentarTrack` en `11-app-main.js` + `.track{transition:none}`. Misma curva, misma
duración (al soltar el dedo, desde el 26/12, un muelle: ver la 8ª vuelta). Guardián:
`tests/track-asentar-raf.test.mjs`. Herramientas: `tools/movil/huecos.mjs`,
`ab-waapi.mjs`, `banco.mjs`.

### Las varas que mentían (no las uses)

| vara | por qué engaña |
|---|---|
| Tareas largas | el judder no es JS bloqueando |
| Deltas de `rAF` > 32 ms | umbral de 60 Hz en una pantalla de 120 Hz |
| Deltas de `rAF` > 12,5 ms | rAF es hilo principal; el desliz va en el compositor |
| `%` de frames `DROPPED` | 33 % hasta en reposo (el compositor pide 183/s, la pantalla presenta 122) |
| Re-renders de Expenses | real (+1 vs 0 hacia Cartera) y parcheado con bus, **pero él dijo «sigue» tras la .43** |

**Cómo verificar:** Mis bancos / Ajustes → versión beta nueva; repro de siempre. Al **soltar** el
dedo tiene que seguir fluido, no «perderse».

---

## 8ª vuelta (26/12/2026): la página va PEGADA AL DEDO (Android y web; iOS no cambia)

Con un gesto rápido (60 ms, 250 px) la página empezaba a moverse **después** de levantar el dedo, y
al soltar salía siempre la misma curva de 420 ms, fuera cual fuera su velocidad. Tres cambios en
`11-app-main.js`:

1. **Umbral de 36 a 12 px** si va claramente de lado (más de 3 veces lo que sube o baja) y la última
   muestra lo sigue yendo. En diagonal, en el fondo de la lista y hacia Ajustes sigue el de antes.
2. **Muelle en `rAF` al soltar**, que sale a la velocidad a la que iba la página y la frena (cómo, abajo).
   No rebota. La curva de 420 ms queda para los toques en la barra; iOS usa su propio muelle.
3. **Tocar el carrusel en marcha lo para** y lo engancha. Si el dedo acaba sin ir de lado, se asienta
   en la pestaña a la que iba; si sube o baja, lo suelta a los 5 px. Eso se mira en **captura**: Plan
   corta el `touchmove` de su scroll y en `onMove` no se enteraba.

Medido con el mismo guion y la CPU a ×4, 10 pasadas, en px de su pantalla (antes → después):

| gesto | empieza respecto a soltar | antes de soltar | máx. px/ms | mayor paso | repetidos |
|---|---|---|---|---|---|
| rápido | −1 → −25 ms | 6 → 10 de 10 | 9,4 → 6,6 | 157 → 110 | 1/213 → 0/228 |
| lento | −614 → −716 ms | 10 → 10 | 6,4 → 4,1 | 106 → 69 | 8/564 → 19/639 |
| tres seguidos | +6 → −26 ms | 3 → 10 | 10,8 → 7,8 | 181 → 133 | 32/484 → 34/514 |
| dedo que lo para | seguía de 73 a 627 px solo → 0 | | | | |

**Lo que se miró y NO era:** `goTab` pinta en 5-8 ms; el fotograma caro (~30 ms) es el de reclamar el
gesto, que antes caía justo al soltar. Al reclamar antes se va de ahí solo. Y **adelantar el dedo**
2-3 fotogramas no se ha puesto: no hizo falta y puede temblar. Guardián: `e2e/carrusel-al-dedo.spec.mjs`.

**El mismo día, dos tirones que se veían en un vídeo a 120 Hz.** Cifras en puntos reales de pantalla por fotograma:

- **Salto al llegar** (último paso de 2 a 4,6 puntos). Eran dos cosas: el muelle se cortaba a medio px, y
  `offsetWidth` redondea, así que en una pantalla de ancho con decimales el carrusel paraba corrido y la página
  fija lo corregía de golpe. Ahora el ancho lleva decimales y la cola va de punto en punto.
- **Frenazo y acelerón al soltar** (28 → 12 → 35). El muelle salía del dedo: el primer paso era solo lo que
  faltaba hasta él. Ahora sale de lo último **pintado** y de su hora, y acelera ×1,3 por fotograma como mucho.

Guardián: `e2e/carrusel-sin-temblor.spec.mjs`, con reloj de mentira a 120 Hz (`VER_MEDIDAS=1` enseña cada paso).

**Y lo que quedaba, en Ajustes y con gestos seguidos** (segundo vídeo). En los mismos puntos; `|` es soltar:

- **Ajustes** entraba y salía con la curva fija del CSS: `32 32 28 | 0 40 42 46 … 71`. Un fotograma parado y un
  acelerón hasta el doble, fuera como fuera el dedo. Ahora, tras un gesto, lo lleva el mismo muelle que el carrusel
  (`muelleDesde`): `32 32 28 | 31 30 30 …`. Por botón, «‹» o Atrás sigue la curva, y en iOS también. El muelle va en px de
  pantalla y se convierte al pintar: con otra letra el body lleva `zoom` y los px del panel son otros.
- **Pestañas a toda prisa.** El dedo afloja al levantarse y el muelle volvía a subir: `71 37 | 49 52 57 60`, un bache en
  8,5 de cada 40 gestos seguidos. Se le puso de tope la velocidad del dedo, y eso trajo lo siguiente.

**«La cinta»** (tercer vídeo: «algo raro» al soltar). Con aquel tope la página iba unos 20 fotogramas a velocidad fija y
luego frenaba de golpe: `32 32 28 | 29 29 29 29 … 29 28 26 23`. Ahora `muelleDesde` es una **frenada**: sale a la velocidad
a la que iba lo pintado y afloja desde el primer fotograma, `32 32 28 | 28 28 28 27 27 26 26 25 …`; lo que falta baja como
`(1−t/T)^n`, con `n` de 2 a 3 y `T` hasta 540 ms. Solo sube si el dedo iba tan despacio que no llegaría. Con el dedo
simulado a 120 por segundo (40 gestos distintos con 5 semillas, y 40 seguidos con 8):

| | tope | frenada |
|---|---|---|
| fotogramas seguidos a la misma velocidad (±4 %), el peor | 21 | 6 |
| mayor cambio de un fotograma a otro, de la velocidad máxima | 36 % | 21 % |
| 99 % del camino, mediana y el peor | 408 y 425 ms | 483 y 500 ms |
| baches de 40 seguidos, media | 1,75 | 1,47 |

**Se probó y NO:** un muelle de amortiguación crítica sin tope, con la rigidez sacada del dedo (`3·v/distancia`). Quita la
cinta, pero para llegar a tiempo tiene que subir al soltar: 5,6 baches de 40. Y con `T` a 560 ms, el 99 % se va a 517.

Las hojas y el perfil (`mcCurvaDedo`) no lo tienen: de 1 a 3 fotogramas.

Guardián: `e2e/gestos-sin-temblor.spec.mjs`.

---

## ⚠ Lo que YA está arreglado y NO era su tirón (no deshacer)

- §0 / §0 bis: gestos cancelados / `preventDefault` — fallos reales, guardianes puestos.
- 6ª vuelta: bus `mcOnGastosActive` — quitaba un re-render medido; él lo rechazó como solución.
- `navSinBlur`, `goTab` en una sola `startTransition`, etc. — mejoras medidas; se quedan.

**Las herramientas están en [`tools/movil/`](../tools/movil/) con su README.** Su móvil tiene puesta
una APK compilada en casa con la inspección abierta (misma firma, mismos datos); la del CI no la
lleva.

---

## 0. CÓMO ACABÓ (parcial): no era rendimiento, era que UN TERCIO DE SUS DESLIZADAS NO CONTABA

**Su repro, el que hay que probar, con sus palabras:** «estar **arriba del todo en Gastos**,
moverte **rápido** por Deudas, y luego deslizarte a Gastos: **ahí se pierde la fluidez de golpe**».

Medido con su dedo en su móvil (CDP), apuntando **dónde está el carrusel en cada frame**:

| | antes | después |
|---|---|---|
| Arrastres que vuelven a la pestaña de la que salen | **6 de 18** | **0** |
| Gestos que el navegador cancela (`touchcancel`) | **174 de 185** | **0 de 99** |

**No era lentitud.** Los frames salían a 120/s y el movimiento del carrusel no tenía un solo salto
(64 frames en 530 ms, sin huecos). Lo que fallaba es que **el gesto no llegaba a contar**: deslizas,
el carrusel arranca y se vuelve. Eso es su «hay un stopper», su «se pierde la fluidez de golpe» y su
«a veces sí y a veces no».

**La causa:** React ata `onTouchMove` al contenedor raíz **en modo pasivo**, y ahí
`preventDefault()` no hace nada. Sin poder decir «este gesto es mío», el navegador se lo queda para
scrollear en cuanto huele movimiento vertical — y viniendo de mover **rápido** por Deudas, con la
inercia viva, lo huele casi siempre. Por eso justo ese repro y no otro. **El mismo agujero se había
arreglado en el perfil el 18/7 y a las pestañas no se les aplicó nunca** (el comentario que lo
explica lleva meses tres pantallas más arriba en el mismo fichero).

**El arreglo:** los toques de `.viewport` se registran a mano con `{passive:false}` y el arrastre
horizontal hace `preventDefault()`. Como un listener nativo se dispara ANTES que los de React, el
`stopPropagation` de `stopSwipe` ya no llegaba: esas zonas se marcan con `data-noswipe` y se miran
en `onStart`, junto con cualquier elemento con scroll horizontal propio (las filas de chips), que
antes se salvaban de rebote porque el navegador nos quitaba el gesto igualmente.

⚠ **CÓMO MEDIR ESTO, que es la lección:** los frames no valen. Cuatro instrumentos daban verde
(deltas de `rAF`, veredicto de frames de Chromium, perfil de movimiento con dedo sintético,
imágenes de lo pintado) mientras él veía el fallo. Lo que lo cazó fue **contar cuántos arrastres
acaban en la pestaña de la que salieron** y **cuántos gestos acaban en `touchcancel`**. Si el
síntoma es «no responde», mide **si el gesto cuenta**, no cuánto tarda.

## 0 bis. Y antes de eso: un candado que no se soltaba (misma noche)

**La app no iba lenta: se quedaba bloqueada.** Por eso un día entero de medir rendimiento no dio con
ello, y por eso ningún banco de pruebas lo reprodujo jamás.

Cuando el navegador decide que un arrastre es **suyo** (lo normal en cuanto el gesto acaba
scrolleando la lista), se lo lleva y avisa con **`touchcancel`** — y entonces **`touchend` ya no
llega nunca**. `.viewport` solo escuchaba `onTouchStart/onTouchMove/onTouchEnd`, así que por ese
camino no se ejecutaba nada de lo que suelta el gesto: ni `freezeShell(false)`, ni quitar
`.dragging`, ni devolver el carrusel a su sitio. La página se quedaba con **`touch-action:none`** (y
con `overflow:hidden` si venías de scrollear) y el carrusel **plantado a medio camino**.

Lo que se siente con eso puesto es exactamente lo que él lleva describiendo desde la .17: deslizas y
**no se mueve nada**; insistes; en cuanto un gesto termina bien se suelta todo de golpe y la pantalla
**pega el salto**. Y como el desbloqueo depende de que el siguiente gesto acabe limpio, sale «a
veces sí y a veces no».

**Medido en SU móvil, por CDP, la noche del 27** (no en un contenedor):

| | |
|---|---|
| Gestos suyos que acabaron en `touchcancel` | **174 de 185** |
| Tareas largas de JavaScript en 38 s de uso | **0** |
| Tras un gesto cancelado: dos deslizadas reales | scroll **473 → 473 → 473** (muerto) |
| Después de un gesto que acaba bien | **473 → 820** (revive) |
| Carrusel tras el gesto cancelado | `translate3d(-463px…)` — **entre dos pestañas**, ni una ni otra |

Esa última fila es, con toda probabilidad, el «**Gastos se queda a medio pintar / desvaído**» del §6:
no era el pintado, era el carrusel parado a mitad de camino enseñando dos pantallas a la vez.

**El arreglo** (`11-app-main.js`): `onTouchCancel` en `.viewport` (→ `onCancel`, que reutiliza
`cancelSwipe`) y en Ajustes (`drawerCancel`); `freezeShell(false)` suelta **las cuatro** páginas, no
solo la activa; red de seguridad en `onStart` por si un gesto muere sin avisar de ninguna manera (la
app se va a segundo plano con el dedo puesto); y **fuera `pageEl.style.touchAction="none"`**, que no
servía para nada —el navegador fija `touch-action` en el `touchstart`, cambiarlo con el dedo puesto
no afecta al gesto en curso— salvo para dejar la app muerta. Guardián:
`e2e/swipe-pestanas.spec.mjs` › «un gesto que el navegador cancela no deja la app bloqueada»
(comprobado que falla sin el arreglo).

**El método que lo encontró, que es lo que hay que heredar:** se compiló un APK igual al suyo (misma
firma, mismos datos) con `WebView.setWebContentsDebuggingEnabled(true)` en `MainActivity` **después
de `super.onCreate()`** —antes no vale: Capacitor lo apaga en release, `Bridge.java:599`— y se
inspeccionó su WebView por `adb` + CDP mientras él usaba la app. Dos avisos por el camino:

- **`dumpsys gfxinfo` MIENTE en una app WebView**: daba 112 fps y un solo frame malo en 33 s. Una
  WebView pinta siempre su último fotograma disponible, así que Android cuenta frames perfectos con
  contenido congelado. Para el ojo del usuario solo valen los deltas de `rAF` **dentro** de la página.
- **Grabar una traza de Chromium provoca el tirón que buscas**: con `Tracing` puesto salían frames de
  90 ms donde con un medidor ligero no salía ninguno. Medir primero con `rAF`; la traza, solo para
  mirar una ventana concreta y sabiendo que suma ruido.

## 1. Qué dice él, con sus palabras

Lo aprobado (**no lo vuelvas a tocar**):

- **La APK**: «lo de la APK ole, eso sí». La 35 se instala y el icono se ve.
- **Deudas → Cartera**: «se ha arreglado en dirección hacia Cartera, va fluidísimo».
- **El perfil**: «déjalo, ya está bien como está, no está en su punto prime a la velocidad que yo
  quería pero me conformo si no se puede más, **no quiero cambiar diseño ni nada**».

Lo que sigue abierto:

- **Deudas → Gastos.** Su repro literal, que es el dato más valioso del expediente:

  > «Cuando en Gastos está **arriba del todo** —esto es importante— y luego entras en Deudas, te
  > mueves en Deudas y luego vas hacia Gastos (recuerda, arriba del todo), hay lag y se ralentiza
  > todo. **En cambio** si estás en Gastos, **bajas** sin ver la parte de arriba, vuelves a Deudas,
  > te mueves por Deudas arriba y abajo, y luego deslizas otra vez a Gastos pero esta vez estás en
  > la zona de Gastos, no en la parte de arriba del todo: **no hay nada de lag, va ultra fluido**.»

- **«Gastos se queda a medio pintar / desvaído»** (vídeo del 26/7 a las 23:23). **Nunca se ha
  reproducido.** Ver §6.

## 2. La trampa que costó dos tandas enteras

**El banco de pruebas no reproducía su fallo, y yo no lo comprobé antes de optimizar.** Dos tandas
de arreglos «medidos» no le llegaron por esto. Dos causas:

1. **Se medían TAREAS LARGAS y su síntoma son TIRONES.** Un frame de 100 ms se nota muchísimo y
   puede no generar ninguna tarea larga. Hay que medir **deltas de `requestAnimationFrame`** y
   contar los frames > 32 ms.
2. **La app ignora los eventos de scroll mientras hay un dedo puesto** (`if(dragging.current)
   return` en `onPageScroll`, 11-app-main.js). Con toques sintéticos por CDP **no hay inercia**, así
   que la barra inferior no se escondía nunca — y el caso malo que él describe **no llegaba a
   existir** en el banco. Hay que simular la inercia: tras el `touchEnd`, un `scrollTop += N` por
   JS, que sí dispara el evento con `dragging` ya en false.

Con eso corregido, su fallo salió a la primera. **Antes de optimizar nada, comprueba que tu medida
distingue el caso bueno del malo que él cuenta.** (Regla ya añadida a `AGENTS.md` §7 bis.)

Otras trampas de medir aquí, todas pagadas ya:

- **El ruido del contenedor es ±100 ms.** Diferencias de 30 ms **no se resuelven** sin A/B
  **intercalado** (dos servidores, pasadas alternas A,B,A,B) y medianas de 7-9. Una tanda de 5
  pasadas seguidas miente: una idea del perfil parecía ganar (171 vs 215) y con 9 intercaladas
  salió **peor** (229 vs 166).
- **Playwright distorsiona**: `locator.click()` y `waitFor()` sondean el DOM. Usa `page.evaluate`
  con click crudo y esperas a ciegas.
- **`Profiler` a x12 distorsiona más de lo que mide**; usa `Tracing`. Para saber *qué* función
  corre, el `Profiler` a x4-x6 vale.
- El binario de Chromium va con `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`. **Sin esa
  variable `npm test` falla los 88 e2e en 4 ms cada uno** y parece que has roto la app: no es eso.

## 3. Lo que SÍ se arregló (medido y, parte, confirmado por él)

| Cambio | Efecto medido | Dónde |
|---|---|---|
| Las 4 páginas salen de un `useMemo`, fuera del render de `App` | abrir perfil 339 → 175 ms · esconder barra al scrollear 123 → **0 ms** | `11-app-main.js` (`contenidos`) |
| `tab` fuera de las dependencias de las páginas | entrar en Deudas 183 → 108 ms | íd. (ojo: `goTab`/`cancelSwipe` leen `tabRef`) |
| Segmentos ocultos de Plan con `content-visibility:hidden` **siempre** | entrar en Plan 162 → **89 ms** | `14-v4-screens.js` ← **él confirmó esto** |
| Filas de Gastos: se pasa `ms`, no un `Date` | `MovRow` pasa de 2,5 % del perfil a **no aparecer** | `04-tab-gastos.js` |
| Desenfoque de la barra apagado durante el gesto | 181 → 145 ms (tope teórico 141) | `navSinBlur` + `shell.html` |
| `revealNav` + `prepMount*` dentro del `startTransition` | peor frame del caso malo 100 → 83 ms | `goTab` |

Las dos últimas **están sin veredicto suyo**: la .33 es justo la que lo lleva.

## 4. Lo que se probó y NO era — no lo repitas

Todo esto está medido. Repetirlo es tirar tokens.

**Del perfil al abrir** (~175 ms, y él ya lo ha dado por bueno):
- Desacoplar el candado de scroll de `gesture-freeze`: 300 vs 310 ms. Ruido.
- `contain:paint` en el panel al arrastrar: 304 vs 300. Ruido.
- Quitar el velo del DOM: 223 vs 266. Quitar la sombra: 211 vs 266. Quitar la animación del
  avatar: 258 vs 266. Ocultar el contenido del panel: 317 vs 266. **Apagar TODAS las
  transiciones: 221 vs 266.** Y **quitar el panel entero del DOM: 195** — o sea que el coste no
  era el panel.
- `content-visibility:auto` en las tarjetas del perfil: **peor** (229 vs 166 con 9 intercaladas).
- El JS de la app **no llega al 1 %** al abrirlo. Lo que queda es pintado del navegador de una
  pantalla de ~1.680 px. Bajarlo pide enseñar MENOS panel, y eso él **no lo quiere**.

**Del desliz entre pestañas:**
- Quitar el `content-visibility` de los segmentos solo-al-arrastrar: 257 vs 236. Nada.
- Quitar el `content-visibility:auto` de `.page`: 252 vs 236. Nada.
- Quitar el `will-change` del `.track`: 212 vs 236. Ruido.
- Dejar `active` fijo en Gastos: quita la asimetría, **pero no vale** (haría que Gastos hiciera su
  trabajo caro en el arranque).
- Retrasar el aviso de «ya eres la pestaña activa» 460 ms: **empeoró**, 239 vs 165 (paga dos
  re-renders en vez de uno).
- Ocultar **todo** el bloque de arriba de Gastos (resumen, chips, suscripciones, progreso): **100 ms,
  igual que sin ocultarlo**. Por eso se sabe que **no es lo que se pinta arriba**.

**Y una corrección importante:** el desenfoque de la barra **no es la causa de su repro**. En su
caso lento la barra está *escondida*, o sea sin nada que desenfocar. La mejora de 181 → 145 es real
y el cambio se queda, pero **no era lo suyo**.

## 5. El hallazgo con el que se cierra el día

Separando el estado de la barra de la posición de scroll de Gastos (medido en frames):

| caso | peor frame |
|---|---|
| Gastos arriba + **barra escondida** (su caso lento) | **100-117 ms** |
| Gastos arriba + barra **ya visible** | 83 ms |
| Gastos bajado (su caso fluido) | 83 ms |
| Gastos arriba, **todo** el bloque de arriba oculto | 100 ms |

**La variable no es «Gastos arriba del todo»: es si la barra inferior está escondida y tiene que
REAPARECER durante el desliz.** Y explica su «a veces sí y a veces no»: dependía de si había
scrolleado antes. La causa encontrada —`revealNav()` urgente contra `setTab` en transición, o sea
dos renders de `App` encima de la animación— está arreglada en la .33 y **pendiente de su prueba**.

## 6. «Gastos se queda a medio pintar» — abierto, no reproducido

Se montó su camino (arrancar, esperar, deslizar a Gastos con el dedo, CPU x12, 1.200 gastos) y se
midieron filas y opacidad a los 120 ms, 500 ms y 2 s de soltar: **12 filas, opacidad 1, ninguna a
medias ni desvaída**. Sospechas sin descartar: el `content-visibility:auto` de `.page` cuando entra
una pestaña que aún no es `page-live`, y la paginación de la lista (12 filas + centinela) leída
como «lista a medias». **No lo toques a ciegas.** El veredicto de la beta dice ya la compilación y
la APK, así que lo primero es mirar con qué lo vio.

## 7. Lo siguiente que yo haría, por orden

1. **Esperar su veredicto de la .33.** Lleva el arreglo del render doble, que es el único candidato
   que ha salido de una medida que SÍ reproduce su caso.
2. **Si sigue igual: medidor DENTRO de la app, y se acabó adivinar.** Un modo dev que registre el
   peor frame de cada desliz (deltas de `rAF`, como el banco) y lo mande a `app_events` o lo pinte
   en Ajustes. Su WebView es la única máquina cuya opinión cuenta: este contenedor ya ha engañado
   dos veces, y un dato real suyo vale más que diez experimentos míos. **Es lo que propondría antes
   que cualquier otro cambio de código.**
3. **Sospechas vivas, sin comprobar** (ninguna medida todavía):
   - La transición del `.track` dura 0,42 s y la de la barra 0,55 s: **se solapan**, y la barra
     lleva `will-change:transform,opacity` + `backdrop-filter`. Probar a igualar/acortar la de la
     barra, o a no animarla cuando el cambio de pestaña viene de un gesto.
   - `useDeferredValue(state.expenses)` en `04-tab-gastos.js`: React puede renderizar Expenses
     **dos veces** al entrar. Medir si aporta algo hoy o solo cuesta.
   - `will-change` permanente en varios sitios (`.track`, `.botnav`, `.profile-pull`): cada uno es
     una capa de compositor viva. Contar capas y ver si sobra alguna.
4. **APK 36** cuando toque: el arreglo del vigilante de fondo para el canal de la APK es Java y
   **no viaja por OTA** (está ya en el repo, esperando compilación).

## 8. Herramientas

Los bancos de pruebas de esta cacería **no se han commiteado a propósito** (eran de usar y tirar, y
`AGENTS.md` §2 dice que no se deja código que no sirve). Reconstruirlos es media hora con lo de §2;
lo que importa —el método y las trampas— está en este documento y en `AGENTS.md` §7 bis.

Lo permanente que sí queda como guardián:

- `e2e/rendimiento-tabs.spec.mjs` — umbral en el caso del scroll (62-83 ms antes, 0 después) y
  estructural en el premontaje del perfil y en el `content-visibility` de los segmentos de Plan.
- `e2e/swipe-pestanas.spec.mjs` — que deslizar funcione, y que el desenfoque de la barra se apague
  con el dedo puesto y vuelva solo.
- `e2e/carrusel-al-dedo.spec.mjs` — que la página se mueva antes de soltar, que en diagonal espere,
  que tocarla en marcha la pare y que en iPhone el umbral siga en 36 px.
- `e2e/carrusel-sin-temblor.spec.mjs` — que al soltar no frene y acelere de golpe, y que no salte al llegar.
- `e2e/gestos-sin-temblor.spec.mjs` — lo mismo en Ajustes y en cuarenta gestos seguidos cogiendo la página en marcha, y que
  afloje desde que se suelta, sin tramo a velocidad fija.
- `tests/updates.test.mjs` — el canal de la APK, con el fallo del 26/7 reproducido.

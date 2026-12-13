# Ficha de Google Play de Fuvy

Textos para pegar en Play Console. Los límites (30 / 80 / 4000) los cuenta
`node scripts/ficha-play.mjs --textos`. Imágenes: `node scripts/ficha-play.mjs --out <carpeta>`
(no van al repo). Comprobado contra la 4.26.297.

## No pegar todavía: frases condicionadas

Están aparte, al final de cada idioma, y **no** forman parte de la descripción larga.

- **Banco**: CONDICIONADA a la fila 3 de `lista-de-salida.md`. Enable Banking solo vale hoy para
  el dueño; hasta el contrato de producción, prometerlo sería falso para quien instale la app.
- **Avisos de pago**: CONDICIONADA a que la variante `play` conserve el lector de notificaciones
  (PENDIENTE 2 de `DATA-SAFETY.md`).

Tampoco se nombran las conexiones directas con MyInvestor, Kraken o Trade Republic, ni un precio.

## Español (es-ES)

Título

<!-- es:titulo -->
```text
Fuvy: gastos y patrimonio
```

Descripción corta

<!-- es:corta -->
```text
Apunta gastos, controla recibos, deudas y metas, y mira tu patrimonio.
```

Descripción larga

<!-- es:larga -->
```text
Fuvy junta en un sitio lo que gastas, lo que te queda por pagar y lo que tienes.

INICIO
• Tu patrimonio neto: cuentas, inversiones y bienes, menos deudas.
• Una gráfica para ver cómo cambia.
• Cuánto te queda del presupuesto del mes y a cuánto sale al día.
• Los próximos cargos.

GASTOS
• Apunta un gasto o un ingreso con el botón +.
• Fuvy sugiere la categoría y tú la corriges cuando quieras.
• Busca por comercio o categoría y filtra por periodo.
• Pon un límite a cada categoría.
• Encuentra cobros que se repiten y parecen suscripciones.

PLAN
• Recibos del mes: lo que falta por pagar y lo ya pagado.
• Deudas: cuánto queda y cuándo acabas.
• Metas de ahorro, con su progreso.

CARTERA
• Cuentas, efectivo, inversiones y bienes en la misma pantalla.
• Importa ficheros de Revolut, DEGIRO o Interactive Brokers. Antes de guardar ves lo que va a entrar.

EN COMPAÑÍA
• Comparte un hogar y decide qué cuentas se ven.
• Modo viaje: reparte los gastos del grupo y mira quién debe a quién.

PREGÚNTAME
Toca «?» y pregunta, por ejemplo, cuánto te queda este mes. La respuesta se calcula en tu móvil. Hay una ayuda avanzada opcional que envía a OpenAI solo la pregunta que escribes, y solo si la aceptas antes.

A TU MANERA
• En español, inglés y catalán.
• Cinco temas de color.
• Widget para la pantalla de inicio del móvil.
• Entrada con huella en móviles compatibles.

TUS DATOS
• Sin anuncios. No vendemos tus datos.
• Si inicias sesión, tus datos se guardan en la nube, en la Unión Europea.
• Puedes descargar tus datos y borrar tu cuenta desde Ajustes.
• Puedes apagar el envío de diagnóstico y uso.

Fuvy no es un banco, no mueve dinero y no da asesoramiento financiero. Las cifras dependen de los datos que pongas o importes.
```

CONDICIONADA, fila 3 (iría en «Cartera»)

<!-- es:cond-banco -->
```text
• Conecta tu banco para traer saldos y movimientos. Das el permiso en la web de tu banco y Fuvy solo puede leer: no puede hacer pagos. No todos los bancos están disponibles.
```

CONDICIONADA, lector de avisos (iría en «Gastos»)

<!-- es:cond-avisos -->
```text
• Si das permiso, Fuvy lee los avisos de pago de Google Wallet y Trade Republic y apunta el gasto por ti. El texto de esos avisos se envía a nuestro servidor para hacerlo.
```

## Inglés (en-GB)

Título

<!-- en:titulo -->
```text
Fuvy: spending and net worth
```

Descripción corta

<!-- en:corta -->
```text
Log spending, track bills, debts and goals, and see your net worth.
```

Descripción larga

<!-- en:larga -->
```text
Fuvy brings together what you spend, what you still have to pay and what you own.

HOME
• Your net worth: accounts, investments and property, minus debts.
• A chart that shows how it changes.
• How much of this month's budget is left, and how much that is per day.
• Your upcoming charges.

SPENDING
• Log an expense or income with the + button.
• Fuvy suggests a category and you can change it at any time.
• Search by merchant or category and filter by period.
• Set a limit for each category.
• Spot repeated charges that look like subscriptions.

PLAN
• This month's bills: what is left to pay and what is already paid.
• Debts: how much is left and when you finish.
• Savings goals, with their progress.

PORTFOLIO
• Accounts, cash, investments and property on one screen.
• Import files from Revolut, DEGIRO or Interactive Brokers. You see what will be added before you save.

WITH OTHERS
• Share a household and choose which accounts are visible.
• Trip mode: split group expenses and see who owes whom.

ASK ME
Tap "?" and ask, for example, how much you have left this month. The answer is worked out on your phone. There is an optional advanced help that sends OpenAI only the question you type, and only if you agree first.

YOUR WAY
• In Spanish, English and Catalan.
• Five colour themes.
• A widget for your phone's home screen.
• Fingerprint unlock on supported phones.

YOUR DATA
• No ads. We do not sell your data.
• If you sign in, your data is stored in the cloud, in the European Union.
• You can download your data and delete your account from Settings.
• You can turn off diagnostics and usage reports.

Fuvy is not a bank, does not move money and does not give financial advice. Figures depend on the data you enter or import.
```

CONDICIONADA, fila 3 (iría en «Cartera»)

<!-- en:cond-banco -->
```text
• Connect your bank to bring in balances and transactions. You give permission on your bank's website and Fuvy can only read: it cannot make payments. Not all banks are available.
```

CONDICIONADA, lector de avisos (iría en «Gastos»)

<!-- en:cond-avisos -->
```text
• If you allow it, Fuvy reads payment notifications from Google Wallet and Trade Republic and logs the expense for you. The text of those notifications is sent to our server to do this.
```

## Catalán (ca)

Título

<!-- ca:titulo -->
```text
Fuvy: despeses i patrimoni
```

Descripción corta

<!-- ca:corta -->
```text
Apunta despeses, controla rebuts, deutes i metes, i mira el teu patrimoni.
```

Descripción larga

<!-- ca:larga -->
```text
Fuvy reuneix en un sol lloc el que gastes, el que et queda per pagar i el que tens.

INICI
• El teu patrimoni net: comptes, inversions i béns, menys deutes.
• Una gràfica per veure com canvia.
• Quant et queda del pressupost del mes i a quant surt al dia.
• Els pròxims càrrecs.

DESPESES
• Apunta una despesa o un ingrés amb el botó +.
• Fuvy suggereix la categoria i tu la corregeixes quan vulguis.
• Cerca per comerç o categoria i filtra per període.
• Posa un límit a cada categoria.
• Troba cobraments que es repeteixen i semblen subscripcions.

PLA
• Rebuts del mes: el que falta per pagar i el que ja està pagat.
• Deutes: quant queda i quan acabes.
• Metes d'estalvi, amb el seu progrés.

CARTERA
• Comptes, efectiu, inversions i béns a la mateixa pantalla.
• Importa fitxers de Revolut, DEGIRO o Interactive Brokers. Abans de desar veus què hi entrarà.

EN COMPANYIA
• Comparteix una llar i decideix quins comptes es veuen.
• Mode viatge: reparteix les despeses del grup i mira qui deu a qui.

PREGUNTA'M
Toca «?» i pregunta, per exemple, quant et queda aquest mes. La resposta es calcula al teu mòbil. Hi ha una ajuda avançada opcional que envia a OpenAI només la pregunta que escrius, i només si ho acceptes abans.

A LA TEVA MANERA
• En castellà, anglès i català.
• Cinc temes de color.
• Giny per a la pantalla d'inici del mòbil.
• Entrada amb empremta en mòbils compatibles.

LES TEVES DADES
• Sense anuncis. No venem les teves dades.
• Si inicies sessió, les teves dades es desen al núvol, a la Unió Europea.
• Pots descarregar les teves dades i esborrar el compte des d'Ajustos.
• Pots apagar l'enviament de diagnòstic i ús.

Fuvy no és un banc, no mou diners i no dona assessorament financer. Les xifres depenen de les dades que hi posis o importis.
```

CONDICIONADA, fila 3 (iría en «Cartera»)

<!-- ca:cond-banco -->
```text
• Connecta el teu banc per portar saldos i moviments. Dones el permís al web del teu banc i Fuvy només pot llegir: no pot fer pagaments. No tots els bancs estan disponibles.
```

CONDICIONADA, lector de avisos (iría en «Gastos»)

<!-- ca:cond-avisos -->
```text
• Si hi dones permís, Fuvy llegeix els avisos de pagament de Google Wallet i Trade Republic i apunta la despesa per tu. El text d'aquests avisos s'envia al nostre servidor per fer-ho.
```

## De dónde sale cada afirmación

| Afirmación | Prueba |
|---|---|
| Patrimonio, presupuesto, al día, próximos cargos, recibos, cuentas, bienes, «Pregúntame» | se ven en las capturas |
| Deudas y metas | Plan; `18-plan-deudas-metas.js` |
| Sugerir categoría · límites | `00-core.js:1045` · `04-tab-gastos.js:1514` |
| Suscripciones | Gastos → Suscripciones; `e2e/gastos-suscripciones-deteccion.spec.mjs` |
| Ficheros Revolut, DEGIRO, IBKR | `e2e/revolut-csv-import`, `degiro-import`, `ibkr-import` |
| Hogar · modo viaje | `privacy.html` («saldos que compartes») · `19-viaje.js:24` |
| Idiomas · temas | `public/i18n/` · `01-i18n.js:4847` |
| Widget · huella | `AndroidManifest.xml:60` · `00-core.js:6614` |
| OpenAI solo la pregunta, nube en la UE, sin venta de datos | `privacy.html` |
| Sin anuncios | `DATA-SAFETY.md` (sin `AD_ID` ni SDK de publicidad) |
| Descargar · borrar cuenta · diagnóstico | `10-app-components.js:3264` · `00-core.js:3156` · `00-core.js:500` |

/* COMPARTIR CARTERA CON OTRO CORREO: solo la puerta. La hoja (invitar, unirse, miembros, salir) vive en
   src/lazy/compartir-datos.js → public/compartir-datos.js, fuera del index (i307, 20/12): ~3 KiB gzip
   que cada arranque bajaba y parseaba para una hoja que se abre una vez. Precacheada por el service
   worker y dentro del paquete de la app, así que abre sin red; si aun así no llega, avisa y se cierra. */
function CompartirDatosSheet(props){ return React.createElement(PuertaTrozo,{src:"compartir-datos.js",comp:"CompartirDatosHoja",p:props}); }

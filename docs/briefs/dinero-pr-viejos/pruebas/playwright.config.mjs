/* Lanza estas pruebas con la configuración de la app, sin meterlas en la suite: hoy fallan a propósito. */
import base from "../../../../playwright.config.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const aqui = path.dirname(fileURLToPath(import.meta.url)), raiz = path.resolve(aqui, "../../../..");
export default { ...base, testDir: aqui, testMatch: "*.spec.mjs", outputDir: path.join(raiz, "test-results"), webServer: { ...base.webServer, cwd: raiz } };

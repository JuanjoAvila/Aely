/* Los textos de la versión que hay en producción. PROD se cambia al publicar una versión nueva: entonces sobran los de la de antes. */
import { execFileSync } from "node:child_process";

const PROD = "ffed721008921b69897b0c7c2fe115302f948a81"; // 4.26.330
export const textosDeProd = (l) => JSON.parse(execFileSync("git", ["show", PROD + ":public/i18n/" + l + ".json"], { cwd: new URL("../", import.meta.url), encoding: "utf8", maxBuffer: 1e7 }));

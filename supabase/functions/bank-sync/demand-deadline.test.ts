import { assert, assertEquals } from "jsr:@std/assert@1";
import { OB_DEMAND_REPLY_MS, demandAccountDeadline } from "./demand-window.ts";

const T0 = 1_000_000;
const END = T0 + 60000;

Deno.test("una sola cuenta (Trade Republic) usa todo menos el margen de respuesta, no 15 s", () => {
  assertEquals(demandAccountDeadline(T0, END, 1) - T0, 60000 - OB_DEMAND_REPLY_MS);
});

Deno.test("varias cuentas se reparten lo que queda y la última hereda lo que no se gastó", () => {
  assertEquals(demandAccountDeadline(T0, END, 5) - T0, 11000);
  // Las cuatro primeras respondieron en 2 s cada una: la quinta tiene el resto entero.
  const now = T0 + 8000;
  assertEquals(demandAccountDeadline(now, END, 1), END - OB_DEMAND_REPLY_MS);
});

Deno.test("nunca pasa del margen y sin tiempo no se llama al banco", () => {
  assertEquals(demandAccountDeadline(END - OB_DEMAND_REPLY_MS, END, 3), END - OB_DEMAND_REPLY_MS);
  assertEquals(demandAccountDeadline(END, END, 1), END);
  const tight = demandAccountDeadline(END - OB_DEMAND_REPLY_MS - 400, END, 4);
  assert(tight <= END - OB_DEMAND_REPLY_MS, "el suelo de 1 s no se come el margen");
});

Deno.test("bank-sync usa el reparto en la lectura a demanda, sin el tope fijo de 15 s", async () => {
  const src = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(!/Date\.now\(\)\s*\+\s*15000/.test(src), "queda un tope fijo de 15 s por cuenta");
  assert(/demandAccountDeadline\(Date\.now\(\), deadline, /.test(src), "la cuenta no toma su plazo del reparto");
});

// Cada máquina, lo suyo: el A/B de fluidez o un trozo de los unitarios.
await import(process.env.SPEC === "ab" ? "./ab.mjs" : "./u.mjs");

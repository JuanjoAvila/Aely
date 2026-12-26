#!/usr/bin/env node
/* ¿ESTE ÁRBOL YA PASÓ LA SUITE ENTERA EN LA CI DE BETA? (1/12/2026, orden suya: subidas ≤5 min)
   El promote repetía toda la suite en serie (9393 s, ~2,6 h, run 46659395118) y el deploy de Pages
   la volvía a repetir, sobre un código que la CI de beta ya había probado entero en paralelo.
   Esto busca un run «Publicar BETA» de la rama beta que:
     · sea del MISMO árbol que se va a publicar (mismo `tree` de git: mismo contenido byte a byte;
       un merge que deje main distinto de beta NO casa y la suite corre),
     · haya terminado en verde con TODOS sus jobs en `success` (ni un skipped, ni un cancelado),
     · traiga todos los trozos de cada matriz (unit, beta-sources, e2e) y el de rendimiento,
     · y cuyo job «plan» diga `plan-completo=si` (suite entera, no el recorte de relevant-tests).
   Si cualquiera de esas cosas falla o la API no contesta, `verificada=false` y se corre la suite:
   ante la duda, se prueba. Nunca al revés.

   Segunda vía, solo para el deploy de Pages que lanza el promote: si el promote tuvo que correr
   la suite él mismo (en trozos paralelos), el deploy recibe su id (`--promote-run`) y vale si ese
   run es del workflow de promote, sus trozos están todos en verde y su job «verificar» probó un
   commit (`beta-sha=…` en el log) con el mismo árbol que se publica.

   Uso: node scripts/suite-verificada.mjs [--sha <commit>] [--promote-run <id>]   (sha por defecto HEAD)
   Escribe `verificada=true|false` y `run=<url>` en GITHUB_OUTPUT. Sale siempre 0. */
import { execFile } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);

/** Trozos «nombre (i/N)» o «nombre i/N» de una matriz: completos si están del 1 al N, sin huecos. */
export function matrizCompleta(names, prefijo) {
  const re = new RegExp("^" + prefijo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\(?(\\d+)/(\\d+)\\)?$");
  const trozos = names.map((n) => re.exec(n)).filter(Boolean).map((m) => [+m[1], +m[2]]);
  if (!trozos.length) return false;
  const N = trozos[0][1];
  if (trozos.some(([, n]) => n !== N)) return false;
  const vistos = new Set(trozos.map(([i]) => i));
  if (vistos.size !== trozos.length) return false;
  for (let i = 1; i <= N; i++) if (!vistos.has(i)) return false;
  return true;
}

/** Rendimiento: un solo job (hasta el 12/12/2026) o su matriz entera (E2E_PERF_SHARDS). */
export function perfCompleto(names) { return names.includes("e2e-perf") || matrizCompleta(names, "e2e-perf"); }

/** @param {{name:string, conclusion:string|null}[]} jobs @returns {{ok:boolean, motivo:string}} */
export function veredictoJobs(jobs) {
  if (!Array.isArray(jobs) || !jobs.length) return { ok: false, motivo: "sin jobs" };
  const malos = jobs.filter((j) => j.conclusion !== "success");
  if (malos.length) return { ok: false, motivo: "jobs sin success: " + malos.map((j) => j.name + "=" + j.conclusion).join(", ") };
  const names = jobs.map((j) => j.name);
  for (const n of ["plan", "beta", "tests"]) if (!names.includes(n)) return { ok: false, motivo: "falta el job " + n };
  if (!names.includes("unit") && !matrizCompleta(names, "unit")) return { ok: false, motivo: "unitarios incompletos" };
  if (!matrizCompleta(names, "beta-sources")) return { ok: false, motivo: "beta-sources incompleto" };
  if (!matrizCompleta(names, "e2e")) return { ok: false, motivo: "e2e incompleto" };
  if (!perfCompleto(names)) return { ok: false, motivo: "e2e-perf incompleto" };
  return { ok: true, motivo: "todos los jobs en verde" };
}

/** El log del job «plan» tiene que decir que el plan era la suite entera. */
export function planLogCompleto(log) {
  return /(^|\s)plan-completo=si\s*$/m.test(String(log || ""));
}

/* PRUEBAS POR LOS PASOS, NO POR EL LOG (2/12/2026). En la promoción de la 4.26.274 el promote y el
   deploy no reconocieron la CI de beta verde del mismo SHA (run 46762459854): leer el LOG de un job
   falló dentro de Actions y el error se tragaba. La API de jobs (la misma llamada que ya trae los
   jobs) da cada paso con su nombre y su conclusión: beta.yml tiene el paso «Plan: suite entera»
   que solo corre con el plan completo, y el promote un paso llamado «beta-sha <sha>». */
export const PASO_PLAN_COMPLETO = "Plan: suite entera";

/** @returns {boolean|null} true/false según el paso; null si el job no lo tiene (run viejo → log). */
export function planPorPasos(job) {
  const paso = (job && Array.isArray(job.steps) ? job.steps : []).find((s) => s.name === PASO_PLAN_COMPLETO);
  return paso ? paso.conclusion === "success" : null;
}

/** El commit que probó el «verificar» del promote, del nombre de su paso «beta-sha <sha>». */
export function shaDePasos(job) {
  for (const s of (job && Array.isArray(job.steps) ? job.steps : [])) {
    const m = /^beta-sha ([0-9a-f]{40})$/.exec(String(s.name || ""));
    if (m && s.conclusion === "success") return m[1];
  }
  return null;
}

/** Log de un job: la API contesta 302 a un almacén externo; se sigue a mano y SIN el token. */
export async function descargarLog(repo, jobId, token, fetchImpl = fetch) {
  const r = await fetchImpl(`https://api.github.com/repos/${repo}/actions/jobs/${jobId}/logs`, {
    redirect: "manual",
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    signal: AbortSignal.timeout(30000),
  });
  if (r.status >= 300 && r.status < 400) {
    const to = r.headers.get("location");
    if (!to) throw new Error("log del job " + jobId + ": HTTP " + r.status + " sin Location");
    const b = await fetchImpl(to, { signal: AbortSignal.timeout(60000) });
    if (!b.ok) throw new Error("log del job " + jobId + ": almacén HTTP " + b.status);
    return b.text();
  }
  if (!r.ok) throw new Error("log del job " + jobId + ": HTTP " + r.status);
  return r.text();
}

/**
 * @param {{ treeObjetivo: string, runs: any[], treeDe: (sha:string)=>Promise<string|null>,
 *           jobsDe: (runId:number)=>Promise<any[]>, logDe: (jobId:number)=>Promise<string>,
 *           log?: (s:string)=>void }} o
 * @returns {Promise<{verificada:boolean, run?:any, motivo:string}>}
 */
export async function buscarVerificada({ treeObjetivo, runs, treeDe, jobsDe, logDe, log = () => {} }) {
  if (!treeObjetivo) return { verificada: false, motivo: "sin árbol objetivo" };
  let motivo = "ningún run verde de beta con este mismo árbol";
  for (const run of runs || []) {
    if (run.status !== "completed" || run.conclusion !== "success" || run.head_branch !== "beta") continue;
    const tree = await treeDe(run.head_sha).catch(() => null);
    if (tree !== treeObjetivo) continue;
    const jobs = await jobsDe(run.id);
    const v = veredictoJobs(jobs);
    if (!v.ok) { motivo = "run " + run.id + ": " + v.motivo; log(motivo); continue; }
    const plan = jobs.find((j) => j.name === "plan");
    let completo = planPorPasos(plan);
    let porque = "el paso «" + PASO_PLAN_COMPLETO + "» no salió success";
    if (completo === null) {
      // Run anterior al paso: queda el log. Si no se puede leer se dice POR QUÉ (en la 4.26.274 ese
      // fallo se tragaba y parecía un plan recortado).
      try { completo = planLogCompleto(await logDe(plan.id)); porque = "el log del plan no dice plan-completo=si"; }
      catch (e) { completo = false; porque = "no se pudo leer el log del plan (" + (e && e.message || e) + ")"; }
    }
    if (!completo) { motivo = "run " + run.id + ": " + porque; log(motivo); continue; }
    return { verificada: true, run, motivo: "run " + run.id + " verde con la suite entera" };
  }
  return { verificada: false, motivo };
}

/** Los trozos de suite del promote (sin plan, beta ni tests): todos en verde y completos. */
export function veredictoPromote(run, jobs) {
  if (!run || run.path !== ".github/workflows/promote-beta.yml") return { ok: false, motivo: "el run no es del promote" };
  if (!Array.isArray(jobs)) return { ok: false, motivo: "sin jobs" };
  const names = jobs.filter((j) => j.conclusion === "success").map((j) => j.name);
  if (!names.includes("verificar")) return { ok: false, motivo: "verificar no salió verde" };
  if (!perfCompleto(names)) return { ok: false, motivo: "e2e-perf incompleto" };
  for (const p of ["unit", "beta-sources", "e2e"]) if (!matrizCompleta(names, p)) return { ok: false, motivo: p + " incompleto o no verde" };
  return { ok: true, motivo: "suite del promote en verde" };
}

export function shaDelLog(log) {
  return (/(?:^|\s)beta-sha=([0-9a-f]{40})\s*$/m.exec(String(log || "")) || [])[1] || null;
}

async function command(file, args) {
  const { stdout } = await exec(file, args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

async function main() {
  const i = process.argv.indexOf("--sha");
  const sha = i >= 0 ? process.argv[i + 1] : "HEAD";
  const repo = process.env.GITHUB_REPOSITORY;
  const out = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, k + "=" + v + "\n"); };
  let r;
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo || "")) throw new Error("falta GITHUB_REPOSITORY válido");
    const treeDe = (c) => command("git", ["rev-parse", c + "^{tree}"]);
    const api = async (p) => JSON.parse(await command("gh", ["api", p]));
    const runs = (await api(`repos/${repo}/actions/workflows/beta.yml/runs?branch=beta&status=success&per_page=50`)).workflow_runs;
    const treeObjetivo = await treeDe(sha);
    // Log de respaldo (runs sin los pasos): fetch con la redirección a mano; si no, `gh api`.
    const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
    const logDe = async (id) => {
      let primero = null;
      if (token) { try { return await descargarLog(repo, id, token); } catch (e) { primero = e; } }
      try { return await command("gh", ["api", `repos/${repo}/actions/jobs/${id}/logs`]); }
      catch (e) { throw new Error((primero ? primero.message + "; " : "") + "gh api: " + String(e.stderr || e.message).trim().split("\n")[0]); }
    };
    r = await buscarVerificada({
      treeObjetivo,
      runs,
      treeDe,
      jobsDe: async (id) => (await api(`repos/${repo}/actions/runs/${id}/jobs?filter=latest&per_page=100`)).jobs,
      logDe,
      log: (s) => console.log("  · " + s),
    });
    const k = process.argv.indexOf("--promote-run");
    const promoteRun = k >= 0 ? process.argv[k + 1] : "";
    if (!r.verificada && /^\d+$/.test(promoteRun || "")) {
      const run = await api(`repos/${repo}/actions/runs/${promoteRun}`);
      const jobs = (await api(`repos/${repo}/actions/runs/${promoteRun}/jobs?filter=latest&per_page=100`)).jobs;
      const v = veredictoPromote(run, jobs);
      const ver = v.ok ? jobs.find((j) => j.name === "verificar") : null;
      let probado = ver ? shaDePasos(ver) : null;
      if (ver && !probado) {
        probado = shaDelLog(await logDe(ver.id).catch((e) => { console.log("  · log del verificar del promote: " + e.message); return ""; }));
      }
      const treeProbado = probado ? await treeDe(probado).catch(() => null) : null;
      if (v.ok && treeProbado === treeObjetivo) r = { verificada: true, run, motivo: "el promote " + run.id + " probó este mismo árbol en verde" };
      else r = { verificada: false, motivo: r.motivo + "; promote " + promoteRun + ": " + (v.ok ? "árbol distinto o sin beta-sha" : v.motivo) };
    }
  } catch (e) {
    r = { verificada: false, motivo: "no se pudo comprobar (" + e.message + ")" };
  }
  console.log((r.verificada ? "✓ suite ya verificada: " : "✗ hay que correr la suite: ") + r.motivo + (r.run ? " · " + r.run.html_url : ""));
  out("verificada", r.verificada ? "true" : "false");
  out("run", r.run ? r.run.html_url : "");
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, r.verificada
      ? `\n✅ Suite entera ya verde en [la CI de beta](${r.run.html_url}) para este mismo árbol: no se repite.\n`
      : `\n🧪 Se corre la suite: ${r.motivo}.\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

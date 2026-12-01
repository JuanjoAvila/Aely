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

/** @param {{name:string, conclusion:string|null}[]} jobs @returns {{ok:boolean, motivo:string}} */
export function veredictoJobs(jobs) {
  if (!Array.isArray(jobs) || !jobs.length) return { ok: false, motivo: "sin jobs" };
  const malos = jobs.filter((j) => j.conclusion !== "success");
  if (malos.length) return { ok: false, motivo: "jobs sin success: " + malos.map((j) => j.name + "=" + j.conclusion).join(", ") };
  const names = jobs.map((j) => j.name);
  for (const n of ["plan", "beta", "tests", "e2e-perf"]) if (!names.includes(n)) return { ok: false, motivo: "falta el job " + n };
  if (!names.includes("unit") && !matrizCompleta(names, "unit")) return { ok: false, motivo: "unitarios incompletos" };
  if (!matrizCompleta(names, "beta-sources")) return { ok: false, motivo: "beta-sources incompleto" };
  if (!matrizCompleta(names, "e2e")) return { ok: false, motivo: "e2e incompleto" };
  return { ok: true, motivo: "todos los jobs en verde" };
}

/** El log del job «plan» tiene que decir que el plan era la suite entera. */
export function planLogCompleto(log) {
  return /(^|\s)plan-completo=si\s*$/m.test(String(log || ""));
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
    const planLog = await logDe(plan.id).catch(() => "");
    if (!planLogCompleto(planLog)) { motivo = "run " + run.id + ": el plan no era la suite entera"; log(motivo); continue; }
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
  if (!names.includes("e2e-perf")) return { ok: false, motivo: "falta e2e-perf" };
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
    r = await buscarVerificada({
      treeObjetivo,
      runs,
      treeDe,
      jobsDe: async (id) => (await api(`repos/${repo}/actions/runs/${id}/jobs?filter=latest&per_page=100`)).jobs,
      logDe: (id) => command("gh", ["api", `repos/${repo}/actions/jobs/${id}/logs`]),
      log: (s) => console.log("  · " + s),
    });
    const k = process.argv.indexOf("--promote-run");
    const promoteRun = k >= 0 ? process.argv[k + 1] : "";
    if (!r.verificada && /^\d+$/.test(promoteRun || "")) {
      const run = await api(`repos/${repo}/actions/runs/${promoteRun}`);
      const jobs = (await api(`repos/${repo}/actions/runs/${promoteRun}/jobs?filter=latest&per_page=100`)).jobs;
      const v = veredictoPromote(run, jobs);
      const ver = v.ok ? jobs.find((j) => j.name === "verificar") : null;
      const probado = ver ? shaDelLog(await command("gh", ["api", `repos/${repo}/actions/jobs/${ver.id}/logs`]).catch(() => "")) : null;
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

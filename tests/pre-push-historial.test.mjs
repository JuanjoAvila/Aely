// Guarda pre-push del historial reescrito (scripts/hooks/pre-push). Se prueba con un push DE VERDAD
// a un remoto desnudo local, no llamando al script: lo que importa es que git lo ejecute y que el
// push no salga. Motivo (30/11/2026): tras reescribir el historial para sacar docs/memoria quedaron
// 119 ramas y 8 worktrees locales del historial viejo; un push despistado devolvería los datos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const HOOKS = resolve("scripts/hooks");
// Cada git de esta suite va SIN las variables GIT_* del que la llama (GIT_DIR, GIT_WORK_TREE,
// GIT_INDEX_FILE, GIT_COMMON_DIR, GIT_CONFIG*…) y con cwd en su temporal: con GIT_DIR exportado,
// `git init`/`git config` escriben en ESE repo, no en el temporal (incidente 04/12/2026, abajo).
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
const git = (cwd, args, input) => execFileSync("git", args, { cwd, input, env: GIT_ENV, encoding: "utf8" }).trim();

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "aely-prepush-"));
  const work = join(dir, "work"), remote = join(dir, "remote.git");
  execFileSync("git", ["init", "-q", "--bare", remote], { cwd: dir, env: GIT_ENV });
  execFileSync("git", ["init", "-q", work], { cwd: dir, env: GIT_ENV });
  for (const [k, v] of [["user.name", "t"], ["user.email", "t@users.noreply.github.com"], ["core.hooksPath", HOOKS]]) git(work, ["config", k, v]);
  git(work, ["remote", "add", "origin", remote]);
  // Un commit con un solo fichero, sin tocar el árbol de trabajo (plumbing puro).
  const commit = (name, content, parent) => {
    const blob = git(work, ["hash-object", "-w", "--stdin"], content);
    const tree = git(work, ["mktree"], `100644 blob ${blob}\t${name}\n`);
    return { blob, sha: git(work, ["commit-tree", tree, "-m", name, ...(parent ? ["-p", parent] : [])]) };
  };
  const gitDir = join(work, ".git");
  const push = (sha, ref) => spawnSync("git", ["push", "origin", `${sha}:refs/heads/${ref}`], { cwd: work, env: GIT_ENV, encoding: "utf8" });
  return { dir, work, gitDir, commit, push };
}

test("rechaza una rama cuyo historial lleva un commit viejo, aunque la punta sea nueva", () => {
  const r = repo();
  try {
    const viejo = r.commit("a.txt", "historial viejo\n");
    const encima = r.commit("b.txt", "trabajo posterior\n", viejo.sha);
    writeFileSync(join(r.gitDir, "aely-shas-viejos.txt"), viejo.sha + "\n");
    const out = r.push(encima.sha, "rama-vieja");
    assert.notEqual(out.status, 0, "el push tenía que fallar");
    assert.match(out.stderr, /pre-push RECHAZADO/);
    assert.match(out.stderr, new RegExp(viejo.sha));
    assert.equal(git(r.work, ["ls-remote", "origin"]), "", "al remoto no llegó nada");
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test("rechaza un commit nuevo que vuelve a meter un fichero de docs/memoria anterior", () => {
  const r = repo();
  try {
    const conMemoria = r.commit("memoria.md", "nota vieja de memoria\n");
    writeFileSync(join(r.gitDir, "aely-shas-viejos.txt"), "0".repeat(39) + "1\n");
    writeFileSync(join(r.gitDir, "aely-blobs-memoria-viejos.txt"), conMemoria.blob + "\n");
    const out = r.push(conMemoria.sha, "memoria-de-vuelta");
    assert.notEqual(out.status, 0);
    assert.match(out.stderr, /docs\/memoria anterior/);
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test("deja pasar el historial nuevo", () => {
  const r = repo();
  try {
    const nuevo = r.commit("c.txt", "historial nuevo\n");
    writeFileSync(join(r.gitDir, "aely-shas-viejos.txt"), "0".repeat(39) + "1\n");
    writeFileSync(join(r.gitDir, "aely-blobs-memoria-viejos.txt"), "0".repeat(39) + "2\n");
    const out = r.push(nuevo.sha, "rama-nueva");
    assert.equal(out.status, 0, out.stderr);
    assert.match(git(r.work, ["ls-remote", "origin"]), new RegExp(nuevo.sha));
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

// Orden del 25/12/2026: un clon cogió la identidad general del PC y subió un commit con el correo del trabajo.
test("un commit nuevo con un correo que no es noreply no sube, sea del autor o del committer, y no se imprime", () => {
  const r = repo();
  try {
    const { sha } = r.commit("e.txt", "correo\n"), tree = git(r.work, ["rev-parse", `${sha}^{tree}`]);
    for (const quien of ["GIT_AUTHOR_EMAIL", "GIT_COMMITTER_EMAIL"]) {
      const malo = execFileSync("git", ["commit-tree", tree, "-m", "x"], { cwd: r.work, env: { ...GIT_ENV, [quien]: "otro@example.invalid" }, encoding: "utf8" }).trim();
      const out = r.push(malo, "correo");
      assert.notEqual(out.status, 0, quien);
      assert.match(out.stderr, /RECHAZADO.*no es noreply/);
      assert.doesNotMatch(out.stderr, /example\.invalid/);
    }
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

test("en un clon sin listas (posterior a la reescritura) no bloquea", () => {
  const r = repo();
  try {
    const c = r.commit("d.txt", "clon nuevo\n");
    const out = r.push(c.sha, "clon");
    assert.equal(out.status, 0, out.stderr);
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

// Incidente 04/12/2026 00:04-00:25: un agente corrió esta suite con GIT_DIR exportado y los
// `git init`/`git config` de arriba escribieron en el .git COMÚN del repo real (core.bare=true,
// hooksPath al temporal, user «t»): git dejó de ir en todos los worktrees, la guarda pre-push
// quedó sin efecto y salieron dos commits firmados como «t». Se reproduce con un repo señuelo:
// la suite corre en un hijo con GIT_DIR apuntándole y el señuelo tiene que quedar byte a byte igual.
test("con GIT_DIR exportado hacia otro repo, la suite no lo toca", { skip: !!process.env.AELY_PREPUSH_HIJO }, () => {
  const dir = mkdtempSync(join(tmpdir(), "aely-senuelo-"));
  try {
    const senuelo = join(dir, "senuelo");
    execFileSync("git", ["init", "-q", senuelo], { cwd: dir, env: GIT_ENV });
    const foto = () => {
      const out = {};
      const walk = (p, rel) => { for (const e of readdirSync(p, { withFileTypes: true })) {
        const abs = join(p, e.name), r = rel + "/" + e.name;
        if (e.isDirectory()) walk(abs, r); else out[r] = createHash("sha256").update(readFileSync(abs)).digest("hex");
      } };
      walk(join(senuelo, ".git"), "");
      return out;
    };
    const antes = foto();
    const env = { ...process.env, GIT_DIR: join(senuelo, ".git"), AELY_PREPUSH_HIJO: "1" };
    delete env.NODE_TEST_CONTEXT;
    const hijo = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { cwd: resolve("."), env, encoding: "utf8" });
    assert.deepEqual(foto(), antes, "la suite escribió en el repo de GIT_DIR");
    assert.equal(hijo.status, 0, (hijo.stdout || "").split("\n").filter(l => /not ok|fatal|Error/.test(l)).slice(0, 6).join("\n"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

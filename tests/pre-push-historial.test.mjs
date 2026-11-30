// Guarda pre-push del historial reescrito (scripts/hooks/pre-push). Se prueba con un push DE VERDAD
// a un remoto desnudo local, no llamando al script: lo que importa es que git lo ejecute y que el
// push no salga. Motivo (30/11/2026): tras reescribir el historial para sacar docs/memoria quedaron
// 119 ramas y 8 worktrees locales del historial viejo; un push despistado devolvería los datos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const HOOKS = resolve("scripts/hooks");
const git = (cwd, args, input) => execFileSync("git", args, { cwd, input, encoding: "utf8" }).trim();

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "aely-prepush-"));
  const work = join(dir, "work"), remote = join(dir, "remote.git");
  execFileSync("git", ["init", "-q", "--bare", remote]);
  execFileSync("git", ["init", "-q", work]);
  for (const [k, v] of [["user.name", "t"], ["user.email", "t@example.invalid"], ["core.hooksPath", HOOKS]]) git(work, ["config", k, v]);
  git(work, ["remote", "add", "origin", remote]);
  // Un commit con un solo fichero, sin tocar el árbol de trabajo (plumbing puro).
  const commit = (name, content, parent) => {
    const blob = git(work, ["hash-object", "-w", "--stdin"], content);
    const tree = git(work, ["mktree"], `100644 blob ${blob}\t${name}\n`);
    return { blob, sha: git(work, ["commit-tree", tree, "-m", name, ...(parent ? ["-p", parent] : [])]) };
  };
  const gitDir = join(work, ".git");
  const push = (sha, ref) => spawnSync("git", ["push", "origin", `${sha}:refs/heads/${ref}`], { cwd: work, encoding: "utf8" });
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

test("en un clon sin listas (posterior a la reescritura) no bloquea", () => {
  const r = repo();
  try {
    const c = r.commit("d.txt", "clon nuevo\n");
    const out = r.push(c.sha, "clon");
    assert.equal(out.status, 0, out.stderr);
  } finally { rmSync(r.dir, { recursive: true, force: true }); }
});

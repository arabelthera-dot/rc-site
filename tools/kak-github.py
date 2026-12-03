#!/usr/bin/env python3
# «Проверить как GitHub» (Р1006 п.1): до push гоняет у себя те же шаги, что проверки заявки на GitHub.
# Шаги берутся из .github/workflows/proverka.yml (задача bez-sborki) в момент запуска — копии списка нет,
# правка проверок на GitHub сразу меняет и эту команду. Плюс pre-commit по изменённым относительно main файлам.
# Как в мире: локальный прогон того же CI до отправки — shift-left (pre-commit, https://pre-commit.com/;
# nektos/act, https://github.com/nektos/act). act не берём: нужен docker, его на сервере нет.
# Запуск из копии сайта: python3 tools/kak-github.py [--zadacha bez-sborki] [--bez-pre-commit]
# Выход: 0 — всё зелёное, 1 — есть красные (список в конце). Пропущенные шаги названы — «зелено» за них не считается.
import argparse, os, shutil, subprocess, sys, time
import yaml

KOREN = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() or "."
os.chdir(KOREN)
ap = argparse.ArgumentParser()
ap.add_argument("--zadacha", action="append", help="задача из proverka.yml (по умолчанию bez-sborki)")
ap.add_argument("--bez-pre-commit", action="store_true")
a = ap.parse_args()

# в копии сайта (git worktree) node_modules нет — берём из основной папки, как npm ci на GitHub
if not os.path.isdir("node_modules"):
    glavnaya = os.path.expanduser("~/rc-site/node_modules")
    if os.path.isdir(glavnaya):
        os.symlink(glavnaya, "node_modules")
        print("node_modules — ссылка на ~/rc-site/node_modules")

wf = yaml.safe_load(open(".github/workflows/proverka.yml", encoding="utf-8"))
krasnye, propushcheno = [], []
for zad in a.zadacha or ["bez-sborki"]:
    for i, sh in enumerate(wf["jobs"][zad]["steps"]):
        kod = sh.get("run")
        if not kod:
            continue
        imya = sh.get("name") or kod.splitlines()[0]
        if kod.startswith("npm ci"):
            continue
        if kod.startswith("docker ") and not shutil.which("docker"):
            propushcheno.append(f"{imya} (нет docker; gitleaks идёт в pre-commit)")
            continue
        # venv на сервере не создаётся (нет ensurepip, без sudo) — те же пакеты берём из готового окружения агента
        agent_py = os.path.expanduser("~/.venvs/agent/bin/python")
        if "python3 -m venv /tmp/kd" in kod and os.path.exists(agent_py):
            kod = "\n".join(s for s in kod.splitlines() if "-m venv" not in s).replace("/tmp/kd/bin/python", agent_py)
        t = time.time()
        r = subprocess.run(["bash", "-eo", "pipefail", "-c", kod], timeout=60 * sh.get("timeout-minutes", 5) * 2)
        print(f"{'ЗЕЛЁНЫЙ' if r.returncode == 0 else 'КРАСНЫЙ'} {zad}: {imya} ({time.time() - t:.0f} с)", flush=True)
        if r.returncode:
            krasnye.append(f"{zad}: {imya}")

if not a.bez_pre_commit:
    pc = shutil.which("pre-commit") or os.path.expanduser("~/.venvs/agent/bin/pre-commit")
    if os.path.exists(pc):
        subprocess.run(["git", "fetch", "-q", "origin", "main"])
        r = subprocess.run([pc, "run", "--from-ref", "origin/main", "--to-ref", "HEAD"])
        print(f"{'ЗЕЛЁНЫЙ' if r.returncode == 0 else 'КРАСНЫЙ'} pre-commit", flush=True)
        if r.returncode:
            krasnye.append("pre-commit")
    else:
        propushcheno.append("pre-commit (не установлен)")

print("\nИТОГ kak-github:", "всё зелёное" if not krasnye else f"красных {len(krasnye)}")
for k in krasnye:
    print("  КРАСНЫЙ", k)
for p in propushcheno:
    print("  ПРОПУЩЕН", p)
sys.exit(1 if krasnye else 0)

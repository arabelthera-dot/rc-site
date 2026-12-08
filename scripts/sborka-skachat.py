#!/usr/bin/env python3
"""Закачка артефакта сборки этого прогона в несколько потоков по частям (п.89, Р1129).

actions/download-artifact качает одним потоком: сборка ~870 МБ шла 128–150 с на каждой из
задач zerkalo, paket, ves (прогоны 48130990313, 48125295641), а один поток с сервера выкладки
даёт ~6 МБ/с. Хранилище артефактов отдаёт части по заголовку Range — качаем N частей сразу и
пишем каждую на её место в файле (так делают aria2c -x и curl --parallel с -r).

Как в мире: https://docs.github.com/en/rest/actions/artifacts#download-an-artifact (ссылка-переадресация
на хранилище), https://learn.microsoft.com/en-us/rest/api/storageservices/specifying-the-range-header-for-blob-service-operations

Запуск: sborka-skachat.py <папка> [имя=github-pages]; нужны GH_TOKEN (права actions: read),
GITHUB_REPOSITORY, GITHUB_RUN_ID. Код не 0 — задача берёт обычный download-artifact.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

API = os.environ.get("GITHUB_API_URL", "https://api.github.com")
POTOKOV = int(os.environ.get("SBORKA_POTOKOV", "8"))
POPYTOK = 3


class BezPereadresacii(urllib.request.HTTPRedirectHandler):
    # Ссылку на хранилище берём сами: urllib понёс бы туда и заголовок Authorization.
    def redirect_request(self, *a, **k):
        return None


def api(put, token):
    zapros = urllib.request.Request(f"{API}{put}", headers={
        "Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    return urllib.request.build_opener(BezPereadresacii).open(zapros, timeout=60)


def ssylka_i_razmer(repo, run_id, imya, token):
    with api(f"/repos/{repo}/actions/runs/{run_id}/artifacts?name={imya}", token) as o:
        spisok = json.load(o)["artifacts"]
    if not spisok:
        raise RuntimeError(f"артефакта {imya} нет в прогоне {run_id}")
    a = spisok[0]
    try:
        api(f"/repos/{repo}/actions/artifacts/{a['id']}/zip", token)
        raise RuntimeError("нет переадресации на хранилище")
    except urllib.error.HTTPError as e:
        if e.code != 302:
            raise
        return e.headers["Location"], a["size_in_bytes"]


def chast(url, fd, nachalo, konec):
    for popytka in range(1, POPYTOK + 1):
        try:
            z = urllib.request.Request(url, headers={"Range": f"bytes={nachalo}-{konec}"})
            with urllib.request.urlopen(z, timeout=120) as o:
                if o.status != 206:
                    raise RuntimeError(f"хранилище не отдало часть (код {o.status})")
                mesto = nachalo
                while True:
                    kusok = o.read(1 << 20)
                    if not kusok:
                        break
                    os.pwrite(fd, kusok, mesto)
                    mesto += len(kusok)
            if mesto != konec + 1:
                raise RuntimeError(f"часть {nachalo}-{konec} оборвалась на {mesto}")
            return
        except Exception as e:  # повтор части, а не всей закачки
            if popytka == POPYTOK:
                raise
            print(f"часть {nachalo}-{konec}: {e} — повтор {popytka + 1}", file=sys.stderr)
            time.sleep(2 * popytka)


def chasti(razmer, n):
    shag = -(-razmer // n)
    return [(i, min(i + shag, razmer) - 1) for i in range(0, razmer, shag)]


def main():
    kuda = sys.argv[1]
    imya = sys.argv[2] if len(sys.argv) > 2 else "github-pages"
    token = os.environ.get("GH_TOKEN") or os.environ["GITHUB_TOKEN"]
    start = time.time()
    url, razmer = ssylka_i_razmer(os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_RUN_ID"], imya, token)
    os.makedirs(kuda, exist_ok=True)
    arhiv = os.path.join(kuda, ".artefakt.zip")
    fd = os.open(arhiv, os.O_RDWR | os.O_CREAT | os.O_TRUNC, 0o644)
    try:
        os.ftruncate(fd, razmer)
        with ThreadPoolExecutor(POTOKOV) as pul:
            for f in [pul.submit(chast, url, fd, a, b) for a, b in chasti(razmer, POTOKOV)]:
                f.result()
    finally:
        os.close(fd)
    with zipfile.ZipFile(arhiv) as z:
        z.extractall(kuda)  # zip проверяет CRC каждого файла при распаковке
    os.remove(arhiv)
    sek = time.time() - start
    print(f"{imya}: {razmer / 1e6:.0f} МБ за {sek:.0f} с, {POTOKOV} потоков")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Недокачанное не оставляем: запасной download-artifact кладёт сборку в ту же папку.
        for f in (".artefakt.zip", "artifact.tar"):
            try:
                os.remove(os.path.join(sys.argv[1], f))
            except OSError:
                pass
        print(f"::warning::быстрая закачка сборки не вышла: {e}")
        sys.exit(1)

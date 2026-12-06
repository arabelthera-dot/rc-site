// Вызов переводчика NLLB-200 (scripts/perevod-nllb.py) — одно место для perevod-dnya, subtitry-perevod, rossiya-i-vy, stranica-404.
// Р1032 п.7: у переводчика сторож — нет вывода 5 минут (NLLB_STOROZH, с) — он сам снимается с кодом 75; тогда перевод
// пускается заново один раз, второй сбой — ошибка прогона. Зависание стоит 5 минут, а не 150 (таймаут задания perevod.yml).
// Как в мире — сторож с перезапуском, systemd WatchdogSec + Restart=on-watchdog
// (https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html#WatchdogSec=).
import { execFileSync } from 'node:child_process';

export const SBOY_STOROZHA = 75;
const POPYTOK = 2;

// zadachi: [{ code, teksty, s? }] → { <code>: [...] } в том же порядке
export function nllb(zadachi, skript = 'scripts/perevod-nllb.py') {
  for (let popytka = 1; ; popytka++) {
    try {
      return JSON.parse(execFileSync('python3', [skript], { input: JSON.stringify({ zadachi }), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] }).toString());
    } catch (e) {
      if (e.status !== SBOY_STOROZHA || popytka >= POPYTOK) throw e;
      console.error(`nllb: сторож снял перевод (попытка ${popytka} из ${POPYTOK}) — пускаю заново`);
    }
  }
}

// Вызов переводчика NLLB-200 (scripts/perevod-nllb.py) — одно место для perevod-dnya, subtitry-perevod, rossiya-i-vy, stranica-404.
// Р1032 п.7: у переводчика сторож — нет вывода 5 минут (NLLB_STOROZH, с) — он сам снимается с кодом 75; тогда перевод
// пускается заново один раз, второй сбой — ошибка прогона. Зависание стоит 5 минут, а не 150 (таймаут задания perevod.yml).
// Как в мире — сторож с перезапуском, systemd WatchdogSec + Restart=on-watchdog
// (https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html#WatchdogSec=).
// О2 п.4 (r1144-p4, 08.12.2026): на своём сервере группа uz,az,kk с пачкой 1024 токена гибла от SIGKILL (нехватка памяти):
// прогоны 48014399452 (1 раз) и 48034154276 (3 раза) — язык молча выпадал, день снова вставал в долг «нет языков»
// и занимал место в каждом следующем прогоне. Теперь при SIGKILL перевод пускается заново с пачкой вдвое меньше,
// до NLLB_PACHKA_MIN (256, как у облачных групп). Как в мире — повтор с уменьшенной пачкой при нехватке памяти,
// Hugging Face Accelerate find_executable_batch_size (https://huggingface.co/docs/accelerate/usage_guides/memory).
// Откат — убрать ветку SIGKILL ниже.
import { execFileSync } from 'node:child_process';

export const SBOY_STOROZHA = 75;
const POPYTOK = 2;
const PACHKA_MIN = Number(process.env.NLLB_PACHKA_MIN) || 256;

// zadachi: [{ code, teksty, s? }] → { <code>: [...] } в том же порядке
export function nllb(zadachi, skript = 'scripts/perevod-nllb.py') {
  let pachka = Number(process.env.NLLB_PACHKA) || 1024;
  for (let popytka = 1; ; popytka++) {
    try {
      return JSON.parse(execFileSync('python3', [skript], { input: JSON.stringify({ zadachi }), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'],
        env: { ...process.env, NLLB_PACHKA: String(pachka) } }).toString());
    } catch (e) {
      if (e.signal === 'SIGKILL' && pachka > PACHKA_MIN) {
        pachka = Math.max(PACHKA_MIN, Math.floor(pachka / 2));
        console.error(`nllb: перевод убит (SIGKILL, нехватка памяти) — пускаю заново с пачкой ${pachka} токенов`);
        popytka--;
        continue;
      }
      if (e.status !== SBOY_STOROZHA || popytka >= POPYTOK) throw e;
      console.error(`nllb: сторож снял перевод (попытка ${popytka} из ${POPYTOK}) — пускаю заново`);
    }
  }
}

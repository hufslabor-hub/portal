import 'server-only';
import { unstable_cache } from 'next/cache';

export type SheetMember = { name: string; dept: string; status: string };

// 구글 스프레드시트(조합원 전체 시트)를 읽는 Apps Script 웹 앱에서 이름·소속만 받아옴.
async function fetchMembers(): Promise<SheetMember[]> {
  const url = process.env.MEMBERS_API_URL, key = process.env.MEMBERS_API_KEY;
  if (!url || !key) throw new Error('not-configured');
  const r = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j.members)) throw new Error(String(j.error ?? 'bad-response'));
  return (j.members as { name?: unknown; dept?: unknown; status?: unknown }[])
    .map((m) => ({ name: String(m.name ?? '').trim().slice(0, 40), dept: String(m.dept ?? '').trim().slice(0, 80), status: String(m.status ?? '').trim().slice(0, 40) }))
    .filter((m) => m.name)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

// 최대 1분 이내의 명단을 보여 줌(실패한 응답은 저장하지 않음).
// 예전에는 '5분 지나면 이전 명단을 먼저 보여 주고 뒤에서 새로 받는' 방식이라, 시트에 새로 넣은 조합원이 첫 화면에는 안 보이고
// 두 번째 요청(검색 등)부터 보였음. 1분마다 캐시 이름을 바꿔서, 새 구간의 첫 요청이 오래된 명단 대신 새 명단을 기다려 받도록 함.
const cachedFetch = unstable_cache(async (_minute: number) => fetchMembers(), ['sheet-members', 'v3'], { revalidate: 3600, tags: ['sheet-members'] });
export const getSheetMembers = () => cachedFetch(Math.floor(Date.now() / 60_000));

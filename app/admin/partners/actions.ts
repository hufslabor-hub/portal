'use server';
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from '@/lib/firebase';
import { requireAdmin } from '@/lib/auth';
import { loadAllPartners } from '@/lib/partners';

const t = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const ID = /^[A-Za-z0-9]{10,40}$/;
const col = () => db().collection('partners');

// 오류가 나도 빈 오류 화면 대신 화면 위에 이유를 보여 줌(권한 확인은 호출 전에 끝냄)
async function run(fn: () => Promise<void>, back = '/admin/partners'): Promise<never> {
  let err = '';
  try { await fn(); } catch (e) { err = e instanceof Error ? e.message : '저장하지 못했습니다.'; }
  if (!err) { revalidateTag('partners'); revalidatePath('/collab'); }
  redirect(err ? `${back}?err=${encodeURIComponent(err)}` : '/admin/partners?ok=1');
}

export async function savePartner(fd: FormData) {
  await requireAdmin();
  const id = t(fd, 'id', 40);
  await run(async () => {
    const name = t(fd, 'name', 80);
    if (!name) throw new Error('업체 이름을 입력하세요.');
    const link = t(fd, 'link', 300), endDate = t(fd, 'endDate', 10);
    if (link && !/^https:\/\/[^\s"'<>]+$/.test(link)) throw new Error('링크는 https:// 로 시작해야 합니다.');
    if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error('종료일 형식이 올바르지 않습니다.');
    const data = {
      name, category: t(fd, 'category', 40) || '기타',
      benefits: t(fd, 'benefits', 4000).split('\n').map((x) => x.replace(/^[•·\-*]\s*/, '').trim()).filter(Boolean).slice(0, 12).map((x) => x.slice(0, 300)),
      period: t(fd, 'period', 100), endDate, how: t(fd, 'how', 600), address: t(fd, 'address', 200), phone: t(fd, 'phone', 60), link,
      hidden: fd.get('hidden') === 'on', updatedAt: Timestamp.now(),
    };
    if (id === 'new') {
      const all = await loadAllPartners();
      await col().doc().set({ ...data, order: (all.at(-1)?.order ?? 0) + 1, createdAt: Timestamp.now() });
    } else {
      if (!ID.test(id)) throw new Error('잘못된 요청입니다.');
      await col().doc(id).update(data);
    }
  }, id === 'new' ? '/admin/partners/new' : `/admin/partners/${id}`);
}

export async function togglePartner(fd: FormData) {
  await requireAdmin();
  const id = t(fd, 'id', 40);
  await run(async () => {
    if (!ID.test(id)) throw new Error('잘못된 요청입니다.');
    const d = await col().doc(id).get();
    if (d.exists) await d.ref.update({ hidden: d.data()!.hidden !== true, updatedAt: Timestamp.now() });
  });
}

export async function movePartner(fd: FormData) {
  await requireAdmin();
  const id = t(fd, 'id', 40), dir = fd.get('dir') === 'up' ? -1 : 1;
  await run(async () => {
    const all = await loadAllPartners();
    const i = all.findIndex((p) => p.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= all.length) return;
    // 순서 번호가 같아도 확실히 바뀌도록 전체를 1,2,3… 로 다시 매긴 뒤 두 칸을 맞바꿈
    const ids = all.map((p) => p.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const batch = db().batch();
    ids.forEach((pid, n) => batch.update(col().doc(pid), { order: n + 1 }));
    await batch.commit();
  });
}

export async function deletePartner(fd: FormData) {
  await requireAdmin();
  const id = t(fd, 'id', 40);
  await run(async () => { if (ID.test(id)) await col().doc(id).delete(); });
}

export async function savePartnerNote(fd: FormData) {
  await requireAdmin();
  await run(async () => { await db().collection('partners_meta').doc('main').set({ note: t(fd, 'note', 600) }, { merge: true }); });
}

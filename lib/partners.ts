import 'server-only';
import { unstable_cache } from 'next/cache';
import { db } from './firebase';

export type Partner = {
  id: string; name: string; category: string; benefits: string[]; period: string; endDate: string;
  how: string; address: string; phone: string; link: string; hidden: boolean; order: number;
};

/** 분류는 "의료/정형외과" 처럼 적으면 앞부분(의료)이 큰 분류, 뒷부분(정형외과)이 세부 분류 */
export const groupOf = (c: string) => c.split('/')[0].trim() || '기타';
export const subOf = (c: string) => c.split('/').slice(1).join('/').trim();
export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
/** 종료일이 지났으면 만료(회원 화면에서는 자동으로 숨김) */
export const isExpired = (p: { endDate: string }) => !!p.endDate && p.endDate < kstToday();

function fromDoc(d: FirebaseFirestore.DocumentSnapshot): Partner {
  const v = d.data()!;
  return {
    id: d.id, name: String(v.name ?? ''), category: String(v.category ?? '기타'),
    benefits: Array.isArray(v.benefits) ? v.benefits.map(String) : [], period: String(v.period ?? ''), endDate: String(v.endDate ?? ''),
    how: String(v.how ?? ''), address: String(v.address ?? ''), phone: String(v.phone ?? ''), link: String(v.link ?? ''),
    hidden: v.hidden === true, order: typeof v.order === 'number' ? v.order : 0,
  };
}

/** 관리자용: 숨김·만료 포함 전체 */
export async function loadAllPartners(): Promise<Partner[]> {
  const s = await db().collection('partners').orderBy('order').get();
  return s.docs.map(fromDoc);
}
export async function loadPartner(id: string): Promise<Partner | null> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return null;
  const d = await db().collection('partners').doc(id).get();
  return d.exists ? fromDoc(d) : null;
}
/** 회원 화면용(숨김 제외). 5분 캐시, 관리자가 저장·삭제하면 즉시 갱신 */
export const getVisiblePartners = unstable_cache(async () => (await loadAllPartners()).filter((p) => !p.hidden), ['partners-visible'], { revalidate: 300, tags: ['partners'] });

export async function loadPartnerNote(): Promise<string> {
  const d = await db().collection('partners_meta').doc('main').get();
  return d.exists ? String(d.data()!.note ?? '') : '';
}
export const getPartnerNote = unstable_cache(loadPartnerNote, ['partners-note'], { revalidate: 300, tags: ['partners'] });

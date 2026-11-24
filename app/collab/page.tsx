import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { getPartnerNote, getVisiblePartners, groupOf, isExpired, subOf } from '@/lib/partners';
import styles from './collab.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '제휴현황' };

// 전화번호 글에서 첫 번호만 뽑아 전화 걸기 링크로
const telOf = (s: string) => (/\+?\d[\d-]{6,}/.exec(s)?.[0] ?? '').replace(/[^\d+]/g, '');

export default async function Collab({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const s = await requireSession('/collab');   // 담당자 연락처가 있어 항상 로그인한 조합원만
  const admin = s.role === 'admin';
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 40), query = q.toLowerCase();
  const [all, note] = await Promise.all([getVisiblePartners(), getPartnerNote()]);
  const list = all.filter((p) => !isExpired(p));                 // 종료일이 지난 업체는 자동으로 숨김
  const groups = [...new Set(list.map((p) => groupOf(p.category)))];
  const cat = sp.cat && groups.includes(sp.cat) ? sp.cat : '';
  const shown = list.filter((p) => (!cat || groupOf(p.category) === cat)
    && (!query || [p.name, p.category, p.benefits.join(' '), p.how, p.address, p.period].join(' ').toLowerCase().includes(query)));
  const href = (c: string) => { const u = new URLSearchParams(); if (q) u.set('q', q); if (c) u.set('cat', c); const t = u.toString(); return t ? `/collab?${t}` : '/collab'; };

  return (
    <main><div className="wrap">
      <div className="bar"><h1 className="pt">제휴현황</h1>{admin && <Link className="btn sm" href="/admin/partners">제휴 업체 관리</Link>}</div>
      {note && <p className={styles.note}>{note}</p>}
      <form className={`search ${styles.search}`} role="search">
        <input name="q" defaultValue={q} maxLength={40} placeholder="업체 이름·혜택 검색" aria-label="검색어" />
        {cat && <input type="hidden" name="cat" value={cat} />}
        <button className="btn sm">검색</button>
      </form>
      <div className={styles.chips}>
        <Link href={href('')} className={!cat ? styles.on : ''}>전체 {list.length}</Link>
        {groups.map((g) => <Link key={g} href={href(g)} className={cat === g ? styles.on : ''}>{g} {list.filter((p) => groupOf(p.category) === g).length}</Link>)}
      </div>
      <ul className={styles.grid}>
        {shown.map((p) => {
          const tel = telOf(p.phone);
          return (
            <li key={p.id} className={styles.card}>
              <div className={styles.head}>
                <span className={styles.cat}>{groupOf(p.category)}{subOf(p.category) ? ` · ${subOf(p.category)}` : ''}</span>
                {p.period && <span className={p.period.includes('상시') ? styles.always : styles.dated}>{p.period}</span>}
              </div>
              <h2 className={styles.name}>{p.name}</h2>
              {p.benefits.length > 0 && <ul className={styles.benefits}>{p.benefits.map((b, i) => <li key={i}>{b}</li>)}</ul>}
              {p.how && <p className={styles.how}><b>이용 방법</b> {p.how}</p>}
              <div className={styles.contact}>
                {p.address && <span>📍 {p.address}</span>}
                {p.phone && (tel ? <a href={`tel:${tel}`}>📞 {p.phone}</a> : <span>📞 {p.phone}</span>)}
                {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer">🔗 신청·안내 페이지</a>}
              </div>
              {admin && <Link className={styles.edit} href={`/admin/partners/${p.id}`}>수정</Link>}
            </li>
          );
        })}
        {!shown.length && <li className="meta">{all.length ? '검색 결과가 없습니다.' : '등록된 제휴 업체가 없습니다.'}</li>}
      </ul>
    </div></main>
  );
}

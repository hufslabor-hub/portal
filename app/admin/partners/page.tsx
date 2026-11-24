import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { groupOf, isExpired, loadAllPartners, loadPartnerNote, subOf } from '@/lib/partners';
import { movePartner, savePartnerNote, togglePartner } from './actions';
import styles from './partners.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '제휴 업체 관리' };

export default async function AdminPartners({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  await requireAdmin();
  const { err, ok } = await searchParams;
  const [list, note] = await Promise.all([loadAllPartners(), loadPartnerNote()]);
  return (
    <main><div className="wrap">
      <p><Link href="/admin">← 관리자</Link></p>
      <h1 className="pt">제휴 업체 관리</h1>
      {err && <p className="err" role="alert">저장하지 못했습니다: {err}</p>}
      {ok && <p className="ok" role="status">저장했습니다. 제휴현황에 바로 반영됩니다.</p>}
      <div className={styles.bar}>
        <Link className="btn" href="/admin/partners/new">+ 새 업체 추가</Link>
        <Link className="btn sm ghost" href="/collab">제휴현황 보기</Link>
      </div>

      <form action={savePartnerNote} className={styles.noteform}>
        <label htmlFor="note"><b>제휴현황 맨 위 안내 문구</b> <span className={styles.hint}>(비우면 표시하지 않음)</span></label>
        <textarea id="note" name="note" rows={2} maxLength={600} defaultValue={note} />
        <div><button className="btn sm">안내 문구 저장</button></div>
      </form>

      <p className="meta" style={{ whiteSpace: 'normal' }}>{list.length}곳 · 순서는 ↑↓로 바꿉니다. <b>숨기기</b>를 누르면 회원 화면에서 사라지고, <b>종료일</b>이 지난 업체는 자동으로 사라집니다.</p>
      <ul className={styles.list}>
        {list.map((p) => (
          <li key={p.id} className={`${styles.item}${p.hidden || isExpired(p) ? ` ${styles.off}` : ''}`}>
            <div>
              <div className={styles.name}>{p.name}</div>
              <div className={styles.tags}>
                <span className={styles.tag}>{groupOf(p.category)}{subOf(p.category) ? ` · ${subOf(p.category)}` : ''}</span>
                {p.period && <span className={styles.tag}>{p.period}</span>}
                {p.hidden && <span className={`${styles.tag} ${styles.warn}`}>숨김</span>}
                {isExpired(p) && <span className={`${styles.tag} ${styles.warn}`}>기간 종료</span>}
              </div>
            </div>
            <div className={styles.tools}>
              <Link className="btn sm" href={`/admin/partners/${p.id}`}>수정</Link>
              <form action={togglePartner}><input type="hidden" name="id" value={p.id} /><button className="btn sm ghost">{p.hidden ? '보이기' : '숨기기'}</button></form>
              {(['up', 'down'] as const).map((d) => (
                <form key={d} action={movePartner}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value={d} /><button className="btn sm ghost" aria-label={d === 'up' ? '위로' : '아래로'}>{d === 'up' ? '↑' : '↓'}</button></form>
              ))}
            </div>
          </li>
        ))}
        {!list.length && <li className="meta">아직 등록된 업체가 없습니다. 위의 ‘새 업체 추가’를 눌러 주세요.</li>}
      </ul>
    </div></main>
  );
}

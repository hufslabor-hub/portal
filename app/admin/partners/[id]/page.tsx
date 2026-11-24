import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { groupOf, loadAllPartners, loadPartner } from '@/lib/partners';
import { deletePartner, savePartner } from '../actions';
import styles from '../partners.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '제휴 업체 수정' };

export default async function EditPartner({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { err } = await searchParams;
  const isNew = id === 'new';
  const [p, all] = await Promise.all([isNew ? null : loadPartner(id), loadAllPartners()]);
  if (!isNew && !p) notFound();
  const groups = [...new Set(all.map((x) => groupOf(x.category)))];
  return (
    <main><div className="wrap">
      <p><Link href="/admin/partners">← 제휴 업체 목록</Link></p>
      <h1 className="pt">{isNew ? '새 업체 추가' : '업체 수정'}</h1>
      {err && <p className="err" role="alert">저장하지 못했습니다: {err}</p>}
      <form action={savePartner} className={styles.form}>
        <input type="hidden" name="id" value={id} />
        <label>업체 이름<input name="name" defaultValue={p?.name ?? ''} maxLength={80} required /></label>
        <label>분류 <span className={styles.hint}>예: 의료/치과 (앞부분이 큰 분류, 뒷부분은 세부 분류)</span>
          <input name="category" defaultValue={p?.category ?? ''} maxLength={40} list="groups" required />
        </label>
        <datalist id="groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        <label>혜택 내용 <span className={styles.hint}>한 줄에 하나씩</span>
          <textarea name="benefits" rows={5} defaultValue={(p?.benefits ?? []).join('\n')} />
        </label>
        <label>기간 표시 <span className={styles.hint}>예: 상시 제휴 / 2026.10.01 ~ 2026.12.31</span>
          <input name="period" defaultValue={p?.period ?? ''} maxLength={100} />
        </label>
        <label>종료일 <span className={styles.hint}>(선택) 이 날짜가 지나면 회원 화면에서 자동으로 사라집니다. 상시 제휴는 비워 두세요.</span>
          <input name="endDate" type="date" defaultValue={p?.endDate ?? ''} />
        </label>
        <label>이용 및 신청 방법<textarea name="how" rows={3} defaultValue={p?.how ?? ''} maxLength={600} /></label>
        <label>주소·위치<input name="address" defaultValue={p?.address ?? ''} maxLength={200} /></label>
        <label>전화번호<input name="phone" defaultValue={p?.phone ?? ''} maxLength={60} inputMode="tel" /></label>
        <label>신청·안내 링크 <span className={styles.hint}>(선택) https:// 로 시작</span>
          <input name="link" type="url" defaultValue={p?.link ?? ''} maxLength={300} placeholder="https://" />
        </label>
        <label className={styles.chk}><input type="checkbox" name="hidden" defaultChecked={p?.hidden === true} /> 숨김 (회원 화면에 보이지 않음)</label>
        <div><button className="btn">저장</button></div>
      </form>
      {!isNew && (
        <details className={styles.danger}>
          <summary>이 업체 삭제…</summary>
          <form action={deletePartner}><input type="hidden" name="id" value={id} /><p>삭제하면 복구할 수 없습니다. 잠시만 숨기려면 위의 ‘숨김’을 쓰세요.</p><button className="btn danger">정말 삭제</button></form>
        </details>
      )}
    </div></main>
  );
}

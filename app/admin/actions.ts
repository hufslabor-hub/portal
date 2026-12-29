'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { FieldValue } from 'firebase-admin/firestore';
import { del } from '@vercel/blob';
import { adminAuth, db } from '@/lib/firebase';
import { blobToken } from '@/lib/blob';
import { limit } from '@/lib/ratelimit';
import { setLock } from '@/lib/locks';
import { extOf } from '@/lib/upload-rules';
import { requireAdmin, SESSION, SESSION_SEC } from '@/lib/auth';
import { CATEGORIES, isCat } from '@/lib/content';

export async function login(_prev: string | null, fd: FormData): Promise<string | null> {
  const email = String(fd.get('email') ?? '').slice(0, 200);
  const password = String(fd.get('password') ?? '').slice(0, 200);
  if (!(await limit('login', email.toLowerCase(), 10, 900))) return '시도가 너무 많습니다. 15분 뒤에 다시 시도해 주세요.';
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_WEB_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!r.ok) return '이메일 또는 비밀번호가 올바르지 않습니다.';
  const { idToken } = await r.json();
  const dec = await adminAuth().verifyIdToken(idToken);
  if (dec.admin !== true) return '관리자 권한이 없는 계정입니다.';
  const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: SESSION_SEC * 1000 });
  (await cookies()).set(SESSION, cookie, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: SESSION_SEC });
  redirect('/admin');
}

export async function logout() {
  (await cookies()).delete(SESSION);
  redirect('/admin/login');
}

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);

/** 첨부 목록 읽기. 권장 형식은 '이름 | https://주소 | 용량(바이트, 선택)'이지만, 주소만 붙여 넣거나 '이름 https://주소'로 써도 됨.
 *  주소(https://)를 찾지 못한 줄은 저장하지 않고 skipped 로 돌려줌(오류 화면 대신 안내). */
function parseFiles(raw: string) {
  const files: { name: string; url: string; size?: number }[] = [];
  const skipped: string[] = [];
  for (const l of raw.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10)) {
    const m = /https?:\/\/[^\s|]+/i.exec(l);
    const url = m ? m[0].replace(/[.,;]+$/, '') : '';
    if (!m || !url.startsWith('https://')) { skipped.push(l.slice(0, 60)); continue; }
    const before = l.slice(0, m.index).replace(/[|:\-–\s]+$/, '').trim();
    const size = /^\s*\|\s*(\d{1,9})\s*$/.exec(l.slice(m.index + m[0].length))?.[1];
    let name = before;
    if (!name) { try { name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''); } catch { name = ''; } }
    files.push({ name: (name || '첨부파일').slice(0, 100), url, ...(size ? { size: Number(size) } : {}) });
  }
  return { files, skipped };
}

export async function savePost(fd: FormData) {
  await requireAdmin();
  const id = text(fd, 'id', 40);
  const category = text(fd, 'category', 20), title = text(fd, 'title', 200);
  // 입력 실수는 오류 화면(Application error) 대신 글 쓰기 화면 위에 안내로 보여 줌
  if (!isCat(category)) redirect(`/admin/post/${id}?err=${encodeURIComponent('카테고리가 올바르지 않습니다.')}`);
  if (!title) redirect(`/admin/post/${id}?err=${encodeURIComponent('제목을 입력하세요.')}`);
  if (id !== 'new' && !ID.test(id)) throw new Error('잘못된 요청');
  const { files, skipped } = parseFiles(text(fd, 'files', 4000));
  const data = { title, category, body: text(fd, 'body', 100000), files, published: fd.get('published') === 'on', updatedAt: FieldValue.serverTimestamp() };
  const col = db().collection('posts');
  let savedId = id;
  if (id === 'new') { const ref = col.doc(); savedId = ref.id; await ref.set({ ...data, createdAt: FieldValue.serverTimestamp() }); }
  else await col.doc(id).set(data, { merge: true });
  revalidatePath('/', 'layout');
  revalidateTag('posts');
  // 저장은 끝났지만 주소를 못 찾은 첨부 줄이 있으면, 글 수정 화면으로 돌아가 이유를 알려 줌(글 내용은 그대로 저장됨)
  if (skipped.length) redirect(`/admin/post/${savedId}?warn=${encodeURIComponent(`글은 저장했습니다. 다만 다음 첨부 줄은 주소(https://)를 찾지 못해 넣지 않았습니다: ${skipped.join(' / ')}`)}`);
  redirect('/admin');
}

export async function deletePost(fd: FormData) {
  await requireAdmin();
  const id = text(fd, 'id', 40);
  if (!ID.test(id)) throw new Error('잘못된 요청');
  await db().collection('posts').doc(id).delete();
  revalidatePath('/', 'layout');
  revalidateTag('posts');
  redirect('/admin');
}

export async function savePage(fd: FormData) {
  await requireAdmin();
  const slug = text(fd, 'slug', 40);
  if (!ID.test(slug)) throw new Error('잘못된 요청');
  await db().collection('pages').doc(slug).set({ title: text(fd, 'title', 200), body: text(fd, 'body', 200000), hub: fd.get('hub') === 'on', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await setLock(`/page/${slug}`, fd.get('membersOnly') === 'on');
  revalidatePath('/', 'layout');
  revalidateTag('menu');
  redirect('/admin');
}

// ── 조합원 승인/해제/삭제 ──
export async function setMember(fd: FormData) {
  await requireAdmin();
  const uid = text(fd, 'uid', 128), on = fd.get('on') === '1';
  const u = await adminAuth().getUser(uid);
  if (u.customClaims?.admin) throw new Error('관리자 계정은 여기서 바꿀 수 없습니다.');
  await adminAuth().setCustomUserClaims(uid, { ...(u.customClaims ?? {}), member: on });
  if (!on) await adminAuth().revokeRefreshTokens(uid); // 이미 로그인한 세션도 즉시 무효화
  revalidatePath('/admin/members');
}

export async function deleteUser(fd: FormData) {
  await requireAdmin();
  const uid = text(fd, 'uid', 128);
  const u = await adminAuth().getUser(uid);
  if (u.customClaims?.admin) throw new Error('관리자 계정은 삭제할 수 없습니다.');
  await adminAuth().deleteUser(uid);
  revalidatePath('/admin/members');
}

// ── 업로드된 파일 검사: 앞 16바이트(파일 시그니처)가 확장자와 맞지 않으면 즉시 삭제 ──
const starts = (b: Uint8Array, sig: number[]) => sig.every((v, i) => b[i] === v);
function signatureOk(ext: string, b: Uint8Array) {
  switch (ext) {
    case 'pdf': return starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case 'png': return starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'jpg': case 'jpeg': return starts(b, [0xff, 0xd8, 0xff]);
    case 'gif': return starts(b, [0x47, 0x49, 0x46, 0x38]);
    case 'webp': return starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b.slice(8), [0x57, 0x45, 0x42, 0x50]);
    case 'docx': case 'xlsx': case 'pptx': case 'hwpx': return starts(b, [0x50, 0x4b, 0x03, 0x04]);
    case 'hwp': return starts(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) || starts(b, [0x48, 0x57, 0x50, 0x20]);
    default: return false;
  }
}

export async function verifyUpload(url: string): Promise<boolean> {
  await requireAdmin();
  let u: URL;
  try { u = new URL(url); } catch { throw new Error('잘못된 주소입니다.'); }
  // 우리 Blob 저장소의 uploads/ 경로만 검사(임의 주소 요청 방지)
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.blob.vercel-storage.com') || !u.pathname.startsWith('/uploads/')) throw new Error('잘못된 주소입니다.');
  const res = await fetch(url, { headers: { Range: 'bytes=0-15' } });
  const head = new Uint8Array(await res.arrayBuffer()).slice(0, 16);
  if (!res.ok || !signatureOk(extOf(u.pathname), head)) {
    const token = blobToken();
    await del(url, token ? { token } : undefined).catch(() => {});
    throw new Error('파일 내용이 확장자와 맞지 않아 삭제했습니다.');
  }
  return true;
}

export async function gotoPage(fd: FormData) {
  await requireAdmin();
  const slug = text(fd, 'slug', 40);
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) throw new Error('주소는 영문 소문자, 숫자, -만 쓸 수 있습니다.');
  redirect(`/admin/page/${slug}`);
}

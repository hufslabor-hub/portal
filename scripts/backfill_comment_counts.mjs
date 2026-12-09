// 이미 달린 댓글을 세어서 각 글의 댓글 수(commentCount)를 맞춥니다. (여러 번 실행해도 안전)
// 이 기능을 배포한 뒤 한 번 실행하세요. 이후에는 댓글을 달거나 지울 때 자동으로 갱신됩니다.
// 사용: node --env-file=.env.local scripts/backfill_comment_counts.mjs
import { createHash } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp({ credential: cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') }) });
const db = getFirestore();
// lib/comments.ts 의 itemsRef('post', 글 번호) 와 같은 저장 위치
const itemsOf = (postId) => db.collection('post_comments').doc(createHash('sha256').update(`post|${postId}`).digest('hex').slice(0, 40)).collection('items');

const posts = await db.collection('posts').get();
let changed = 0, withComments = 0;
for (const d of posts.docs) {
  const n = (await itemsOf(d.id).count().get()).data().count;
  if (n > 0) withComments++;
  if ((d.data().commentCount ?? 0) !== n) { await d.ref.update({ commentCount: n }); changed++; }
}
console.log(`글 ${posts.size}개 확인: 댓글이 있는 글 ${withComments}개, 댓글 수를 새로 맞춘 글 ${changed}개`);

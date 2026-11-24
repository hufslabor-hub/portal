// 구글 문서에 있던 제휴 업체 15곳을 처음 한 번 등록합니다.
// 사용: node --env-file=.env.local scripts/seed_partners.mjs            (이미 등록된 업체가 있으면 멈춤)
//       node --env-file=.env.local scripts/seed_partners.mjs --replace  (기존 업체를 모두 지우고 다시 등록)
import { cert, initializeApp } from 'firebase-admin/app';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';

initializeApp({ credential: cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') }) });
const db = getFirestore();

const 직원증 = '진료 시 사원증 또는 재직증명서 제출';
const P = (category, name, benefits, period, how, o = {}) => ({ category, name, benefits, period, how, endDate: '', address: '', phone: '', link: '', ...o });
const partners = [
  P('의료/정형외과', '외대이문바른정형외과', ['비급여 치료비 30% 할인', '통증 주사 치료 시 비타민 주사 무료 제공', '해당 부위 무료 초음파 검사 지원 (1회)'], '상시 제휴', '내원 시 한국외대 교직원 모바일 ID(앱) 제시', { address: '외대앞역 맥도날드 맞은편', phone: '02-6673-7773' }),
  P('의료/안과', '압구정 S&B안과', ['시력교정술(스마일프로/라식/라섹) 및 노안·백내장 수술 제휴 할인', '74가지 정밀검사 무료 및 자가혈청/수술 지원 혜택'], '~ 2027.02.27까지', '전용 신청 페이지 또는 담당자(반명성 팀장) 사전 예약', { endDate: '2027-02-27', phone: '010-2449-1651', link: 'https://snbeye.com/landingvippage' }),
  P('의료/안과', 'BGN밝은눈안과', ['70여 가지 정밀검사/진료 무료 (라식, 라섹 및 종합검진)', '시력교정 수술비 최대 49% 할인 (라식, 라섹, 노안)', '재교정 및 안과 검진 지원 (대상: 교직원 및 가족)'], '상시 제휴', '사전 예약 시 외대 교직원/가족임을 전달', { address: '잠실 롯데월드타워 11층 / 부산 가야대로 729' }),
  P('의료/피부', '서울아트피부과', ['교직원 및 직계가족 의료비 20% 할인 (병원 내 이벤트 중복 불가)'], '상시 제휴', '진료 시 사원증/재직증명서(가족증명서) 제출', { address: '동대문구 휘경로 6 4층' }),
  P('의료/피부', '미체로피부과', ['교직원 진료비 15% 할인 (비정규직 포함)'], '상시 제휴', 직원증, { address: '동대문구 휘경로 6 4층' }),
  P('의료/치과', '에이블치과', ['교직원 진료비 15% 할인'], '상시 제휴', 직원증, { address: '동대문구 휘경로 6 5층' }),
  P('의료/치과', '이데아치과', ['교직원 진료비 15% 할인 (비정규직 포함)'], '상시 제휴', 직원증, { address: '동대문구 휘경로 13 더305빌딩 6~7층' }),
  P('의료/치과', '일등치과', ['인비절라인(교정) 600만 원 ➡️ 500만 원 할인 (월비 3만 원, 고정장치 별도)'], '상시 제휴', '방문/예약 시 교직원 혜택 적용 문의', { address: '중랑구 면목로 320 1층' }),
  P('의료/검진', '하나로 의료재단', ['정밀종합건강검진 30만 / 40만 / 50만 원 특가 제공 (교직원 본인, 가족, 지인 전체)', '만 44세 미만 대상 유리한 플랜 제공'], '상시 제휴', "대표콜센터 전화 예약 시 '한국외국어대학교(노동조합)' 관계자로 예약", { address: '종로센터 / 강남센터', phone: '02-590-1111' }),
  P('숙박/휴양', '호텔 라마다 속초', ['4분기 객실 프로모션 할인가 적용', '선착순 1일 5실 한정 객실 무료 업그레이드', '주중 투숙 시 5층 씨가든 라운지 커피(아메리카노) 2인 무료', '조식 사전 추가 할인'], '2026.10.01 ~ 2026.12.31 (시즌/분기별 변동)', '라마다속초 예약실로 "회사 제휴 프로모션 예약" 문의 후 체크인 시 사원증/명함 지참', { endDate: '2026-12-31', phone: '1577-0130' }),
  P('휘트니스', '빌리프짐(회기점)', ['휘트니스 센터 회원 가입 및 센터 이용 제휴 할인 혜택'], '상시 제휴 (2026.09 체결)', '담당자 문의 시 "회사 임직원 제휴 가입" 언급 및 사원증/명함 지참', { phone: '010-2343-9588' }),
  P('의류/쇼핑', 'JAJU (이문아이파크자이점)', ['5만 원 이상 구매 시 1만 원 할인', '소매가 기준, 할인 상품 중복 가능 (횟수 제한 없음)'], '2026.11.14 ~ 2026.12.13', '결제 시 학생증/사원증 제시 및 카카오톡 플러스 친구 가입', { endDate: '2026-12-13' }),
  P('헤어/뷰티', '준오헤어', ['교직원 시술비 25% 할인'], '상시 제휴', '시술 시 사원증 또는 재직증명서 제출', { address: '중랑구 면목로 320 1층 / 사이버외대점' }),
  P('가전/복지몰', '삼성전자 (패밀리 몰)', ['삼성 패밀리 몰 온라인 임직원 할인가 이용', '@hufs.ac.kr 및 산하 지식출판콘텐츠원(@hufspress.co.kr) 인증 가능'], '상시 제휴', '온라인몰 접속 후 이메일/인증코드 입력', { link: 'https://samsungebiz.com/welfare/familymall/' }),
  P('가전/복지몰', 'LG전자 복지몰', ['LG전자 복지몰 임직원 할인 혜택'], '상시 제휴', '복지몰 전용 페이지 접속 후 재직증명서 또는 이메일 인증', { link: 'https://lge.co.kr/employee-alliance/registration-info' }),
];

const col = db.collection('partners');
const existing = await col.get();
if (!existing.empty && !process.argv.includes('--replace')) {
  console.log(`이미 업체 ${existing.size}곳이 등록되어 있어 멈춥니다. 모두 지우고 다시 등록하려면 --replace 를 붙이세요.`);
  process.exit(0);
}
const batch = db.batch();
existing.docs.forEach((d) => batch.delete(d.ref));
partners.forEach((p, i) => batch.set(col.doc(), { ...p, hidden: false, order: i + 1, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }));
batch.set(db.collection('partners_meta').doc('main'), { note: '※ 프로모션 기간이 만료된 제휴는 제외되었습니다.' }, { merge: true });
await batch.commit();
console.log(`제휴 업체 ${partners.length}곳을 등록했습니다.`);

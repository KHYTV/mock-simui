// 지표 계산 시험: 손으로 계산한 값과 같은지 확인한다. 실행: node test-metrics.js
const M = require('./metrics.js');
let fail = 0;
function eq(name, got, want, tol) {
  tol = tol == null ? 1e-4 : tol;
  const ok = (typeof want === 'number') ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('실패', name, '기댓값', want, '계산값', got); } else console.log('통과', name, got);
}
// 사건 A: 실제 권고(2), 조항 제5조③·제48조, 교육생 5명
const A = { lv: 2, arts: ['a53', 'a48'], fac: ['f2'] };
const VA = [
  { lv: 2, arts: ['a53', 'a48'], fac: ['f2'] },
  { lv: 2, arts: ['a53'], fac: [] },
  { lv: 3, arts: ['a52'], fac: ['f2', 'f1'] },
  { lv: 0, arts: ['none'], fac: [] },
  { lv: 6, arts: ['a53', 'a52', 'a48'], fac: ['f2'] }];
const m = M.caseMetrics(VA, A);
eq('정확 일치율', m.exact, 0.4); eq('근접 일치율', m.near, 0.6); eq('구간 일치율', m.groupMatch, 0.4);
eq('평균 편차', m.bias, 0.6); eq('평균 절대 편차', m.mad, 1.4); eq('불일치 지수', m.gap, 1.4 / 6);
eq('극단 이탈률', m.far, 0.2); eq('실제 의결 위치', m.percentile, 0.4); eq('부호 검정 p (2:1)', m.signP, 1);
eq('평균', m.dist.mean, 2.6); eq('중앙값', m.dist.median, 2); eq('최빈값', m.dist.modes, [2]);
eq('합의도', m.dist.consensus, 0.514116, 1e-5); eq('서열 분산도', m.dist.leik, 1.4 / 3, 1e-9); eq('양끝 응답 비율', m.dist.ends, 0.4);
eq('조항 자카드', m.artJaccard, (1 + 0.5 + 0 + 0 + 2 / 3) / 5, 1e-9);
eq('고려 요소 자카드', m.facJaccard, (1 + 0 + 0.5 + 0 + 1) / 5, 1e-9);
eq('조항 재현 a53', m.artRecall.a53, 0.6); eq('조항 재현 a48', m.artRecall.a48, 0.4); eq('과잉 조항 수', m.artExtra, 0.4);
eq('사분면', m.quadrant, [0.4, 0.2, 0.2, 0.2]); eq('사건 유형', m.type.key, 'miss');
// 경계 사례
eq('전원 일치 합의도', M.distribution([3, 3, 3]).consensus, 1); eq('전원 일치 분산도', M.distribution([3, 3, 3]).leik, 0);
eq('양끝 반반 합의도', M.distribution([0, 6]).consensus, 0, 1e-12); eq('양끝 반반 분산도', M.distribution([0, 6]).leik, 1);
eq('부호 검정 9:1', M.signTest(9, 10), 22 / 1024, 1e-12);
eq('자카드 둘 다 빈 집합', M.jaccard(['none'], []), 1);
// 종합: 분모 후보 두 가지
const B = { lv: 3, arts: ['a52'], fac: [] }, VB = [{ lv: 3, arts: ['a52'], fac: [] }, { lv: 3, arts: ['a52'], fac: [] }];
const o = M.overall([{ votes: VA, actual: A, m }, { votes: VB, actual: B, m: M.caseMetrics(VB, B) }]);
eq('종합 정확 일치율(의결 기준)', o.exact.byVote, 4 / 7, 1e-9); eq('종합 정확 일치율(사건 평균)', o.exact.byCase, 0.7, 1e-9);
eq('종합 평균 절대 편차(의결 기준)', o.mad.byVote, 7 / 7, 1e-9); eq('종합 평균 절대 편차(사건 평균)', o.mad.byCase, 0.7, 1e-9);
console.log(fail ? `\n${fail}건 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);

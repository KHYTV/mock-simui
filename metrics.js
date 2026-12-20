// 모의심의 지표 계산. 관리자 콘솔(admin.html)과 시험 코드(test-metrics.js)가 함께 쓴다.
// 같은 입력이면 언제나 같은 값이 나오도록, 정의·분모·판정 기준을 모두 이 파일에 고정해 둔다.
//
// 입력
//   votes : [{lv: 0~6, arts: ['a53',...], fac: ['f2',...]}]  같은 참가자의 재의결은 마지막 것만 넣는다.
//   actual: {lv: 0~6, arts: [...], fac: [...]}            data.js 의 실제 의결
// 척도 : 0 문제없음, 1 의견제시, 2 권고, 3 주의, 4 경고, 5 관계자 징계, 6 과징금 (7단계, 단계 간격을 같게 본다)
// 구간 : 위반 아님(0), 행정지도(1~2), 법정제재(3~6)
(function (root) {
  var K = 7, R = K - 1;
  var GROUP = [0, 1, 1, 2, 2, 2, 2];
  var GROUP_NAME = ['위반 아님', '행정지도', '법정제재'];

  // 판정 기준(연구진 설정값). 바꾸면 콘솔 판정과 시험 기댓값이 함께 바뀐다.
  var CUT = {
    consensusHigh: 0.75,   // 합의도 이 값 이상: 높은 합의
    consensusLow: 0.5,     // 합의도 이 값 미만: 판단 분산
    gapSmall: 0.15,        // 불일치 지수 이 값 이하: 실제와 가까움 (7단계 기준 평균 0.9단계 이내)
    farSteps: 3,           // 실제 의결에서 이 단계 이상 떨어진 응답: 극단 이탈
    basisJaccard: 0.5      // 조항 자카드 이 값 이상: 근거(조항) 일치
  };

  function round(x, d) { if (x == null || !isFinite(x)) return null; var m = Math.pow(10, d == null ? 3 : d); return Math.round(x * m) / m; }
  function mean(a) { if (!a.length) return null; var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function uniq(a) { var o = {}, r = []; (a || []).forEach(function (x) { if (x && x !== 'none' && !o[x]) { o[x] = 1; r.push(x); } }); return r; }

  function jaccard(sel, act) {
    var S = uniq(sel), A = uniq(act);
    if (!S.length && !A.length) return 1;
    var inter = 0; S.forEach(function (x) { if (A.indexOf(x) >= 0) inter++; });
    return inter / (S.length + A.length - inter);
  }

  // 양측 정확 이항검정(부호 검정). k: 엄격 수, n: 엄격+관대 수(일치 제외), p = 0.5
  function signTest(k, n) {
    if (!n) return null;
    var lp = [], c = 0;
    // log C(n,i) 를 누적해 큰 n 에서도 넘치지 않게 계산
    var logC = 0, pk = 0, probs = [];
    for (var i = 0; i <= n; i++) {
      if (i > 0) logC += Math.log(n - i + 1) - Math.log(i);
      probs.push(Math.exp(logC + n * Math.log(0.5)));
    }
    pk = probs[k];
    var p = 0; for (var j = 0; j <= n; j++) if (probs[j] <= pk * (1 + 1e-9)) p += probs[j];
    return Math.min(1, p);
  }

  function distribution(lvs) {
    var n = lvs.length, cnt = [], i;
    for (i = 0; i < K; i++) cnt.push(0);
    lvs.forEach(function (v) { cnt[v]++; });
    if (!n) return { n: 0, cnt: cnt };
    var p = cnt.map(function (c) { return c / n; });
    var mu = 0; for (i = 0; i < K; i++) mu += i * p[i];
    var sd = 0; for (i = 0; i < K; i++) sd += p[i] * (i - mu) * (i - mu); sd = Math.sqrt(sd);
    // 합의도(Tastle & Wierman, 2007): 1 = 모두 같은 단계, 0 = 양 끝으로 반씩 갈림
    var cns = 1; for (i = 0; i < K; i++) if (p[i] > 0) cns += p[i] * Math.log(1 - Math.abs(i - mu) / R) / Math.LN2;
    // 서열 분산도(Leik, 1966): 0 = 모두 같은 단계, 1 = 양 끝으로 반씩 갈림
    var F = 0, d = 0; for (i = 0; i < K - 1; i++) { F += p[i]; d += F <= 0.5 ? F : 1 - F; } d = 2 * d / (K - 1);
    var sorted = lvs.slice().sort(function (a, b) { return a - b; });
    var med = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    var mx = Math.max.apply(null, cnt), modes = []; for (i = 0; i < K; i++) if (cnt[i] === mx) modes.push(i);
    var gcnt = [0, 0, 0]; lvs.forEach(function (v) { gcnt[GROUP[v]]++; });
    return { n: n, cnt: cnt, p: p, mean: mu, sd: sd, median: med, modes: modes, consensus: cns, leik: d,
      ends: (cnt[0] + cnt[K - 1]) / n, groupShare: gcnt.map(function (c) { return c / n; }) };
  }

  function caseMetrics(votes, actual) {
    var lvs = votes.map(function (v) { return v.lv; });
    var D = distribution(lvs), n = D.n, a = actual.lv;
    var out = { n: n, actual: a, dist: D };
    if (!n) return out;
    var diff = lvs.map(function (v) { return v - a; });
    var strict = diff.filter(function (x) { return x > 0; }).length, lenient = diff.filter(function (x) { return x < 0; }).length;
    var below = lvs.filter(function (v) { return v < a; }).length, tie = lvs.filter(function (v) { return v === a; }).length;
    var jArt = votes.map(function (v) { return jaccard(v.arts, actual.arts); });
    var jFac = votes.map(function (v) { return jaccard(v.fac, actual.fac); });
    var A = uniq(actual.arts);
    var recall = {}; A.forEach(function (k) { recall[k] = votes.filter(function (v) { return (v.arts || []).indexOf(k) >= 0; }).length / n; });
    var extra = mean(votes.map(function (v) { return uniq(v.arts).filter(function (k) { return A.indexOf(k) < 0; }).length; }));
    var q = [0, 0, 0, 0];
    votes.forEach(function (v, i) { var near = Math.abs(v.lv - a) <= 1, basis = jArt[i] >= CUT.basisJaccard; q[near && basis ? 0 : near ? 1 : basis ? 2 : 3]++; });
    var mad = mean(diff.map(Math.abs));
    out.exact = tie / n;
    out.near = diff.filter(function (x) { return Math.abs(x) <= 1; }).length / n;
    out.groupMatch = lvs.filter(function (v) { return GROUP[v] === GROUP[a]; }).length / n;
    out.strict = strict / n; out.same = tie / n; out.lenient = lenient / n;
    out.bias = mean(diff);                 // 평균 부호 편차(+ 엄격, - 관대), 단위: 단계
    out.mad = mad;                         // 평균 절대 편차, 단위: 단계
    out.gap = mad / R;                     // 불일치 지수 0~1 (= 분포와 실제 의결 사이 1차 바서슈타인 거리 / 척도 폭)
    out.far = diff.filter(function (x) { return Math.abs(x) >= CUT.farSteps; }).length / n;
    out.percentile = (below + tie / 2) / n; // 실제 의결이 교육생 분포에서 놓인 위치(중간순위 백분위)
    out.signP = signTest(strict, strict + lenient);
    out.modeGap = D.modes.length === 1 ? D.modes[0] - a : null;
    out.artJaccard = mean(jArt); out.facJaccard = mean(jFac);
    out.artRecall = recall; out.artExtra = extra;
    out.quadrant = q.map(function (c) { return c / n; });
    out.type = classify(D.consensus, out.gap);
    return out;
  }

  function classify(cns, gap) {
    if (cns == null || gap == null) return null;
    if (cns < CUT.consensusLow) return { key: 'spread', label: '판단 분산', note: '교육생끼리도 갈림. 규정·기준이 모호하게 읽히는 사건' };
    if (gap <= CUT.gapSmall) return { key: 'shared', label: '기준 공유', note: '교육생 판단이 실제 의결과 가깝게 모임' };
    return { key: 'miss', label: '집단적 오인', note: '교육생은 한쪽으로 모였지만 실제와 다름. 교육 우선 사건' };
  }

  // 사건을 묶은 종합 지표. 분모가 갈리는 값은 두 후보를 함께 낸다.
  //   byVote : 모든 의결을 한데 모아 계산(응답이 많은 사건의 비중이 큼)
  //   byCase : 사건별 값을 먼저 구한 뒤 사건 수로 평균(사건마다 같은 비중)
  function overall(list) {
    var cs = list.filter(function (x) { return x.m && x.m.n; });
    if (!cs.length) return null;
    var all = []; cs.forEach(function (x) { x.votes.forEach(function (v) { all.push({ d: v.lv - x.actual.lv, g: GROUP[v.lv] === GROUP[x.actual.lv] }); }); });
    var N = all.length, strict = all.filter(function (x) { return x.d > 0; }).length, lenient = all.filter(function (x) { return x.d < 0; }).length;
    function pair(f, byVote) { return { byVote: byVote, byCase: mean(cs.map(function (x) { return x.m[f]; })) }; }
    return { cases: cs.length, votes: N,
      exact: pair('exact', all.filter(function (x) { return x.d === 0; }).length / N),
      near: pair('near', all.filter(function (x) { return Math.abs(x.d) <= 1; }).length / N),
      groupMatch: pair('groupMatch', all.filter(function (x) { return x.g; }).length / N),
      bias: pair('bias', mean(all.map(function (x) { return x.d; }))),
      mad: pair('mad', mean(all.map(function (x) { return Math.abs(x.d); }))),
      gap: pair('gap', mean(all.map(function (x) { return Math.abs(x.d); })) / R),
      far: pair('far', all.filter(function (x) { return Math.abs(x.d) >= CUT.farSteps; }).length / N),
      consensus: { byCase: mean(cs.map(function (x) { return x.m.dist.consensus; })) },
      artJaccard: { byCase: mean(cs.map(function (x) { return x.m.artJaccard; })) },
      signP: signTest(strict, strict + lenient), strict: strict / N, lenient: lenient / N };
  }

  var DEFS = [
    ['정확 일치율', '실제 의결과 같은 단계를 고른 비율', '해당 사건 의결자 수'],
    ['근접 일치율', '실제 의결에서 ±1단계 안을 고른 비율', '해당 사건 의결자 수'],
    ['구간 일치율', '위반 아님·행정지도·법정제재 중 실제와 같은 구간을 고른 비율', '해당 사건 의결자 수'],
    ['평균 편차', '(교육생 단계 − 실제 단계)의 평균. +는 엄격, −는 관대', '단계'],
    ['평균 절대 편차', '|교육생 단계 − 실제 단계|의 평균', '단계'],
    ['불일치 지수', '평균 절대 편차 ÷ 6(척도 폭). 0 = 전원 일치, 1 = 전원이 반대쪽 끝', '0~1'],
    ['극단 이탈률', '실제 의결에서 ' + CUT.farSteps + '단계 이상 떨어진 응답 비율', '해당 사건 의결자 수'],
    ['실제 의결 위치', '교육생 분포에서 실제 의결이 놓인 중간순위 백분위. 0.5보다 작으면 교육생이 대체로 더 엄격', '0~1'],
    ['부호 검정 p', '엄격·관대 응답 수가 반반이라는 가설의 양측 정확 이항검정(일치 응답 제외)', '확률'],
    ['합의도', 'Tastle·Wierman(2007) 서열 합의 지수. 1 = 모두 같은 단계, 0 = 양 끝으로 반씩 갈림', '0~1'],
    ['서열 분산도', 'Leik(1966) D. 0 = 모두 같은 단계, 1 = 양 끝으로 반씩 갈림', '0~1'],
    ['양끝 응답 비율', '척도 양 끝(문제없음, 과징금)을 고른 비율', '해당 사건 의결자 수'],
    ['조항 자카드', '고른 조항과 실제 적용 조항의 |교집합| ÷ |합집합| 평균. 해당 없음 선택은 빈 집합', '0~1'],
    ['고려 요소 자카드', '고른 고려 요소와 실제 의결 사유의 고려 요소 간 자카드 평균', '0~1'],
    ['결론·근거 사분면', '수위 근접(±1) 여부 × 조항 자카드 ' + CUT.basisJaccard + ' 이상 여부로 네 칸 비율', '해당 사건 의결자 수'],
    ['사건 유형', '합의도 ' + CUT.consensusLow + ' 미만 = 판단 분산 / 그 밖에 불일치 지수 ' + CUT.gapSmall + ' 이하 = 기준 공유 / 초과 = 집단적 오인', '연구진 설정 기준']
  ];

  var API = { K: K, R: R, GROUP: GROUP, GROUP_NAME: GROUP_NAME, CUT: CUT, DEFS: DEFS,
    round: round, jaccard: jaccard, signTest: signTest, distribution: distribution, caseMetrics: caseMetrics, classify: classify, overall: overall };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SIMUI_METRICS = API;
})(this);

/**
 * 상품판매방송 모의심의 — 익명 의결 집계용 Google Apps Script
 *
 * 설치 (한 번만, 약 5분)
 * 1. Google 드라이브에서 새 스프레드시트를 만든다 (이름 예: 모의심의_집계).
 * 2. 메뉴 [확장 프로그램 → Apps Script]를 열고, 이 파일 내용을 통째로 붙여 넣고 저장한다.
 * 3. 왼쪽 [프로젝트 설정(톱니바퀴)] → 스크립트 속성 → 속성 추가:
 *      ADMIN_KEY = 관리자 비밀번호 (교육생에게 알려 주지 않는 값)
 * 4. [배포 → 새 배포] → 유형: 웹 앱
 *      다음 사용자 인증 정보로 실행: 나
 *      액세스 권한이 있는 사용자: 모든 사용자
 *    → 배포 → 권한 승인 → 나오는 웹 앱 URL(…/exec)을 복사한다.
 * 5. 저장소의 config.js 에서 SIMUI_ENDPOINT = "복사한 URL" 로 바꾼다.
 *
 * 저장 위치: 이 스프레드시트의 '의결' 시트와 '한마디' 시트. 이름·연락처는 받지 않는다.
 * 스크립트를 고친 뒤에는 [배포 → 배포 관리 → 수정 → 새 버전]으로 다시 배포해야 반영된다.
 */

const SH_VOTE = '의결', SH_MEMO = '한마디';
const HEAD_VOTE = ['시각', '회차', '참가자', '사건', '수위', '조항', '고려요소'];
const HEAD_MEMO = ['시각', '회차', '참가자', '한마디'];

function sheet_(name, head) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
  return sh;
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function clip_(s, n) { return String(s == null ? '' : s).slice(0, n); }
function code_(s, n) { return clip_(s, n).replace(/[^0-9A-Za-z가-힣_-]/g, ''); }
function list_(a, n) {
  return (Array.isArray(a) ? a : []).slice(0, n).map(function (x) { return code_(x, 8); }).filter(String).join(',');
}
function now_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    const session = code_(d.session, 20), pid = code_(d.pid, 16);
    if (!session || !pid) return out_({ ok: false, error: 'missing' });
    if (d.action === 'vote') {
      const c = Number(d.case), lv = Number(d.lv);
      if (!(c >= 1 && c <= 20) || !(lv >= 0 && lv <= 6)) return out_({ ok: false, error: 'bad_value' });
      sheet_(SH_VOTE, HEAD_VOTE).appendRow([now_(), session, pid, c, lv, list_(d.arts, 13), list_(d.fac, 9)]);
      return out_({ ok: true });
    }
    if (d.action === 'memo') {
      const m = clip_(d.memo, 200).replace(/^[=+\-@]/, "'$&");
      if (!m) return out_({ ok: false, error: 'empty' });
      sheet_(SH_MEMO, HEAD_MEMO).appendRow([now_(), session, pid, m]);
      return out_({ ok: true });
    }
    return out_({ ok: false, error: 'bad_action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function rows_(name, head, session) {
  const values = sheet_(name, head).getDataRange().getDisplayValues();
  values.shift();
  return values.filter(function (v) { return !session || v[1] === session; });
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true });
  if (p.action !== 'list') return out_({ ok: false, error: 'bad_action' });
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || p.key !== key) return out_({ ok: false, error: 'unauthorized' });
  const session = code_(p.session, 20);
  return out_({ ok: true, session: session, at: now_(),
    votes: rows_(SH_VOTE, HEAD_VOTE, session), memos: rows_(SH_MEMO, HEAD_MEMO, session) });
}

// 모의심의 집계 설정.
// SIMUI_ENDPOINT: apps-script.gs 를 배포한 뒤 나오는 https://script.google.com/macros/s/.../exec 주소.
//   비워 두면 참가자 페이지는 혼자 하는 방식(기기에만 저장)으로 동작하고, 관리자 콘솔에는 집계가 나오지 않는다.
// SIMUI_SESSION: 교육 회차 구분 코드. 회차를 바꾸면 관리자 콘솔 집계가 새로 시작된다. (주소 뒤 ?s=코드 로도 지정 가능)
window.SIMUI_ENDPOINT = "https://script.google.com/macros/s/AKfycbziK9ew3poJGYaJte_naRDiw7YrqYA5-_JlWipJKDy21MJ3fzcP5wVRqWYi4KkCz-A2/exec";
window.SIMUI_SESSION = "MD1";

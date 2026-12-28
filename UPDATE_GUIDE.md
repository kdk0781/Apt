# v14.1 유지보수

## 파일 관리

- 앱 로직은 js/app_src.js에서 수정합니다. js/app.js는 배포용으로 생성하는 파일입니다. 둘을 동시에 로드하지 않습니다.
- js/ticker.js는 금리 표시 및 터치 동작을 담당합니다.
- 새 버전 배포 시 js/app_src.js의 APP_VERSION, sw.js 캐시 버전, index.html 및 sw.js의 파일 버전 쿼리를 함께 갱신합니다.
- 시세 변경 시 기존 CSV의 열 순서와 기준일 표기를 유지합니다. 가격 비교용 이전 이력은 각 브라우저에서 관리됩니다.

## 빌드와 확인

Node.js 24에서 프로젝트 루트 기준으로 실행합니다.

```sh
node --expose-internals tools/build.cjs
node tools/test-theme.cjs
node --expose-internals tools/test-notifications.cjs
node --check js/ticker.js
node --check sw.js
```

빌드 도구는 원본과 배포본의 JavaScript 구문 트리를 비교합니다. 로컬 확인 시 정적 HTTP 서버에서 열어 검색, 정렬, 금리 터치, 새로고침, 공유, 화면 테마를 확인합니다. 로컬 주소의 기기 등록 상태는 운영 주소와 별개입니다.

## 변경 사항

- 단지별 주간 상승·하락 폭을 데이터 처리 시 한 번 계산해 카드와 정렬에서 재사용합니다.
- 공유 주소 생성 및 복사 처리를 공통 함수로 모았습니다.
- 좁은 화면의 상단 버튼 간격과 가로 모드 헤더를 조정했습니다. 검색어 삭제와 키보드 포커스 표시를 추가했습니다.

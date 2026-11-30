# v1.1.0 배포 검증

2026-11-30, Windows x64. 사용자 DB·개인 API 키를 조회/수정하지 않았고 유료 API 호출을 하지 않았습니다.

## 최종 동작과 사용자 확인

PDF는 제목 → 개요 → 원문 → 전체 차트입니다. 단계별 명세·연결 목록·문서 번호·분할 차트·옵션 창은 없습니다. 모든 페이지는 A4 세로(210×297mm)이고 차트 영역만 더 크게 보이는 방향이면 90도 회전합니다. 제목과 페이지 번호는 정상 방향입니다. 저장된 배치·박스·경로는 바꾸지 않습니다.

사용자는 개발 앱에서 PDF를 실제 저장하고 결과가 만족스럽다고 직접 보고했습니다. 아래 자동 검증 및 v1.0.0 설치 확인과 구분합니다. 이번 v1.1.0 실제 NSIS 설치/업데이트는 수행하지 않았습니다. Windows Sandbox/VM 도구가 확인되지 않아 기존 사용자 설치와 데이터를 보호하기 위해 현재 계정에 설치하지 않았습니다.

## 자동 검증

- 앱, lockfile의 루트 버전 두 곳, Gradle 프로젝트 버전: 1.1.0. 의존성 버전은 변경하지 않았습니다.
- `gradlew test bootJar`: 성공(현재 소스에 대한 UP-TO-DATE), 기존 XML 테스트 30개. Node 단위 테스트 36개 통과. TypeScript/Vite 빌드 및 NSIS x64 빌드 성공.
- 최종 win-unpacked: releaseSmoke, questPdf, questFiles, flowLayout, menu E2E. 임시 프로필·H2·합성 퀘스트만 사용합니다. AI는 모의 응답이며 외부 AI 호출은 없습니다. 네이티브 파일 대화상자는 지정 경로로 대체합니다.
- PDF 4개/13페이지: 긴 원문+가로 차트 5, 긴 원문+세로 차트 5, 빈 차트 1, 간단한 퀘스트 2페이지. 모든 MediaBox가 동일 A4 세로임을 자동 확인했습니다. 한글 원문 45회 반복과 긴 조건 12줄 텍스트 추출, 명세 섹션 없음, 차트 별도 한 페이지, 빈 페이지 없음 확인. 전 페이지를 PNG로 렌더링하고 페이지 모음 및 가로/세로 차트 이미지를 확인했습니다.
- JSON 왕복·반복 가져오기·새 ID·한글·메타데이터·경로·저장/재실행·PNG, 배치/이력/검사 유지, 한글 메뉴 회귀 통과.
- 신규 프로필: 빈 목록·키 미등록, JAVA_HOME/JDK_HOME 없이 번들 Java 시작, 중복 실행의 창 복원, 종료 시 backend 포트 해제·재실행. 시스템 Java/Node가 없는 별도 VM 검증은 아닙니다.

## 배포물

공식 Adoptium latest/21/hotspot Windows x64 JDK API에서 Temurin 21.0.13.1+2를 확인했습니다. ZIP SHA-256 `BBEBEA1469996B276683C9299C227B294F85C847039C82633218186A4AD4FBF2`가 공식 값과 일치합니다. jlink를 다시 실행했고 최종 resources/runtime/release와 java -version은 21.0.13.1입니다. Java 모듈 legal 파일 및 NOTICE를 유지합니다.

최종 패키지 파일 290개, asar 실제 파일 15개를 점검했습니다. asar에는 dist·electron·package.json만 있고 사용자 DB·키 저장소·환경 파일·검증 PDF·샘플 JSON·로그·캐시는 없습니다. 소스 텍스트의 API 키 형태 리터럴·개인키 헤더는 발견되지 않았으며 실제 보관 키를 읽어 대조하지 않았습니다.

NotoSansKR.ttf와 OFL.txt는 asar에 포함되며 작업 원본과 바이트 단위로 일치합니다. 폰트 SHA-256 `194018E6B2B293A7964F037B25C0249CE1418BC9AB3C971060A03AA57861E252`. Java legal의 LICENSE·ASSEMBLY_EXCEPTION·ADDITIONAL_LICENSE_INFO와 NOTICE도 포함됩니다. React Flow 고지도 유지합니다.

asar의 electron/dist는 작업 파일과, 번들 JAR은 backend/build/libs/questweaver.jar와 일치합니다. 69개 앱 빌드 입력의 해시와 Git blob ID를 Git 제외된 release/build-source-manifest-v1.1.0.json에 기록하고 배포 커밋과 대조합니다. 문서/업데이트 이미지 추가는 앱에 포함되지 않습니다.

NSIS는 위 최종 패키지로 생성했습니다. 파일 버전 1.1.0, 제품 버전 1.1.0.0. 서명 NotSigned. 설치 파일 199,206,234 bytes, SHA-256 `E1F6625CB9C5725E834E82876E1DE9AEFF5758434035AE5700445DC00B6CD354`. 실제 설치 파일 내부를 별도 설치/추출해 검사한 것은 아닙니다.

v1.0.0 설치 파일 SHA-256 `1D67D4E522C03583AD9FC432CDB8102FECE6294992F17B1839C33A628EDF843A` 유지. 기존 태그·릴리즈 첨부는 변경하지 않습니다. v1.1.0 첨부는 설치 파일과 SHA256SUMS.txt 두 개뿐입니다.

## 남은 직접 확인

별도 Windows 사용자/VM에서 1.1.0 설치 및 테스트 데이터가 있는 1.0.0에서 업데이트를 확인하세요. 실제 설치 데이터 보존·PDF/JSON/PNG 네이티브 대화상자 저장/취소·재실행을 확인하면 됩니다. 기존 사용자 DB를 삭제하거나 초기화하지 마세요. 자동 검증은 이 설치/업데이트 절차를 대체하지 않습니다.

기존 Vite React Flow use client 경고, Node 모듈 유형 추론 경고, builder 작성자 미지정·기본 아이콘 안내가 남으며 빌드/테스트는 통과했습니다.

## 공개 기록

2026-11-30 17:42 KST에 `QuestWeaver v1.1.0`을 공개했습니다. 태그 v1.1.0은 배포 커밋 `801b37588a7ee75b326b57fcdad67c7e26f5a123`를 가리킵니다. 69개 빌드 입력의 Git blob ID와 작업 파일 SHA-256이 배포 커밋 및 최종 빌드 manifest와 모두 일치함을 확인했습니다.

공개 주소: https://github.com/Jmin0613/QuestWeaver/releases/tag/v1.1.0

GitHub 첨부 `QuestWeaver.Setup.1.1.0.exe`의 서버 digest는 로컬 설치 파일 SHA-256과 일치합니다. SHA256SUMS.txt도 공개 첨부 파일명을 사용합니다. 기존 v1.0.0 첨부 크기와 digest는 변경되지 않았습니다. 공개 후 README의 다운로드와 update.png 안내만 갱신하며 앱/설치 파일을 다시 빌드하지 않았습니다.

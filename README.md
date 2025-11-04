# WebRTC 스트리밍 시스템

WebRTC를 사용한 실시간 비디오 스트리밍 시스템입니다. TURN 서버 없이도 동작하며, Socket.IO를 통해 시그널링을 처리합니다.

## 주요 기능

- 📹 실시간 비디오 스트리밍 송수신
- 👁️ 다중 뷰어 지원 (최대 20명)
- 🎮 채널 관리 시스템
- 📊 트래픽 모니터링 및 통계
- 🔄 채널 전환 및 재시작 기능
- 🌐 WebRTC P2P 연결 지원

## 사전 요구사항

- Node.js (v14 이상 권장)
- npm 또는 yarn
- 최신 웹 브라우저 (Chrome, Firefox, Edge 등)

## 설치 방법

1. 저장소를 클론하거나 다운로드합니다:
```bash
git clone https://github.com/your-username/webrtc-streaming.git
cd webrtc-streaming
```

2. 의존성 패키지를 설치합니다:
```bash
npm install
```

## 실행 방법

1. 서버를 시작합니다:
```bash
npm start
```

또는 개발 모드로 실행 (nodemon 사용):
```bash
npm run dev
```

2. 브라우저에서 다음 주소로 접속합니다:
- 메인 페이지: `http://localhost:3000`
- 송신자 페이지: `http://localhost:3000/sender`
- 뷰어 페이지: `http://localhost:3000/viewer`
- 채널 관리자: `http://localhost:3000/channel-manager`
- 트래픽 모니터: `http://localhost:3000/monitor`

## 사용 방법

### 송신자 (Sender)

1. `/sender` 페이지로 이동합니다
2. 브라우저의 카메라/마이크 권한을 허용합니다
3. "스트리밍 시작" 버튼을 클릭합니다
4. 스트리밍이 시작되면 뷰어들이 연결할 수 있습니다

### 뷰어 (Viewer)

1. `/viewer` 페이지로 이동합니다
2. Viewer ID를 입력합니다 (선택사항)
3. 자동으로 송신자와 연결됩니다
4. 실시간 영상을 시청할 수 있습니다

### 채널 관리자 (Channel Manager)

1. `/channel-manager` 페이지로 이동합니다
2. 비밀번호를 입력하여 접근합니다
3. 채널 전환, 재시작, 중지 등의 기능을 사용할 수 있습니다

### 트래픽 모니터

1. `/monitor` 페이지로 이동합니다
2. 실시간 연결 상태, 데이터 전송량, 비트레이트 등을 확인할 수 있습니다
3. 5초마다 자동으로 갱신됩니다

## 프로젝트 구조

```
webrtc-streaming/
├── server.js              # Express 서버 및 Socket.IO 설정
├── package.json           # 프로젝트 의존성 및 스크립트
├── public/                # 정적 파일
│   ├── index.html         # 메인 페이지
│   ├── sender.html        # 송신자 페이지
│   ├── viewer.html        # 뷰어 페이지
│   └── channel-manager.html # 채널 관리자 페이지
└── README.md             # 프로젝트 문서
```

## 기술 스택

- **백엔드**: Node.js, Express.js
- **실시간 통신**: Socket.IO
- **미디어 스트리밍**: WebRTC
- **프론트엔드**: HTML5, CSS3, JavaScript

## 주요 설정

### 포트 설정

기본 포트는 3000번입니다. 변경하려면 `server.js` 파일의 `port` 변수를 수정하세요:

```javascript
const port = 3000; // 원하는 포트 번호로 변경
```

### 최대 연결 수

기본 최대 연결 수는 20명입니다. 변경하려면 `server.js` 파일의 `MAX_CONNECTIONS` 변수를 수정하세요:

```javascript
const MAX_CONNECTIONS = 20; // 원하는 숫자로 변경
```

### STUN/TURN 서버

`server.js` 파일의 `pc_config` 객체에서 STUN/TURN 서버 설정을 변경할 수 있습니다:

```javascript
const pc_config = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        // TURN 서버 설정 추가
    ]
};
```

## API 엔드포인트

- `GET /stats` - 트래픽 통계 조회 (JSON)
- `POST /remove-bitrate/:viewerId` - 특정 뷰어의 비트레이트 정보 삭제
- `POST /force-disconnect/:viewerId` - 특정 뷰어 연결 강제 종료

## Socket.IO 이벤트

### 송신자 이벤트
- `sender-connect` - 송신자 연결
- `offer` - Offer 전송
- `new-viewer` - 새 뷰어 연결 알림
- `viewer-disconnected` - 뷰어 연결 해제 알림

### 뷰어 이벤트
- `viewer-connect` - 뷰어 연결
- `answer` - Answer 전송
- `candidate` - ICE Candidate 전송
- `sender-available` - 송신자 연결 알림
- `sender-disconnected` - 송신자 연결 해제 알림

## 문제 해결

### 카메라/마이크 권한 오류
- 브라우저 설정에서 카메라/마이크 권한을 확인하세요
- HTTPS 또는 localhost에서만 미디어 장치 접근이 가능합니다

### 연결 실패
- 방화벽 설정을 확인하세요
- 네트워크 환경에 따라 TURN 서버가 필요할 수 있습니다
- STUN/TURN 서버 설정을 확인하세요

### 포트 충돌
- 다른 애플리케이션이 3000번 포트를 사용 중인지 확인하세요
- `server.js`에서 포트 번호를 변경하세요

## 라이선스

MIT License

## 기여하기

버그 리포트나 기능 제안은 이슈로 등록해주세요. Pull Request도 환영합니다!

## 작성자

프로젝트에 기여해주신 모든 분들께 감사드립니다.


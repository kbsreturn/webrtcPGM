const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const os = require('os');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);
const port = 3000;

// 트래픽 모니터링 변수들
let connectionStats = {
    totalConnections: 0,
    activeConnections: 0,
    totalDataTransferred: 0,
    connections: {},
    startTime: new Date(),
    viewerBitrates: {} // 뷰어별 실시간 비트레이트 저장
};

// 최대 연결 수 제한
const MAX_CONNECTIONS = 20;

// 정적 파일 제공
app.use(express.static(path.join(__dirname, 'public')));

// 라우트 설정
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/sender', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'sender.html'));
});

app.get('/viewer', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'viewer.html'));
});

app.get('/channel-manager', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'channel-manager.html'));
});

// 트래픽 모니터링 페이지
app.get('/monitor', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>WebRTC 트래픽 모니터</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; background-color: #f4f4f4; }
                .container { background-color: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
                .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin: 20px 0; }
                .stat-card { background: #f8f9fa; padding: 15px; border-radius: 6px; border-left: 4px solid #007bff; }
                .stat-value { font-size: 24px; font-weight: bold; color: #007bff; }
                .stat-label { color: #666; font-size: 14px; }
                .connections-list { background: #f8f9fa; padding: 15px; border-radius: 6px; margin-top: 20px; }
                .connection-item { padding: 8px; border-bottom: 1px solid #dee2e6; }
                .connection-item:last-child { border-bottom: none; }
                .bitrate-info { font-size: 12px; color: #28a745; margin-top: 5px; }
                .viewer-bitrates { background: #e9ecef; padding: 15px; border-radius: 6px; margin-top: 20px; }
                .bitrate-card { background: white; padding: 10px; margin: 10px 0; border-radius: 4px; border-left: 3px solid #28a745; }
                .bitrate-value { font-weight: bold; color: #28a745; }
                pre { background: #f8f9fa; padding: 15px; border-radius: 6px; overflow-x: auto; }
                .refresh-btn { background: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; margin-bottom: 20px; }
                .refresh-btn:hover { background: #0056b3; }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>WebRTC 트래픽 모니터</h1>
                <button class="refresh-btn" onclick="refreshStats()">새로고침</button>
                
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-value" id="activeConnections">0</div>
                        <div class="stat-label">활성 연결</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value" id="totalConnections">0</div>
                        <div class="stat-label">총 연결 수</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value" id="senderConnected">없음</div>
                        <div class="stat-label">송신자 상태</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value" id="currentChannel">1</div>
                        <div class="stat-label">현재 채널</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value" id="uptime">0분</div>
                        <div class="stat-label">서버 가동시간</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value" id="dataTransferred">0 MB</div>
                        <div class="stat-label">전송된 데이터</div>
                    </div>
                </div>
                
                <div class="connections-list">
                    <h3>활성 연결 목록</h3>
                    <div id="connectionsList">로딩 중...</div>
                </div>
                
                
                <h3>상세 통계</h3>
                <pre id="detailedStats">로딩 중...</pre>
            </div>
            
            <script>
                function refreshStats() {
                    fetch('/stats')
                        .then(response => response.json())
                        .then(data => {
                            document.getElementById('activeConnections').textContent = data.activeConnections;
                            document.getElementById('totalConnections').textContent = data.totalConnections;
                            document.getElementById('senderConnected').textContent = data.senderConnected ? '연결됨' : '연결 안됨';
                            document.getElementById('currentChannel').textContent = data.currentChannel;
                            document.getElementById('uptime').textContent = data.uptime;
                            document.getElementById('dataTransferred').textContent = (data.totalDataTransferred / 1024 / 1024).toFixed(2) + ' MB';
                            
                            // 연결 목록 업데이트
                            const connectionsList = document.getElementById('connectionsList');
                            if (Object.keys(data.connections).length === 0) {
                                connectionsList.innerHTML = '<div class="connection-item">연결된 클라이언트가 없습니다.</div>';
                            } else {
                                connectionsList.innerHTML = Object.entries(data.connections)
                                    .filter(([socketId, conn]) => {
                                        const bitrateInfo = data.viewerBitrates[socketId];
                                        return !bitrateInfo || bitrateInfo.bytesPerSecond > 40000;
                                    })
                                    .map(([socketId, conn]) => {
                                        const bitrateInfo = data.viewerBitrates[socketId];
                                        const bitrateHtml = bitrateInfo ? 
                                            '<div class="bitrate-info">1초당: ' + ((bitrateInfo.bytesPerSecond * 8) / 1000).toFixed(1) + ' kbps' +
                                            ' <button class="remove-bitrate-btn" data-viewerid="' + socketId + '">비트레이트 삭제</button>' +
                                            ' <button class="force-disconnect-btn" data-viewerid="' + socketId + '">강제 끊기</button>' +
                                            '</div>' :
                                            ' <button class="force-disconnect-btn" data-viewerid="' + socketId + '">강제 끊기</button>';
                                        
                                        return '<div class="connection-item">' +
                                            '<strong>Socket ID:</strong> ' + socketId.substring(0, 8) + '... | ' +
                                            '<strong>Viewer ID:</strong> ' + (conn.viewerId || 'N/A') + ' | ' +
                                            '<strong>연결시간:</strong> ' + new Date(conn.connectedAt).toLocaleTimeString() +
                                            bitrateHtml +
                                            '</div>';
                                    }).join('');

                                // 비트레이트 삭제 버튼 이벤트 바인딩
                                setTimeout(() => {
                                    document.querySelectorAll('.remove-bitrate-btn').forEach(btn => {
                                        btn.onclick = function() {
                                            const viewerId = this.getAttribute('data-viewerid');
                                            fetch('/remove-bitrate/' + viewerId, { method: 'POST' })
                                                .then(res => res.json())
                                                .then(result => {
                                                    alert(result.message);
                                                    refreshStats();
                                                });
                                        };
                                    });
                                    // 강제 끊기 버튼 이벤트 바인딩
                                    document.querySelectorAll('.force-disconnect-btn').forEach(btn => {
                                        btn.onclick = function() {
                                            const viewerId = this.getAttribute('data-viewerid');
                                            fetch('/force-disconnect/' + viewerId, { method: 'POST' })
                                                .then(res => res.json())
                                                .then(result => {
                                                    alert(result.message);
                                                    refreshStats();
                                                });
                                        };
                                    });
                                }, 100);
                            }
                            
                            // 상세 통계 업데이트
                            document.getElementById('detailedStats').textContent = JSON.stringify(data, null, 2);
                        })
                        .catch(error => {
                            console.error('Error fetching stats:', error);
                            document.getElementById('detailedStats').textContent = '통계를 가져오는 중 오류가 발생했습니다.';
                        });
                }
                
                // 페이지 로드 시 통계 가져오기
                refreshStats();
                
                // 5초마다 자동 새로고침
                setInterval(refreshStats, 5000);
            </script>
        </body>
        </html>
    `);
});

// 트래픽 통계 API 엔드포인트
app.get('/stats', (req, res) => {
    const uptime = Math.floor((new Date() - connectionStats.startTime) / 1000 / 60); // 분 단위
    
    // 오래된 비트레이트 정보 정리 (30초 이상 업데이트되지 않은 것)
    const now = Date.now();
    Object.keys(connectionStats.viewerBitrates).forEach(viewerId => {
        if (now - connectionStats.viewerBitrates[viewerId].lastUpdate > 30000) {
            delete connectionStats.viewerBitrates[viewerId];
        }
    });

    // 40,000 이하인 비트레이트 정보 정리
    Object.keys(connectionStats.viewerBitrates).forEach(viewerId => {
        if (connectionStats.viewerBitrates[viewerId].bytesPerSecond <= 40000) {
            delete connectionStats.viewerBitrates[viewerId];
        }
    });
    
    res.json({
        ...connectionStats,
        channels: channels,
        currentChannel: currentChannel,
        senderConnected: !!senderSocketId,
        uptime: uptime + '분',
        maxConnections: MAX_CONNECTIONS,
        networkInterfaces: getNetworkStats()
    });
});

app.post('/remove-bitrate/:viewerId', (req, res) => {
    const viewerId = req.params.viewerId;
    if (connectionStats.viewerBitrates[viewerId]) {
        delete connectionStats.viewerBitrates[viewerId];
        res.json({ success: true, message: `Bitrate info for ${viewerId} deleted.` });
    } else {
        res.json({ success: false, message: `No bitrate info for ${viewerId}.` });
    }
});

app.post('/force-disconnect/:viewerId', (req, res) => {
    const viewerId = req.params.viewerId;
    const socket = io.sockets.sockets.get(viewerId);
    if (socket) {
        socket.emit('force-disconnect');
        res.json({ success: true, message: `Viewer ${viewerId}에게 disconnect 신호를 보냈습니다.` });
    } else {
        res.json({ success: false, message: `해당 viewerId의 소켓을 찾을 수 없습니다.` });
    }
});

let senderSocketId = null;
let peerConnections = {};
let connectedViewers = {}; // { socketId: viewerId }
let channels = [
    { id: 1, name: '메인 채널', status: 'online', viewers: 0 },
    { id: 2, name: '보조 채널', status: 'offline', viewers: 0 },
    { id: 3, name: '테스트 채널', status: 'online', viewers: 0 }
];
let currentChannel = 1;

// 네트워크 통계 수집 함수
function getNetworkStats() {
    const interfaces = os.networkInterfaces();
    const stats = {};
    
    Object.keys(interfaces).forEach(iface => {
        const ifaceStats = interfaces[iface];
        ifaceStats.forEach(details => {
            if (details.family === 'IPv4') {
                stats[iface] = {
                    address: details.address,
                    netmask: details.netmask
                };
            }
        });
    });
    
    return stats;
}

// 트래픽 로그 함수
function logTraffic(event, data) {
    const logEntry = {
        timestamp: new Date().toISOString(),
        event: event,
        data: data
    };
    
    try {
        fs.appendFileSync('traffic.log', JSON.stringify(logEntry) + '\n');
    } catch (error) {
        console.error('로그 파일 쓰기 오류:', error);
    }
}

// STUN 및 TURN 서버 설정
const pc_config = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        {
            urls: 'turn:118.33.102.247:3478',
            username: 'webrtcuser',
            credential: 'webrtctestpass'
        }
    ]
};

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
    
    // 연결 수 제한 확인
    if (Object.keys(connectedViewers).length >= MAX_CONNECTIONS && !senderSocketId) {
        socket.emit('error-message', `최대 연결 수(${MAX_CONNECTIONS})에 도달했습니다.`);
        socket.disconnect();
        return;
    }
    
    // 트래픽 통계 업데이트
    connectionStats.totalConnections++;
    connectionStats.activeConnections++;
    connectionStats.connections[socket.id] = {
        connectedAt: new Date(),
        viewerId: null,
        dataTransferred: 0
    };
    
    logTraffic('user-connected', { socketId: socket.id });
    
    // viewerId를 socket에 저장
    socket._viewerId = null;

    // 송신자 연결
    socket.on('sender-connect', () => {
        console.log('Sender connected:', socket.id);
        senderSocketId = socket.id;
        socket.broadcast.emit('sender-available', { senderSocketId });
        logTraffic('sender-connected', { socketId: socket.id });
    });

    // 뷰어 연결
    socket.on('viewer-connect', (data) => {
        const viewerId = data && data.viewerId ? data.viewerId : null;
        socket._viewerId = viewerId; // socket에 viewerId 저장
        connectedViewers[socket.id] = viewerId; // viewer 목록에 추가
        connectionStats.connections[socket.id].viewerId = viewerId;
        
        if (senderSocketId) {
            console.log('Viewer connected:', socket.id, 'Attempting to connect to sender:', senderSocketId, 'ViewerId:', viewerId);
            io.to(senderSocketId).emit('new-viewer', { viewerSocketId: socket.id, viewerId });
            logTraffic('viewer-connected', { socketId: socket.id, viewerId });
        } else {
            console.log('Viewer connected, but sender not available yet.');
            socket.emit('error-message', '송신자가 아직 연결되지 않았습니다.');
        }
    });

    // Offer 전송
    socket.on('offer', (data) => {
        console.log(`Offer from ${socket.id} to ${data.viewerSocketId}`);
        logTraffic('offer-sent', { from: socket.id, to: data.viewerSocketId });
        if(io.sockets.sockets.get(data.viewerSocketId)){
            io.to(data.viewerSocketId).emit('offer', {
                offer: data.offer,
                senderSocketId: socket.id
            });
        } else {
            console.log(`Viewer ${data.viewerSocketId} not found for offer.`);
        }
    });

    // Answer 전송
    socket.on('answer', (data) => {
        console.log(`Answer from ${socket.id} to ${data.senderSocketId}`);
        logTraffic('answer-sent', { from: socket.id, to: data.senderSocketId });
        if(io.sockets.sockets.get(data.senderSocketId)){
            io.to(data.senderSocketId).emit('answer', {
                answer: data.answer,
                viewerSocketId: socket.id
            });
        } else {
            console.log(`Sender ${data.senderSocketId} not found for answer.`);
        }
    });

    // ICE Candidate 전송
    socket.on('candidate', (data) => {
        logTraffic('ice-candidate', { from: socket.id, to: data.toSocketId });
        if(io.sockets.sockets.get(data.toSocketId)){
            io.to(data.toSocketId).emit('candidate', {
                candidate: data.candidate,
                fromSocketId: socket.id
            });
        }
    });

    // 채널 관리 이벤트들
    socket.on('switch-channel', (data) => {
        console.log(`Channel switch requested to channel ${data.channelId}`);
        currentChannel = data.channelId;
        logTraffic('channel-switched', { channelId: data.channelId, socketId: socket.id });
        // 모든 클라이언트에게 채널 변경 알림
        io.emit('channel-switched', { channelId: data.channelId });
        // 채널 목록 업데이트
        updateChannelViewers();
    });

    socket.on('restart-channel', (data) => {
        console.log(`Channel restart requested for channel ${data.channelId}`);
        logTraffic('channel-restarted', { channelId: data.channelId, socketId: socket.id });
        // 채널 재시작 로직 (실제 구현에서는 더 복잡할 수 있음)
        io.emit('channel-restarted', { channelId: data.channelId });
    });

    socket.on('stop-channel', (data) => {
        console.log(`Channel stop requested for channel ${data.channelId}`);
        logTraffic('channel-stopped', { channelId: data.channelId, socketId: socket.id });
        // 채널 중지 로직
        const channel = channels.find(c => c.id === data.channelId);
        if (channel) {
            channel.status = 'offline';
            channel.viewers = 0;
            io.emit('channel-updated', { channels: channels });
        }
    });

    // 연결 해제
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        logTraffic('user-disconnected', { socketId: socket.id, viewerId: socket._viewerId });
        
        // 트래픽 통계 업데이트
        connectionStats.activeConnections--;
        delete connectionStats.connections[socket.id];
        delete connectionStats.viewerBitrates[socket.id]; // 뷰어별 비트레이트 정보도 삭제
        
        delete connectedViewers[socket.id]; // viewer 목록에서 제거
        if (socket.id === senderSocketId) {
            console.log('Sender disconnected.');
            senderSocketId = null;
            socket.broadcast.emit('sender-disconnected');
            peerConnections = {};
            // 모든 채널을 오프라인으로 설정
            channels.forEach(channel => {
                channel.status = 'offline';
                channel.viewers = 0;
            });
            io.emit('channel-updated', { channels: channels });
        } else {
            if (senderSocketId && peerConnections[socket.id]) {
                io.to(senderSocketId).emit('viewer-disconnected', { viewerSocketId: socket.id, viewerId: socket._viewerId });
                delete peerConnections[socket.id];
                updateChannelViewers();
            }
        }
    });
    
    // sender가 viewer 목록 요청
    socket.on('get-viewer-list', () => {
        socket.emit('viewer-list', connectedViewers);
    });
    
    // 데이터 전송량 수신
    socket.on('data-transferred', (data) => {
        const { viewerSocketId, bytesSent, totalBytesSent, videoBitrate, audioBitrate } = data;
        
        // 전체 데이터 전송량 업데이트
        connectionStats.totalDataTransferred += bytesSent;
        
        // 개별 연결의 데이터 전송량 업데이트
        if (connectionStats.connections[viewerSocketId]) {
            connectionStats.connections[viewerSocketId].dataTransferred += bytesSent;
        }
        
        // 뷰어별 실시간 비트레이트 저장
        connectionStats.viewerBitrates[viewerSocketId] = {
            bytesPerSecond: bytesSent / 2, // 2초마다 업데이트되므로 2로 나눔
            totalBytesSent: totalBytesSent,
            lastUpdate: Date.now()
        };
        
        // 로그 기록
        logTraffic('data-transferred', {
            viewerSocketId,
            bytesSent,
            totalBytesSent,
            videoBitrate,
            audioBitrate,
            cumulativeTotal: connectionStats.totalDataTransferred
        });
    });

    // 강제 끊기 신호 수신
    socket.on('force-disconnect', () => {
        // 이 부분은 viewer.html에서 실제 PeerConnection을 닫는 로직을 포함해야 합니다.
        // 현재는 단순히 이벤트를 받아 알림을 보내는 역할만 합니다.
        // 실제 뷰어 쪽에서 이 이벤트를 받으면 해당 소켓의 PeerConnection을 닫고,
        // 연결이 종료되었음을 서버에 알리는 로직이 필요합니다.
        // 예: socket.emit('disconnected-from-viewer', { viewerSocketId: socket.id });
        console.log(`Viewer ${socket.id}에게 강제 끊기 신호를 받았습니다.`);
        // 실제 뷰어 쪽에서 이 이벤트를 받으면 해당 소켓의 PeerConnection을 닫고,
        // 연결이 종료되었음을 서버에 알리는 로직이 필요합니다.
        // 예: socket.emit('disconnected-from-viewer', { viewerSocketId: socket.id });
    });
});

// 채널 시청자 수 업데이트 함수
function updateChannelViewers() {
    const viewerCount = Object.keys(peerConnections).length;
    channels.forEach(channel => {
        if (channel.id === currentChannel) {
            channel.viewers = viewerCount;
            channel.status = senderSocketId ? 'online' : 'offline';
        } else {
            channel.viewers = 0;
            channel.status = 'offline';
        }
    });
    io.emit('channel-updated', { channels: channels });
}

// 주기적으로 네트워크 통계 수집 (5분마다)
setInterval(() => {
    const networkStats = getNetworkStats();
    logTraffic('network-stats', networkStats);
}, 5 * 60 * 1000);

server.listen(port, '0.0.0.0', () => {
    console.log(`WebRTC Streaming Server running at http://localhost:${port}`);
    console.log(`Sender: http://localhost:${port}/sender`);
    console.log(`Viewer: http://localhost:${port}/viewer`);
    console.log(`Channel Manager: http://localhost:${port}/channel-manager`);
    console.log(`Traffic Monitor: http://localhost:${port}/monitor`);
    console.log(`Stats API: http://localhost:${port}/stats`);
}); 
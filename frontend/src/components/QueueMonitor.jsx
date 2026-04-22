import { useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { getMyTokens, getQueueStatus } from '../services/api';

const toId = (value) => {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
        if (value._id) return String(value._id);
        if (value.id) return String(value.id);
        if (typeof value.toString === 'function') {
            const normalized = value.toString();
            return normalized === '[object Object]' ? null : normalized;
        }
    }
    return String(value);
};

/**
 * Global Queue Monitor - Listens for queue updates and pushes notifications
 * Runs at the App level so notifications work on ANY page
 */
const QueueMonitor = () => {
    const { user } = useAuth();
    const { addNotification } = useNotifications();
    const location = useLocation();

    const socketRef = useRef(null);
    const positionsRef = useRef({}); // { tokenId: position }
    const audioRef = useRef(null);
    const audioUnlockedRef = useRef(false);
    const isConnectedRef = useRef(false);
    const monitoredDeptsRef = useRef(new Set());
    const lastSyncRef = useRef(0);

    // Initialize audio on mount
    useEffect(() => {
        audioRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audioRef.current.preload = 'auto';

        const unlockAudio = async () => {
            if (!audioRef.current || audioUnlockedRef.current) return;
            try {
                audioRef.current.muted = true;
                await audioRef.current.play();
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
                audioRef.current.muted = false;
                audioUnlockedRef.current = true;
            } catch {
                // Browser still blocked autoplay; we'll retry on next user gesture.
            }
        };

        window.addEventListener('click', unlockAudio, { once: true });
        window.addEventListener('touchstart', unlockAudio, { once: true });
        window.addEventListener('keydown', unlockAudio, { once: true });

        return () => {
            window.removeEventListener('click', unlockAudio);
            window.removeEventListener('touchstart', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
        };
    }, []);

    const playBell = useCallback(() => {
        if (!audioRef.current) return;
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {
            // Ignore if browser policy blocks audio without user interaction.
        });
    }, []);

    const updateTokenPositionWithNotification = useCallback((token, newPosition) => {
        if (newPosition === null || newPosition === undefined) return;

        const tokenKey = token._id;
        const prevPosition = positionsRef.current[tokenKey];
        const isImproved = prevPosition === undefined || prevPosition > newPosition;

        if (!isImproved) {
            if (prevPosition < newPosition) {
                positionsRef.current[tokenKey] = newPosition;
            }
            return;
        }

        const peopleAhead = newPosition - 1;

        if (newPosition === 0) {
            addNotification(`🎉 Your turn has arrived! Get in fast! (Token #${token.tokenNumber})`, 'success');
            playBell();
        } else if (newPosition === 1) {
            addNotification(`⚡ You're next in line! Get ready! (Token #${token.tokenNumber})`, 'warning');
            playBell();
        } else if (newPosition <= 5) {
            addNotification(`🔔 Your turn is after ${peopleAhead} ${peopleAhead === 1 ? 'person' : 'people'} (Token #${token.tokenNumber})`, 'info');
        }

        positionsRef.current[tokenKey] = newPosition;
    }, [addNotification, playBell]);

    // Function to handle a queue update event
    const handleQueueUpdate = useCallback(async (data) => {
        if (!user || user.role !== 'patient') return;

        try {
            // Get fresh tokens periodically or on update
            const { data: tokensData } = await getMyTokens();
            const activeTokens = (tokensData.tokens || []).filter(t =>
                t.status === 'waiting' || t.status === 'serving'
            );

            const updatedDepartmentId = toId(data.departmentId);

            // Find tokens affected by this department update
            const myAffectedTokens = activeTokens.filter(t =>
                toId(t.department?._id || t.department) === updatedDepartmentId
            );

            if (myAffectedTokens.length === 0) return;

            for (const myToken of myAffectedTokens) {
                const safeWaiting = Array.isArray(data.waiting) ? data.waiting : [];
                const tokenId = toId(myToken._id);
                const nowServingId = toId(data.currentServing?._id || data.currentServing?.id || data.serving?._id || data.serving?.id);
                const isNowServing = nowServingId === tokenId;
                let newPosition;

                if (isNowServing) {
                    newPosition = 0;
                } else {
                    const pos = safeWaiting.findIndex(t => toId(t._id || t.id) === tokenId);
                    newPosition = pos !== -1 ? pos + 1 : null;
                }

                if (newPosition === null) continue;
                updateTokenPositionWithNotification(myToken, newPosition);
            }
        } catch (error) {
            console.error('[QueueMonitor] Update Error:', error);
        }
    }, [user, updateTokenPositionWithNotification]);

    // Function to sync tokens and join rooms
    const syncRooms = useCallback(async () => {
        if (!user || user.role !== 'patient' || !socketRef.current) return;

        // Rate limit sync
        const now = Date.now();
        if (now - lastSyncRef.current < 2000) return;
        lastSyncRef.current = now;

        try {
            const { data } = await getMyTokens();
            const activeTokens = (data.tokens || []).filter(t =>
                t.status === 'waiting' || t.status === 'serving'
            );

            const currentDepts = new Set(
                activeTokens
                    .map(t => toId(t.department?._id || t.department))
                    .filter(Boolean)
            );

            // Join new rooms
            currentDepts.forEach(deptId => {
                if (!monitoredDeptsRef.current.has(deptId)) {
                    socketRef.current.emit('join-department', deptId);
                    monitoredDeptsRef.current.add(deptId);
                    console.log(`[QueueMonitor] Joined new room: ${deptId}`);
                }
            });

            // Re-initialize positions for any new tokens
            for (const token of activeTokens) {
                if (positionsRef.current[token._id] === undefined) {
                    try {
                        const departmentId = toId(token.department?._id || token.department);
                        if (!departmentId) continue;

                        const { data: status } = await getQueueStatus(departmentId);
                        const waiting = Array.isArray(status.waiting) ? status.waiting : [];
                        if (token.status === 'serving') {
                            positionsRef.current[token._id] = 0;
                        } else {
                            const tokenId = toId(token._id);
                            const pos = waiting.findIndex(t => toId(t._id || t.id) === tokenId);
                            positionsRef.current[token._id] = pos !== -1 ? pos + 1 : token.tokenNumber;
                        }
                    } catch {
                        positionsRef.current[token._id] = token.tokenNumber || 1;
                    }
                }
            }

            // Fallback: if socket events are missed, detect progression via polling.
            for (const token of activeTokens) {
                const departmentId = toId(token.department?._id || token.department);
                const tokenId = toId(token._id);
                if (!departmentId || !tokenId) continue;

                try {
                    const { data: status } = await getQueueStatus(departmentId);
                    const waiting = Array.isArray(status.waiting) ? status.waiting : [];
                    const nowServingId = toId(status.currentServing?._id || status.currentServing?.id || status.serving?._id || status.serving?.id);

                    let newPosition = null;
                    if (nowServingId === tokenId) {
                        newPosition = 0;
                    } else {
                        const pos = waiting.findIndex(t => toId(t._id || t.id) === tokenId);
                        if (pos !== -1) {
                            newPosition = pos + 1;
                        }
                    }

                    updateTokenPositionWithNotification(token, newPosition);
                } catch {
                    // Ignore fallback polling error for this token.
                }
            }
        } catch (error) {
            console.error('[QueueMonitor] Sync Error:', error);
        }
    }, [user, updateTokenPositionWithNotification]);

    // Use a ref for the handler to keep the socket effect stable
    const updateHandlerRef = useRef(handleQueueUpdate);
    useEffect(() => {
        updateHandlerRef.current = handleQueueUpdate;
    }, [handleQueueUpdate]);

    // Socket Lifecycle
    useEffect(() => {
        if (!user || user.role !== 'patient') return;

        console.log('[QueueMonitor] Initializing socket connection...');
        socketRef.current = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
            transports: ['websocket', 'polling'],
            reconnection: true
        });

        const socket = socketRef.current;

        socket.on('connect', () => {
            isConnectedRef.current = true;
            monitoredDeptsRef.current.clear(); // Re-join rooms on reconnect
            syncRooms();
        });

        socket.on('disconnect', () => {
            isConnectedRef.current = false;
        });

        socket.on('queue-updated', (data) => {
            if (updateHandlerRef.current) {
                updateHandlerRef.current(data);
            }
        });

        const interval = setInterval(syncRooms, 15000); // Sync tokens every 15s

        return () => {
            clearInterval(interval);
            socket.off('queue-updated');
            socket.disconnect();
        };
    }, [user, syncRooms]); // Removed handleQueueUpdate from dependencies

    // Re-sync on route changes (catches new bookings immediately)
    useEffect(() => {
        syncRooms();
    }, [location.pathname, syncRooms]);

    return null;
};

export default QueueMonitor;

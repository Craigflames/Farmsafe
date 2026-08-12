import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
    FlatList,
    ScrollView,
    Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VLCPlayer } from 'react-native-vlc-media-player';
import AppFooter from '../components/AppFooter';
import { alertAPI, clearToken, clearUserProfile } from '../api';

const CAMERA_STREAMS_KEY = 'farmsafe_camera_streams';
const CAMERA_FORM_KEY = 'farmsafe_camera_form';
const STREAM_PAGE_OPTIONS = [2, 4];
const INLINE_VLC_OPTIONS = [
    '--rtsp-tcp',
    '--network-caching=700',
    '--live-caching=300',
    '--clock-jitter=0',
    '--clock-synchro=0',
    '--drop-late-frames',
    '--skip-frames',
];
const FULLSCREEN_VLC_OPTIONS = [
    '--rtsp-tcp',
    '--network-caching=350',
    '--live-caching=200',
    '--clock-jitter=0',
    '--clock-synchro=0',
    '--drop-late-frames',
    '--skip-frames',
];

const CAMERA_BRANDS = [
    {
        label: 'Custom',
        hostHint: '192.168.1.100',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/stream1',
            sub: '/stream2',
        },
    },
    {
        label: 'Hikvision',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/Streaming/Channels/101',
            sub: '/Streaming/Channels/102',
        },
    },
    {
        label: 'Dahua',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/cam/realmonitor?channel=1&subtype=0',
            sub: '/cam/realmonitor?channel=1&subtype=1',
        },
    },
    {
        label: 'Reolink',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/h264Preview_01_main',
            sub: '/h264Preview_01_sub',
        },
    },
    {
        label: 'Amcrest',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/cam/realmonitor?channel=1&subtype=0',
            sub: '/cam/realmonitor?channel=1&subtype=1',
        },
    },
    {
        label: 'Axis',
        hostHint: '192.168.1.x',
        defaultUser: 'root',
        pathByProfile: {
            main: '/axis-media/media.amp',
            sub: '/axis-media/media.amp',
        },
    },
    {
        label: 'Uniview',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/media/video1',
            sub: '/media/video2',
        },
    },
    {
        label: 'Hanwha',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/profile1/media.smp',
            sub: '/profile2/media.smp',
        },
    },
    {
        label: 'TP-Link Tapo',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/stream1',
            sub: '/stream2',
        },
    },
    {
        label: 'TP-Link Vigi',
        hostHint: '192.168.1.x',
        defaultUser: 'admin',
        pathByProfile: {
            main: '/stream1',
            sub: '/stream2',
        },
    },
];

const STREAM_PROFILE_OPTIONS = [
    { key: 'sub', label: 'Sub Stream' },
    { key: 'main', label: 'Main Stream' },
];

// Brands that support RTSP-based playback from SD card / NVR
const PLAYBACK_SUPPORTED = new Set(['Hikvision', 'Dahua', 'Amcrest', 'Axis', 'Uniview', 'Hanwha', 'TP-Link Vigi']);
const PLAYBACK_DURATIONS = [30, 60, 120, 240]; // minutes

function makeSavedCameraId() {
    return `cam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeSavedCameraEntry(entry, fallbackIndex = 0) {
    if (typeof entry === 'string') {
        return {
            id: makeSavedCameraId(),
            name: `Camera ${fallbackIndex + 1}`,
            url: entry,
        };
    }

    if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string') {
        return null;
    }

    return {
        id: entry.id || makeSavedCameraId(),
        name: (entry.name || `Camera ${fallbackIndex + 1}`).toString(),
        url: entry.url,
        snapshotUrl: typeof entry.snapshotUrl === 'string' ? entry.snapshotUrl : '',
    };
}

function padZ(n) { return String(n).padStart(2, '0'); }

function buildPlaybackUrl(brandLabel, liveUrl, date, time, durationMins) {
    if (!date || !time) return null;
    const [year, month, day] = date.split('-');
    const [hour, min] = time.split(':');
    if (!year || !month || !day || !hour || !min) return null;

    const startMs = new Date(`${date}T${time}:00`).getTime();
    const endMs = startMs + durationMins * 60000;
    const endDt = new Date(endMs);

    const hikStart = `${year}${month}${day}T${hour}${min}00Z`;
    const hikEnd = `${endDt.getFullYear()}${padZ(endDt.getMonth() + 1)}${padZ(endDt.getDate())}T${padZ(endDt.getHours())}${padZ(endDt.getMinutes())}00Z`;

    const dahuaStart = `${year}-${month}-${day}%20${hour}:${min}:00`;
    const dahuaEnd = `${endDt.getFullYear()}-${padZ(endDt.getMonth() + 1)}-${padZ(endDt.getDate())}%20${padZ(endDt.getHours())}:${padZ(endDt.getMinutes())}:00`;

    switch (brandLabel) {
        case 'Hikvision':
            return liveUrl
                .replace('/Channels/', '/tracks/')
                .replace('/channels/', '/tracks/') +
                `?starttime=${hikStart}&endtime=${hikEnd}`;

        case 'Dahua':
        case 'Amcrest':
            return liveUrl
                .replace('realmonitor', 'playback')
                .replace('subtype=1', 'subtype=0') +
                `&starttime=${dahuaStart}&endtime=${dahuaEnd}`;

        case 'Axis':
            return liveUrl + `?starttime=${hikStart}&endtime=${hikEnd}`;

        case 'Uniview':
            return liveUrl
                .replace('video2', 'video1') +
                `?starttime=${hikStart}&endtime=${hikEnd}`;

        case 'Hanwha':
            return liveUrl + `?starttime=${hikStart}&endtime=${hikEnd}`;

        case 'TP-Link Vigi':
            return liveUrl
                .replace('stream2', 'stream1') +
                `?starttime=${hikStart}&endtime=${hikEnd}`;

        default:
            return null;
    }
}

export default function CameraStreamScreen({ onLogout }) {
    const [cameraIp, setCameraIp] = useState('');
    const [cameraPort, setCameraPort] = useState('554');
    const [cameraUsername, setCameraUsername] = useState('admin');
    const [cameraPassword, setCameraPassword] = useState('');
    const [selectedProfile, setSelectedProfile] = useState('sub');
    const [savedStreams, setSavedStreams] = useState([]);
    const [activeStreams, setActiveStreams] = useState([]);
    const [streamPageSize, setStreamPageSize] = useState(4);
    const [streamPageIndex, setStreamPageIndex] = useState(0);
    const [selectedBrand, setSelectedBrand] = useState(0); // index into CAMERA_BRANDS
    const [viewMode, setViewMode] = useState('live'); // 'live' | 'playback'
    const [playbackDate, setPlaybackDate] = useState('');
    const [playbackTime, setPlaybackTime] = useState('');
    const [playbackDuration, setPlaybackDuration] = useState(60);
    const [fullScreenStream, setFullScreenStream] = useState(null);
    const [snapshotEnabled, setSnapshotEnabled] = useState(false);
    const [savingSnapshotPreference, setSavingSnapshotPreference] = useState(false);

    const buildSnapshotUrlFromCameraDetails = () => {
        const normalizedHost = (cameraIp || '').trim().replace(/^https?:\/\//i, '').replace(/^rtsp:\/\//i, '').replace(/\/$/, '');
        const normalizedPort = (cameraPort || '').trim();
        const user = (cameraUsername || '').trim();
        const pass = (cameraPassword || '').trim();

        if (!normalizedHost || !user || !pass) {
            return null;
        }

        const hostWithPort = normalizedPort && normalizedPort !== '80'
            ? `${normalizedHost}:${normalizedPort}`
            : normalizedHost;

        const encodedUser = encodeURIComponent(user);
        const encodedPass = encodeURIComponent(pass);
        const brand = CAMERA_BRANDS[selectedBrand]?.label;

        switch (brand) {
            case 'Hikvision':
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/ISAPI/Streaming/channels/101/picture`;
            case 'Dahua':
            case 'Amcrest':
            case 'TP-Link Vigi':
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/cgi-bin/snapshot.cgi?channel=1`;
            case 'Reolink':
                return `http://${hostWithPort}/cgi-bin/api.cgi?cmd=Snap&channel=0&rs=farmsafe&user=${encodedUser}&password=${encodedPass}`;
            case 'Axis':
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/axis-cgi/jpg/image.cgi`;
            case 'Uniview':
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/snap.jpg`;
            case 'Hanwha':
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/stw-cgi/video.cgi?msubmenu=snapshot&action=view`;
            case 'TP-Link Tapo':
            case 'Custom':
            default:
                return `http://${encodedUser}:${encodedPass}@${hostWithPort}/snapshot.jpg`;
        }
    };

    const buildSnapshotUrlList = (streams, includeCurrentSnapshot = false) => {
        const urls = [];

        if (Array.isArray(streams)) {
            streams.forEach((entry) => {
                const value = (entry?.snapshotUrl || '').trim();
                if (/^https?:\/\//i.test(value)) {
                    urls.push(value);
                }
            });
        }

        if (includeCurrentSnapshot) {
            const current = snapshotEnabled ? buildSnapshotUrlFromCameraDetails() : null;
            if (current && /^https?:\/\//i.test(current)) {
                urls.push(current);
            }
        }

        return Array.from(new Set(urls));
    };

    const syncSnapshotUrlsForAlerts = async (snapshotUrls) => {
        const settingsResponse = await alertAPI.getSettings();
        const currentContacts = settingsResponse.data?.contacts || [];
        await alertAPI.updateSettings(currentContacts, snapshotUrls);
    };

    const saveCameraFormState = async (nextState) => {
        await AsyncStorage.setItem(CAMERA_FORM_KEY, JSON.stringify(nextState));
    };

    const loadCameraFormState = async () => {
        const raw = await AsyncStorage.getItem(CAMERA_FORM_KEY);

        if (!raw) {
            return;
        }

        try {
            const parsed = JSON.parse(raw);

            const brandIndex = Number.isInteger(parsed.selectedBrand)
                ? Math.min(Math.max(parsed.selectedBrand, 0), CAMERA_BRANDS.length - 1)
                : 0;

            setSelectedBrand(brandIndex);
            setCameraIp(typeof parsed.cameraIp === 'string' ? parsed.cameraIp : '');
            setCameraPort(typeof parsed.cameraPort === 'string' ? parsed.cameraPort : '554');
            setCameraUsername(typeof parsed.cameraUsername === 'string' ? parsed.cameraUsername : 'admin');
            setCameraPassword(typeof parsed.cameraPassword === 'string' ? parsed.cameraPassword : '');
            setSelectedProfile(parsed.selectedProfile === 'main' ? 'main' : 'sub');
            setViewMode(parsed.viewMode === 'playback' ? 'playback' : 'live');
            setPlaybackDate(typeof parsed.playbackDate === 'string' ? parsed.playbackDate : '');
            setPlaybackTime(typeof parsed.playbackTime === 'string' ? parsed.playbackTime : '');
            setPlaybackDuration(
                Number.isInteger(parsed.playbackDuration) ? parsed.playbackDuration : 60
            );
            const legacySnapshotUrl = typeof parsed.snapshotUrl === 'string' ? parsed.snapshotUrl.trim() : '';
            setSnapshotEnabled(
                typeof parsed.snapshotEnabled === 'boolean'
                    ? parsed.snapshotEnabled
                    : Boolean(legacySnapshotUrl)
            );
        } catch (error) {
            // Ignore malformed saved camera form data.
        }
    };

    const handleSaveCameraDetails = async () => {
        await saveCameraFormState({
            cameraIp,
            cameraPort,
            cameraUsername,
            cameraPassword,
            selectedProfile,
            selectedBrand,
            viewMode,
            playbackDate,
            playbackTime,
            playbackDuration,
            snapshotEnabled,
        });
        Alert.alert('Saved', 'Camera details saved to this device.');
    };

    const saveSnapshotUrlForAlerts = async () => {
        if (snapshotEnabled && !buildSnapshotUrlFromCameraDetails()) {
            Alert.alert('Missing Info', 'Enter camera IP, username, and password first.');
            return;
        }

        setSavingSnapshotPreference(true);
        try {
            const snapshotUrls = buildSnapshotUrlList(savedStreams, true);
            await syncSnapshotUrlsForAlerts(snapshotUrls);
            Alert.alert('Saved', snapshotEnabled
                ? 'Snapshot is enabled for this camera and synced for alerts.'
                : 'Snapshot is disabled for this camera and synced for alerts.');
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || 'Could not save snapshot setting.');
        } finally {
            setSavingSnapshotPreference(false);
        }
    };

    const selectBrand = (index) => {
        setSelectedBrand(index);
        setCameraUsername(CAMERA_BRANDS[index].defaultUser || 'admin');
    };

    const buildMaskedPreviewUrl = () => {
        const normalizedHost = (cameraIp || '').trim().replace(/^rtsp:\/\//i, '').replace(/\/$/, '');
        const normalizedPort = (cameraPort || '').trim() || '554';
        const user = (cameraUsername || '').trim();

        if (!normalizedHost || !user) {
            return '';
        }

        const brand = CAMERA_BRANDS[selectedBrand];
        const suffix = brand.pathByProfile[selectedProfile] || brand.pathByProfile.sub;
        const maskedPass = (cameraPassword || '').trim() ? '******' : '<password>';

        return `rtsp://${user}:${maskedPass}@${normalizedHost}:${normalizedPort}${suffix}`;
    };

    const buildLiveStreamUrl = () => {
        const normalizedHost = (cameraIp || '').trim().replace(/^rtsp:\/\//i, '').replace(/\/$/, '');
        const normalizedPort = (cameraPort || '').trim() || '554';
        const user = (cameraUsername || '').trim();
        const pass = (cameraPassword || '').trim();

        if (!normalizedHost) {
            return { error: 'Please enter camera IP address or hostname.' };
        }

        if (!user || !pass) {
            return { error: 'Please enter camera username and password.' };
        }

        const brand = CAMERA_BRANDS[selectedBrand];
        const suffix = brand.pathByProfile[selectedProfile] || brand.pathByProfile.sub;

        const encodedUser = encodeURIComponent(user);
        const encodedPass = encodeURIComponent(pass);
        const url = `rtsp://${encodedUser}:${encodedPass}@${normalizedHost}:${normalizedPort}${suffix}`;
        return { url };
    };

    useEffect(() => {
        loadSavedStreams();
        loadCameraFormState();
    }, []);

    useEffect(() => {
        saveCameraFormState({
            cameraIp,
            cameraPort,
            cameraUsername,
            cameraPassword,
            selectedProfile,
            selectedBrand,
            viewMode,
            playbackDate,
            playbackTime,
            playbackDuration,
            snapshotEnabled,
        });
    }, [
        cameraIp,
        cameraPort,
        cameraUsername,
        cameraPassword,
        selectedProfile,
        selectedBrand,
        viewMode,
        playbackDate,
        playbackTime,
        playbackDuration,
        snapshotEnabled,
    ]);

    useEffect(() => {
        const totalPages = Math.max(1, Math.ceil(activeStreams.length / streamPageSize));
        if (streamPageIndex >= totalPages) {
            setStreamPageIndex(totalPages - 1);
        }
    }, [activeStreams.length, streamPageSize, streamPageIndex]);

    const loadSavedStreams = async () => {
        const raw = await AsyncStorage.getItem(CAMERA_STREAMS_KEY);

        if (!raw) {
            setSavedStreams([]);
            return;
        }

        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                setSavedStreams([]);
                return;
            }

            const normalized = parsed
                .map((entry, index) => normalizeSavedCameraEntry(entry, index))
                .filter(Boolean)
                .slice(0, 10);

            setSavedStreams(normalized);

            const requiresMigration = normalized.some((entry, index) => {
                const source = parsed[index];
                return typeof source === 'string' || !source?.id || !source?.name;
            });

            if (requiresMigration) {
                await AsyncStorage.setItem(CAMERA_STREAMS_KEY, JSON.stringify(normalized));
            }
        } catch (error) {
            setSavedStreams([]);
        }
    };

    const saveStreams = async (nextStreams) => {
        setSavedStreams(nextStreams);
        await AsyncStorage.setItem(CAMERA_STREAMS_KEY, JSON.stringify(nextStreams));
    };

    const startStreamFromUrl = (url) => {
        const normalizedUrl = url.trim();

        if (!normalizedUrl) {
            Alert.alert('Missing URL', 'Please enter an RTSP camera URL.');
            return;
        }

        if (!normalizedUrl.toLowerCase().startsWith('rtsp://')) {
            Alert.alert('Invalid URL', 'Camera stream URL must start with rtsp://');
            return;
        }

        if (activeStreams.includes(normalizedUrl)) {
            Alert.alert('Already Running', 'This stream is already active.');
            return;
        }

        setActiveStreams((prev) => {
            const next = [...prev, normalizedUrl];
            const totalPages = Math.max(1, Math.ceil(next.length / streamPageSize));
            setStreamPageIndex(totalPages - 1);
            return next;
        });
    };

    const startStream = () => {
        const liveUrlResult = buildLiveStreamUrl();
        if (liveUrlResult.error) {
            Alert.alert('Missing Info', liveUrlResult.error);
            return;
        }

        if (viewMode === 'playback') {
            const brand = CAMERA_BRANDS[selectedBrand];
            if (!PLAYBACK_SUPPORTED.has(brand.label)) {
                Alert.alert(
                    'Not Supported',
                    `${brand.label} cameras do not expose RTSP playback. Use the manufacturer's app to view SD card recordings.`
                );
                return;
            }
            const url = buildPlaybackUrl(brand.label, liveUrlResult.url, playbackDate, playbackTime, playbackDuration);
            if (!url) {
                Alert.alert('Missing Info', 'Please enter a valid date (YYYY-MM-DD) and time (HH:MM) for playback.');
                return;
            }
            startStreamFromUrl(url);
        } else {
            startStreamFromUrl(liveUrlResult.url);
        }
    };

    const addCurrentUrlToSaved = async () => {
        const built = buildLiveStreamUrl();
        if (built.error) {
            Alert.alert('Missing Info', built.error);
            return;
        }

        const value = built.url;

        if (!value.toLowerCase().startsWith('rtsp://')) {
            Alert.alert('Invalid URL', 'Camera stream URL must start with rtsp://');
            return;
        }

        if (savedStreams.some((entry) => entry.url === value)) {
            Alert.alert('Saved', 'This camera URL is already saved.');
            return;
        }

        const generatedSnapshotUrl = snapshotEnabled ? buildSnapshotUrlFromCameraDetails() : '';
        if (snapshotEnabled && !generatedSnapshotUrl) {
            Alert.alert('Missing Info', 'Enter camera IP, username, and password to enable snapshots.');
            return;
        }

        const nextStreams = [
            {
                id: makeSavedCameraId(),
                name: `Camera ${savedStreams.length + 1}`,
                url: value,
                snapshotUrl: generatedSnapshotUrl,
            },
            ...savedStreams,
        ].slice(0, 10);
        await saveStreams(nextStreams);

        try {
            const snapshotUrls = buildSnapshotUrlList(nextStreams);
            await syncSnapshotUrlsForAlerts(snapshotUrls);
            Alert.alert('Saved', 'Camera and snapshot settings saved.');
        } catch (error) {
            Alert.alert('Saved', 'Camera saved locally, but snapshot sync failed.');
        }
    };

    const renameSavedStream = async (cameraId) => {
        const selected = savedStreams.find((item) => item.id === cameraId);

        if (!selected) {
            return;
        }

        if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
            Alert.prompt(
                'Rename Camera',
                'Enter a new name for this saved camera.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Save',
                        onPress: async (newName) => {
                            const trimmedName = (newName || '').trim();
                            if (!trimmedName) {
                                return;
                            }

                            const nextStreams = savedStreams.map((item) =>
                                item.id === cameraId ? { ...item, name: trimmedName } : item
                            );
                            await saveStreams(nextStreams);
                        },
                    },
                ],
                'plain-text',
                selected.name
            );
            return;
        }

        Alert.alert('Rename unavailable', 'Renaming is currently available on iOS.');
    };

    const removeSavedStream = async (cameraId) => {
        const target = savedStreams.find((item) => item.id === cameraId);
        const nextStreams = savedStreams.filter((item) => item.id !== cameraId);
        await saveStreams(nextStreams);

        try {
            const snapshotUrls = buildSnapshotUrlList(nextStreams);
            await syncSnapshotUrlsForAlerts(snapshotUrls);
        } catch (error) {
            Alert.alert('Warning', 'Camera removed, but snapshot settings could not be synced.');
        }

        if (target?.url) {
            setActiveStreams((prev) => prev.filter((item) => item !== target.url));
        }
    };

    const stopStream = (url) => {
        setActiveStreams((prev) => prev.filter((item) => item !== url));

        if (fullScreenStream === url) {
            setFullScreenStream(null);
        }
    };

    const stopAllStreams = () => {
        setActiveStreams([]);
        setStreamPageIndex(0);
        setFullScreenStream(null);
    };

    const handleLogout = async () => {
        setActiveStreams([]);
        await clearToken();
        await clearUserProfile();
        onLogout();
    };

    const previewUrl = buildMaskedPreviewUrl();
    const previewProfileLabel = selectedProfile === 'main' ? 'Main Stream' : 'Sub Stream';
    const totalStreamPages = Math.max(1, Math.ceil(activeStreams.length / streamPageSize));
    const visibleStreamPage = Math.min(streamPageIndex, totalStreamPages - 1);
    const pagedStart = visibleStreamPage * streamPageSize;
    const pagedStreams = activeStreams.slice(pagedStart, pagedStart + streamPageSize);

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <View style={styles.header}>
                <Text style={styles.title}>CCTV RTSP Stream</Text>
                <TouchableOpacity onPress={handleLogout}>
                    <Text style={styles.logoutBtn}>Logout</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.content}
                contentContainerStyle={styles.contentContainer}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.card}>
                    {/* Mode toggle */}
                    <View style={styles.modeToggle}>
                        {['live', 'playback'].map((mode) => (
                            <TouchableOpacity
                                key={mode}
                                style={[styles.modeChip, viewMode === mode && styles.modeChipActive]}
                                onPress={() => setViewMode(mode)}
                            >
                                <Text style={[styles.modeChipText, viewMode === mode && styles.modeChipTextActive]}>
                                    {mode === 'live' ? '⏵  Live' : '⏴  Playback'}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.label}>Camera Brand</Text>
                    <FlatList
                        data={CAMERA_BRANDS}
                        horizontal
                        keyExtractor={(_, i) => String(i)}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.brandRow}
                        renderItem={({ item, index }) => (
                            <TouchableOpacity
                                style={[
                                    styles.brandChip,
                                    selectedBrand === index && styles.brandChipActive,
                                ]}
                                onPress={() => selectBrand(index)}
                            >
                                <Text
                                    style={[
                                        styles.brandChipText,
                                        selectedBrand === index && styles.brandChipTextActive,
                                    ]}
                                >
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        )}
                    />

                    <Text style={[styles.label, { marginTop: 12 }]}>Camera Details</Text>
                    <View style={styles.inputRow}>
                        <TextInput
                            style={[styles.input, styles.inputHalf]}
                            placeholder={`IP / Host (e.g. ${CAMERA_BRANDS[selectedBrand].hostHint})`}
                            value={cameraIp}
                            onChangeText={setCameraIp}
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        <TextInput
                            style={[styles.input, styles.inputPort]}
                            placeholder="Port"
                            value={cameraPort}
                            onChangeText={setCameraPort}
                            keyboardType="number-pad"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                    </View>

                    <View style={styles.inputRow}>
                        <TextInput
                            style={[styles.input, styles.inputHalf]}
                            placeholder="Username"
                            value={cameraUsername}
                            onChangeText={setCameraUsername}
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        <TextInput
                            style={[styles.input, styles.inputHalf]}
                            placeholder="Password"
                            value={cameraPassword}
                            onChangeText={setCameraPassword}
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                    </View>

                    <Text style={[styles.label, { marginTop: 8 }]}>Attach snapshot to alerts for this camera?</Text>
                    <View style={styles.limitRow}>
                        <TouchableOpacity
                            style={[styles.limitChip, snapshotEnabled && styles.limitChipActive]}
                            onPress={() => setSnapshotEnabled(true)}
                        >
                            <Text style={[styles.limitChipText, snapshotEnabled && styles.limitChipTextActive]}>Yes</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.limitChip, !snapshotEnabled && styles.limitChipActive]}
                            onPress={() => setSnapshotEnabled(false)}
                        >
                            <Text style={[styles.limitChipText, !snapshotEnabled && styles.limitChipTextActive]}>No</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.helperText}>
                        Snapshot URL is auto-generated from your camera details when this is set to Yes.
                    </Text>

                    <Text style={styles.limitLabel}>Stream Option</Text>
                    <View style={styles.limitRow}>
                        {STREAM_PROFILE_OPTIONS.map((option) => (
                            <TouchableOpacity
                                key={option.key}
                                style={[styles.limitChip, selectedProfile === option.key && styles.limitChipActive]}
                                onPress={() => setSelectedProfile(option.key)}
                            >
                                <Text style={[styles.limitChipText, selectedProfile === option.key && styles.limitChipTextActive]}>
                                    {option.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.helperText}>RTSP link is generated automatically from your brand + credentials.</Text>

                    {previewUrl ? (
                        <View style={styles.previewBox}>
                            <Text style={styles.previewLabel}>Generated RTSP Preview</Text>
                            <Text numberOfLines={2} style={styles.previewValue}>{previewUrl}</Text>
                            <Text style={styles.previewMeta}>
                                Brand: {CAMERA_BRANDS[selectedBrand].label}  |  Stream: {previewProfileLabel}
                            </Text>
                        </View>
                    ) : null}

                    {viewMode === 'playback' && (
                        <View style={styles.playbackSection}>
                            {!PLAYBACK_SUPPORTED.has(CAMERA_BRANDS[selectedBrand].label) && (
                                <View style={styles.playbackWarning}>
                                    <Text style={styles.playbackWarningText}>
                                        ⚠  {CAMERA_BRANDS[selectedBrand].label} does not support RTSP playback. Use the manufacturer's app instead.
                                    </Text>
                                </View>
                            )}
                            <View style={styles.playbackRow}>
                                <View style={styles.playbackField}>
                                    <Text style={styles.playbackFieldLabel}>Date</Text>
                                    <TextInput
                                        style={styles.playbackInput}
                                        placeholder="YYYY-MM-DD"
                                        value={playbackDate}
                                        onChangeText={setPlaybackDate}
                                        keyboardType="numbers-and-punctuation"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                    />
                                </View>
                                <View style={styles.playbackField}>
                                    <Text style={styles.playbackFieldLabel}>Start Time</Text>
                                    <TextInput
                                        style={styles.playbackInput}
                                        placeholder="HH:MM"
                                        value={playbackTime}
                                        onChangeText={setPlaybackTime}
                                        keyboardType="numbers-and-punctuation"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                    />
                                </View>
                            </View>
                            <Text style={styles.playbackFieldLabel}>Duration</Text>
                            <View style={styles.limitRow}>
                                {PLAYBACK_DURATIONS.map((d) => (
                                    <TouchableOpacity
                                        key={d}
                                        style={[styles.limitChip, playbackDuration === d && styles.limitChipActive]}
                                        onPress={() => setPlaybackDuration(d)}
                                    >
                                        <Text style={[styles.limitChipText, playbackDuration === d && styles.limitChipTextActive]}>
                                            {d < 60 ? `${d}m` : `${d / 60}h`}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    )}

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            style={styles.secondaryButton}
                            onPress={saveSnapshotUrlForAlerts}
                            disabled={savingSnapshotPreference}
                        >
                            <Text style={styles.secondaryButtonText}>
                                {savingSnapshotPreference ? 'Saving...' : 'Save Snapshot Setting'}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.secondaryButton} onPress={handleSaveCameraDetails}>
                            <Text style={styles.secondaryButtonText}>Save Details</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.secondaryButton} onPress={addCurrentUrlToSaved}>
                            <Text style={styles.secondaryButtonText}>Save Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.button} onPress={startStream}>
                            <Text style={styles.buttonText}>Start Stream</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.limitWrap}>
                        <Text style={styles.limitLabel}>Cameras Per Page</Text>
                        <View style={styles.limitRow}>
                            {STREAM_PAGE_OPTIONS.map((option) => (
                                <TouchableOpacity
                                    key={option}
                                    style={[
                                        styles.limitChip,
                                        streamPageSize === option && styles.limitChipActive,
                                    ]}
                                    onPress={() => {
                                        setStreamPageSize(option);
                                        setStreamPageIndex(0);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.limitChipText,
                                            streamPageSize === option && styles.limitChipTextActive,
                                        ]}
                                    >
                                        {option} per page
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </View>

                <View style={styles.playerCard}>
                    <View style={styles.playerHeaderRow}>
                        <Text style={styles.playerTitle}>
                            Live Streams ({activeStreams.length} total)
                        </Text>
                        {activeStreams.length > 0 ? (
                            <TouchableOpacity onPress={stopAllStreams}>
                                <Text style={styles.stopAllText}>Stop All</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {activeStreams.length > 0 ? (
                        <>
                            <View style={styles.paginationRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.paginationButton,
                                        visibleStreamPage <= 0 && styles.paginationButtonDisabled,
                                    ]}
                                    onPress={() => setStreamPageIndex((prev) => Math.max(0, prev - 1))}
                                    disabled={visibleStreamPage <= 0}
                                >
                                    <Text style={styles.paginationButtonText}>Prev</Text>
                                </TouchableOpacity>

                                <Text style={styles.paginationText}>
                                    Page {visibleStreamPage + 1} / {totalStreamPages}
                                </Text>

                                <TouchableOpacity
                                    style={[
                                        styles.paginationButton,
                                        visibleStreamPage >= totalStreamPages - 1 && styles.paginationButtonDisabled,
                                    ]}
                                    onPress={() =>
                                        setStreamPageIndex((prev) => Math.min(totalStreamPages - 1, prev + 1))
                                    }
                                    disabled={visibleStreamPage >= totalStreamPages - 1}
                                >
                                    <Text style={styles.paginationButtonText}>Next</Text>
                                </TouchableOpacity>
                            </View>

                            <FlatList
                                data={pagedStreams}
                                horizontal
                                keyExtractor={(item) => item}
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.streamList}
                                renderItem={({ item, index }) => (
                                    <View style={styles.streamItem}>
                                        <View style={styles.streamItemHeader}>
                                            <Text style={styles.streamItemTitle}>Camera {pagedStart + index + 1}</Text>
                                            <TouchableOpacity onPress={() => stopStream(item)}>
                                                <Text style={styles.streamStopText}>Stop</Text>
                                            </TouchableOpacity>
                                        </View>
                                        <TouchableOpacity
                                            activeOpacity={0.9}
                                            onPress={() => setFullScreenStream(item)}
                                        >
                                            {fullScreenStream === item ? (
                                                <View style={[styles.player, styles.playerPausedWrap]}>
                                                    <Text style={styles.playerPausedText}>Full-screen mode active</Text>
                                                </View>
                                            ) : (
                                                <VLCPlayer
                                                    style={styles.player}
                                                    source={{
                                                        uri: item,
                                                        initOptions: INLINE_VLC_OPTIONS,
                                                    }}
                                                    autoplay
                                                    onError={() => {
                                                        Alert.alert('Stream Error', `Could not open stream: ${item}`);
                                                    }}
                                                />
                                            )}
                                        </TouchableOpacity>
                                        <Text style={styles.fullScreenHint}>Tap stream for full screen</Text>
                                        <Text numberOfLines={1} style={styles.streamUrl}>
                                            {item}
                                        </Text>
                                    </View>
                                )}
                            />
                        </>
                    ) : (
                        <Text style={styles.placeholderText}>
                            Enter camera details, choose Stream Option, then tap Start Stream.
                        </Text>
                    )}
                </View>

                <View style={styles.savedCard}>
                    <Text style={styles.savedTitle}>Saved Cameras</Text>
                    {savedStreams.length === 0 ? (
                        <Text style={styles.savedEmpty}>No saved camera URLs yet.</Text>
                    ) : (
                        <FlatList
                            data={savedStreams}
                            keyExtractor={(item) => item.id}
                            scrollEnabled={false}
                            renderItem={({ item }) => (
                                <View style={styles.savedItem}>
                                    <Text numberOfLines={1} style={styles.savedItemText}>
                                        {item.name}
                                    </Text>
                                    <Text numberOfLines={1} style={styles.savedMetaText}>
                                        {item.snapshotUrl ? 'Snapshot: Yes' : 'Snapshot: No'}
                                    </Text>
                                    <View style={styles.savedActionRow}>
                                        <TouchableOpacity
                                            style={styles.savedStartBtn}
                                            onPress={() => {
                                                startStreamFromUrl(item.url);
                                            }}
                                        >
                                            <Text style={styles.savedStartBtnText}>Start</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.savedRenameBtn}
                                            onPress={() => renameSavedStream(item.id)}
                                        >
                                            <Text style={styles.savedRenameBtnText}>Rename</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.removeBtn}
                                            onPress={() => removeSavedStream(item.id)}
                                        >
                                            <Text style={styles.removeBtnText}>Remove</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}
                        />
                    )}
                </View>

                <AppFooter />
            </ScrollView>

            <Modal
                visible={Boolean(fullScreenStream)}
                animationType="fade"
                onRequestClose={() => setFullScreenStream(null)}
            >
                <View style={styles.fullScreenWrap}>
                    {fullScreenStream ? (
                        <VLCPlayer
                            style={styles.fullScreenPlayer}
                            source={{
                                uri: fullScreenStream,
                                initOptions: FULLSCREEN_VLC_OPTIONS,
                            }}
                            autoplay
                            onError={() => {
                                Alert.alert('Stream Error', `Could not open stream: ${fullScreenStream}`);
                            }}
                        />
                    ) : null}

                    <TouchableOpacity
                        style={styles.fullScreenCloseBtn}
                        onPress={() => setFullScreenStream(null)}
                    >
                        <Text style={styles.fullScreenCloseText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </Modal>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#e5efe8',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 40,
        paddingBottom: 20,
        backgroundColor: '#fff',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#0f341c',
    },
    logoutBtn: {
        color: '#e74c3c',
        fontSize: 14,
        fontWeight: '600',
    },
    content: {
        flex: 1,
        padding: 20,
    },
    contentContainer: {
        paddingBottom: 28,
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 20,
        marginBottom: 12,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
    },
    input: {
        borderWidth: 1,
        borderColor: '#b8d0bf',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
        fontSize: 14,
        backgroundColor: '#f2f8f4',
    },
    inputRow: {
        flexDirection: 'row',
        gap: 10,
    },
    inputHalf: {
        flex: 1,
    },
    inputPort: {
        width: 88,
    },
    helperText: {
        marginTop: 8,
        marginBottom: 10,
        fontSize: 12,
        color: '#4c6754',
    },
    previewBox: {
        backgroundColor: '#f2f8f4',
        borderWidth: 1,
        borderColor: '#c8d9cf',
        borderRadius: 10,
        padding: 10,
        marginBottom: 12,
    },
    previewLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#245234',
        marginBottom: 4,
    },
    previewValue: {
        fontSize: 12,
        color: '#2f4f3a',
    },
    previewMeta: {
        marginTop: 6,
        fontSize: 11,
        color: '#4c6754',
        fontWeight: '600',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 10,
    },
    button: {
        flex: 1,
        backgroundColor: '#1f6b32',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    buttonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    secondaryButton: {
        flex: 1,
        backgroundColor: '#d5e6db',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    secondaryButtonText: {
        color: '#1f6b32',
        fontSize: 14,
        fontWeight: '600',
    },
    limitWrap: {
        marginTop: 12,
    },
    limitLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#244d31',
        marginBottom: 8,
    },
    limitRow: {
        flexDirection: 'row',
        gap: 8,
    },
    limitChip: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#b8d0bf',
        backgroundColor: '#f2f8f4',
    },
    limitChipActive: {
        backgroundColor: '#1f6b32',
        borderColor: '#1f6b32',
    },
    limitChipText: {
        color: '#245234',
        fontSize: 12,
        fontWeight: '700',
    },
    limitChipTextActive: {
        color: '#fff',
    },
    brandRow: {
        paddingVertical: 2,
        gap: 8,
    },
    brandChip: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#b8d0bf',
        backgroundColor: '#f2f8f4',
        marginRight: 8,
    },
    brandChipActive: {
        backgroundColor: '#1f6b32',
        borderColor: '#1f6b32',
    },
    brandChipText: {
        color: '#245234',
        fontSize: 12,
        fontWeight: '700',
    },
    brandChipTextActive: {
        color: '#fff',
    },
    modeToggle: {
        flexDirection: 'row',
        backgroundColor: '#d5e6db',
        borderRadius: 12,
        padding: 4,
        marginBottom: 14,
        gap: 4,
    },
    modeChip: {
        flex: 1,
        paddingVertical: 9,
        borderRadius: 9,
        alignItems: 'center',
    },
    modeChipActive: {
        backgroundColor: '#fff',
    },
    modeChipText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#4c6754',
    },
    modeChipTextActive: {
        color: '#1f6b32',
    },
    playbackSection: {
        marginTop: 12,
        marginBottom: 4,
    },
    playbackWarning: {
        backgroundColor: '#fff8e1',
        borderRadius: 10,
        padding: 10,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#f0c040',
    },
    playbackWarningText: {
        color: '#7a5c00',
        fontSize: 12,
        lineHeight: 18,
    },
    playbackRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 12,
    },
    playbackField: {
        flex: 1,
    },
    playbackFieldLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#244d31',
        marginBottom: 6,
    },
    playbackInput: {
        borderWidth: 1,
        borderColor: '#b8d0bf',
        borderRadius: 10,
        padding: 10,
        fontSize: 13,
        backgroundColor: '#f2f8f4',
        color: '#0f341c',
    },
    playerCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        minHeight: 250,
        justifyContent: 'flex-start',
    },
    playerHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    playerTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f341c',
    },
    stopAllText: {
        color: '#b42318',
        fontSize: 12,
        fontWeight: '700',
    },
    paginationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
        gap: 8,
    },
    paginationButton: {
        backgroundColor: '#d5e6db',
        borderRadius: 8,
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    paginationButtonDisabled: {
        opacity: 0.5,
    },
    paginationButtonText: {
        color: '#1f6b32',
        fontSize: 12,
        fontWeight: '700',
    },
    paginationText: {
        color: '#245234',
        fontSize: 12,
        fontWeight: '700',
    },
    streamList: {
        paddingBottom: 4,
    },
    streamItem: {
        width: 250,
        backgroundColor: '#f2f8f4',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#cadecf',
        padding: 10,
        marginRight: 10,
    },
    streamItemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    streamItemTitle: {
        color: '#0f341c',
        fontSize: 12,
        fontWeight: '700',
    },
    streamStopText: {
        color: '#b42318',
        fontSize: 12,
        fontWeight: '700',
    },
    player: {
        width: '100%',
        height: 130,
        backgroundColor: '#000',
        borderRadius: 10,
    },
    streamUrl: {
        marginTop: 8,
        color: '#4b5b51',
        fontSize: 11,
    },
    playerPausedWrap: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    playerPausedText: {
        color: '#c7d2ca',
        fontSize: 12,
        fontWeight: '700',
    },
    fullScreenHint: {
        marginTop: 8,
        color: '#245234',
        fontSize: 11,
        fontWeight: '700',
    },
    placeholderText: {
        color: '#677084',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    savedCard: {
        flex: 1,
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
    },
    savedTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f341c',
        marginBottom: 10,
    },
    savedEmpty: {
        color: '#6e778b',
        fontSize: 13,
    },
    savedItem: {
        flexDirection: 'column',
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#cadecf',
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: '#f8fcf9',
    },
    savedItemText: {
        color: '#374056',
        fontSize: 12,
        paddingTop: 10,
        paddingBottom: 6,
        paddingHorizontal: 12,
    },
    savedMetaText: {
        color: '#4c6754',
        fontSize: 12,
        paddingHorizontal: 12,
        paddingBottom: 4,
    },
    savedActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 8,
        paddingHorizontal: 10,
        paddingBottom: 10,
    },
    savedStartBtn: {
        backgroundColor: '#1f6b32',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 14,
    },
    savedStartBtnText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
    savedRenameBtn: {
        backgroundColor: '#d5e6db',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    savedRenameBtnText: {
        color: '#1f6b32',
        fontSize: 12,
        fontWeight: '700',
    },
    removeBtn: {
        backgroundColor: '#fdecea',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    removeBtnText: {
        color: '#b42318',
        fontSize: 12,
        fontWeight: '600',
    },
    fullScreenWrap: {
        flex: 1,
        backgroundColor: '#000',
        justifyContent: 'center',
        alignItems: 'center',
    },
    fullScreenPlayer: {
        width: '100%',
        height: '100%',
        backgroundColor: '#000',
    },
    fullScreenCloseBtn: {
        position: 'absolute',
        top: 44,
        right: 18,
        backgroundColor: 'rgba(0,0,0,0.6)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.35)',
        borderRadius: 999,
        paddingVertical: 8,
        paddingHorizontal: 14,
    },
    fullScreenCloseText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '700',
    },
});

import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
    ScrollView,
    AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Geolocation from 'react-native-geolocation-service';
import { gyroscope, SensorTypes, setUpdateIntervalForType } from 'react-native-sensors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alertAPI, clearToken, clearUserProfile } from '../api';
import AppFooter from '../components/AppFooter';

const GYRO_TRIGGER_THRESHOLD = 5.5;
const GYRO_ALERT_COUNTDOWN_SECONDS = 10;
const GYRO_TRIGGER_CONSECUTIVE_SAMPLES = 2;
const GYRO_SAMPLE_INTERVAL_MS = 300;
const LAST_LOCATION_KEY = 'farmsafe_last_location';

export default function AlertScreen({ onLogout }) {
    const insets = useSafeAreaInsets();
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [loading, setLoading] = useState(false);
    const [geoLoading, setGeoLoading] = useState(false);
    const [gyroEnabled, setGyroEnabled] = useState(false);
    const [motionMagnitude, setMotionMagnitude] = useState(0);
    const [countdown, setCountdown] = useState(null);
    const [appIsActive, setAppIsActive] = useState(AppState.currentState === 'active');
    const [liveLocationEnabled, setLiveLocationEnabled] = useState(true);
    const [lastLocationUpdate, setLastLocationUpdate] = useState(null);

    const countdownIntervalRef = useRef(null);
    const countdownActiveRef = useRef(false);
    const triggerSampleCountRef = useRef(0);
    const locationWatchIdRef = useRef(null);

    const clearCountdown = () => {
        if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
        }
        countdownActiveRef.current = false;
        setCountdown(null);
    };

    const fetchCurrentLocation = async ({ silent = false } = {}) => {
        const permission = await Geolocation.requestAuthorization('always');

        if (permission !== 'granted') {
            throw new Error('Location permission is required');
        }

        return new Promise((resolve, reject) => {
            Geolocation.getCurrentPosition(
                (position) => {
                    const { latitude: lat, longitude: lng } = position.coords;
                    setLatitude(lat.toFixed(6));
                    setLongitude(lng.toFixed(6));
                    AsyncStorage.setItem(
                        LAST_LOCATION_KEY,
                        JSON.stringify({ latitude: lat.toFixed(6), longitude: lng.toFixed(6), ts: Date.now() })
                    ).catch(() => { });

                    if (!silent) {
                        Alert.alert('Success', 'Location captured');
                    }

                    resolve({ lat, lng });
                },
                (error) => reject(new Error(error.message || 'Failed to get location')),
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
            );
        });
    };

    const clearLocationWatch = () => {
        if (locationWatchIdRef.current !== null) {
            Geolocation.clearWatch(locationWatchIdRef.current);
            locationWatchIdRef.current = null;
        }
        Geolocation.stopObserving();
    };

    const startLiveLocationWatch = async () => {
        const permission = await Geolocation.requestAuthorization('always');

        if (permission !== 'granted') {
            throw new Error('Location permission is required');
        }

        clearLocationWatch();

        locationWatchIdRef.current = Geolocation.watchPosition(
            (position) => {
                const { latitude: lat, longitude: lng } = position.coords;
                setLatitude(lat.toFixed(6));
                setLongitude(lng.toFixed(6));
                setLastLocationUpdate(new Date().toLocaleTimeString());
                AsyncStorage.setItem(
                    LAST_LOCATION_KEY,
                    JSON.stringify({ latitude: lat.toFixed(6), longitude: lng.toFixed(6), ts: Date.now() })
                ).catch(() => { });
            },
            () => {
                // Keep watcher alive; transient GPS errors should not disable live tracking.
            },
            {
                enableHighAccuracy: true,
                distanceFilter: 5,
                interval: 5000,
                fastestInterval: 3000,
                useSignificantChanges: false,
                showsBackgroundLocationIndicator: true,
            }
        );
    };

    const sendAlertWithCoordinates = async (lat, lng, source = 'manual') => {
        setLoading(true);
        try {
            await alertAPI.sendAlert(lat, lng);
            if (source === 'gyroscope') {
                Alert.alert('Alert Sent', 'Gyroscope trigger countdown completed. Emergency alert sent.');
            } else {
                Alert.alert('Success', 'Alert sent successfully');
            }
            setLatitude('');
            setLongitude('');
        } catch (error) {
            if (error.response?.status === 401) {
                await clearToken();
                onLogout();
            } else {
                Alert.alert('Error', error.response?.data?.error || 'Failed to send alert');
            }
        } finally {
            setLoading(false);
        }
    };

    const triggerGyroAlertWithCountdown = () => {
        if (countdownActiveRef.current || loading || geoLoading) {
            return;
        }

        countdownActiveRef.current = true;
        setCountdown(GYRO_ALERT_COUNTDOWN_SECONDS);

        countdownIntervalRef.current = setInterval(() => {
            setCountdown((prev) => {
                if (prev === null) {
                    return prev;
                }

                if (prev <= 1) {
                    clearCountdown();

                    (async () => {
                        try {
                            let lat = parseFloat(latitude);
                            let lng = parseFloat(longitude);

                            if (Number.isNaN(lat) || Number.isNaN(lng)) {
                                setGeoLoading(true);
                                const position = await fetchCurrentLocation({ silent: true });
                                lat = position.lat;
                                lng = position.lng;
                                setGeoLoading(false);
                            }

                            await sendAlertWithCoordinates(lat, lng, 'gyroscope');
                        } catch (error) {
                            setGeoLoading(false);
                            Alert.alert('Auto Alert Failed', error.message || 'Could not send gyroscope alert');
                        }
                    })();

                    return null;
                }

                return prev - 1;
            });
        }, 1000);
    };

    const cancelGyroCountdown = () => {
        clearCountdown();
        Alert.alert('Canceled', 'Gyroscope alert was canceled in time.');
    };

    useEffect(() => {
        AsyncStorage.getItem(LAST_LOCATION_KEY)
            .then((raw) => {
                if (!raw) {
                    return;
                }

                const parsed = JSON.parse(raw);
                if (parsed?.latitude && parsed?.longitude) {
                    setLatitude(String(parsed.latitude));
                    setLongitude(String(parsed.longitude));
                }
            })
            .catch(() => {
                // Ignore storage hydration errors.
            });

        const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
            const isActive = nextAppState === 'active';
            setAppIsActive(isActive);
        });

        return () => {
            appStateSubscription.remove();
        };
    }, []);

    useEffect(() => {
        if (!liveLocationEnabled) {
            clearLocationWatch();
            return undefined;
        }

        let isMounted = true;

        (async () => {
            try {
                await startLiveLocationWatch();
            } catch (error) {
                if (isMounted) {
                    setLiveLocationEnabled(false);
                    Alert.alert('Location Disabled', error.message || 'Could not start live location updates.');
                }
            }
        })();

        return () => {
            isMounted = false;
            clearLocationWatch();
        };
    }, [liveLocationEnabled]);

    useEffect(() => {
        if (!gyroEnabled) {
            setMotionMagnitude(0);
            triggerSampleCountRef.current = 0;
            clearCountdown();
            return undefined;
        }

        setUpdateIntervalForType(SensorTypes.gyroscope, GYRO_SAMPLE_INTERVAL_MS);

        const subscription = gyroscope.subscribe(({ x, y, z }) => {
            const magnitude = Math.sqrt((x * x) + (y * y) + (z * z));
            setMotionMagnitude(magnitude);

            if (magnitude >= GYRO_TRIGGER_THRESHOLD) {
                triggerSampleCountRef.current += 1;
            } else {
                triggerSampleCountRef.current = 0;
            }

            if (triggerSampleCountRef.current >= GYRO_TRIGGER_CONSECUTIVE_SAMPLES) {
                triggerGyroAlertWithCountdown();
                triggerSampleCountRef.current = 0;
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, [gyroEnabled, loading, geoLoading, latitude, longitude]);

    useEffect(() => {
        return () => {
            clearCountdown();
            clearLocationWatch();
        };
    }, []);

    const getLocation = async () => {
        setGeoLoading(true);
        try {
            await fetchCurrentLocation();
        } catch (error) {
            Alert.alert('Error', error.message);
        } finally {
            setGeoLoading(false);
        }
    };

    const sendAlert = async () => {
        if (!latitude || !longitude) {
            Alert.alert('Error', 'Please enter or capture location');
            return;
        }

        const lat = parseFloat(latitude);
        const lng = parseFloat(longitude);

        if (Number.isNaN(lat) || Number.isNaN(lng)) {
            Alert.alert('Error', 'Invalid latitude or longitude');
            return;
        }

        await sendAlertWithCoordinates(lat, lng);
    };

    const handleLogout = async () => {
        clearCountdown();
        clearLocationWatch();
        setGyroEnabled(false);
        setLiveLocationEnabled(false);
        await clearToken();
        await clearUserProfile();
        onLogout();
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <View style={styles.header}>
                <Text style={styles.title}>Send Alert</Text>
                <TouchableOpacity onPress={handleLogout}>
                    <Text style={styles.logoutBtn}>Logout</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.content}>
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.card}>
                        <Text style={styles.label}>Live Location Mode</Text>
                        <Text style={styles.monitorText}>
                            {liveLocationEnabled
                                ? `On${lastLocationUpdate ? ` (updated ${lastLocationUpdate})` : ' (waiting for GPS...)'}`
                                : 'Off'}
                        </Text>
                        <Text style={styles.monitorText}>
                            Background tracking: {liveLocationEnabled ? 'Enabled' : 'Disabled'}
                        </Text>
                        <TouchableOpacity
                            style={[styles.secondaryButton, styles.monitorToggle]}
                            onPress={() => setLiveLocationEnabled((prev) => !prev)}
                            disabled={loading || geoLoading}
                        >
                            <Text style={styles.secondaryButtonText}>
                                {liveLocationEnabled ? 'Disable Live Location' : 'Enable Live Location'}
                            </Text>
                        </TouchableOpacity>

                        <Text style={styles.label}>Latitude</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. -37.8136"
                            value={latitude}
                            onChangeText={setLatitude}
                            keyboardType="decimal-pad"
                            editable={!loading}
                        />

                        <Text style={styles.label}>Longitude</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. 144.9631"
                            value={longitude}
                            onChangeText={setLongitude}
                            keyboardType="decimal-pad"
                            editable={!loading}
                        />

                        <TouchableOpacity
                            style={[styles.secondaryButton, geoLoading && styles.buttonDisabled]}
                            onPress={getLocation}
                            disabled={loading || geoLoading}
                        >
                            {geoLoading ? (
                                <ActivityIndicator color="#3757b2" />
                            ) : (
                                <Text style={styles.secondaryButtonText}>📍 Use Current Location</Text>
                            )}
                        </TouchableOpacity>
                    </View>

                    <View style={styles.monitorCard}>
                        <Text style={styles.monitorTitle}>Gyroscope Auto Alert</Text>
                        <Text style={styles.monitorText}>
                            Movement level: {motionMagnitude.toFixed(2)} rad/s
                        </Text>
                        <Text style={styles.monitorText}>
                            Trigger threshold: {GYRO_TRIGGER_THRESHOLD.toFixed(1)} rad/s
                        </Text>
                        <Text style={styles.monitorText}>
                            Monitoring status: {gyroEnabled
                                ? (appIsActive ? 'Active (foreground + background ready)' : 'Active (background)')
                                : 'Disabled'}
                        </Text>

                        <TouchableOpacity
                            style={[styles.secondaryButton, styles.monitorToggle]}
                            onPress={() => setGyroEnabled((prev) => !prev)}
                            disabled={loading || geoLoading}
                        >
                            <Text style={styles.secondaryButtonText}>
                                {gyroEnabled ? 'Disable Gyroscope Monitoring' : 'Enable Gyroscope Monitoring'}
                            </Text>
                        </TouchableOpacity>

                        {countdown !== null ? (
                            <View style={styles.countdownWrap}>
                                <Text style={styles.countdownTitle}>Alert sending in {countdown}s</Text>
                                <TouchableOpacity
                                    style={styles.cancelButton}
                                    onPress={cancelGyroCountdown}
                                    disabled={loading}
                                >
                                    <Text style={styles.cancelButtonText}>Cancel Alert</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <Text style={styles.monitorHint}>
                                When enabled, sustained sudden movement ({GYRO_TRIGGER_CONSECUTIVE_SAMPLES} samples) will start a {GYRO_ALERT_COUNTDOWN_SECONDS}s cancel window before sending an alert.
                            </Text>
                        )}
                    </View>

                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>How it works</Text>
                        <Text style={styles.infoText}>
                            • Live Location mode keeps coordinates updated while the app is open/on
                        </Text>
                        <Text style={styles.infoText}>
                            • Tap "Use Current Location" to capture your GPS coordinates
                        </Text>
                        <Text style={styles.infoText}>
                            • Or enter latitude and longitude manually
                        </Text>
                        <Text style={styles.infoText}>
                            • Send alert to notify admins via WhatsApp
                        </Text>
                        <Text style={styles.infoText}>
                            • Enable gyroscope monitoring for motion-triggered auto alerts
                        </Text>
                    </View>

                    <AppFooter />
                </ScrollView>

                <View style={[styles.alertButtonDock, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                    <TouchableOpacity
                        style={[styles.alertButton, loading && styles.buttonDisabled]}
                        onPress={sendAlert}
                        disabled={loading || geoLoading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <Text style={styles.alertButtonText}>🚨 Send Alert</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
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
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 12,
    },
    alertButtonDock: {
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 20,
        backgroundColor: '#e5efe8',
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
        marginBottom: 16,
        fontSize: 16,
        backgroundColor: '#f2f8f4',
    },
    secondaryButton: {
        backgroundColor: '#d5e6db',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginBottom: 12,
    },
    secondaryButtonText: {
        color: '#1f6b32',
        fontSize: 16,
        fontWeight: '600',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    alertButton: {
        backgroundColor: '#c62828',
        borderRadius: 18,
        paddingVertical: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#8e1616',
        shadowColor: '#7f1010',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.24,
        shadowRadius: 18,
        elevation: 6,
    },
    alertButtonText: {
        color: '#fff',
        fontSize: 24,
        fontWeight: '800',
        letterSpacing: 0.4,
    },
    infoCard: {
        backgroundColor: '#f1f7f3',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(31, 107, 50, 0.22)',
    },
    infoTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
    },
    infoText: {
        fontSize: 13,
        color: '#565f72',
        marginBottom: 6,
        lineHeight: 20,
    },
    monitorCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: 'rgba(31, 107, 50, 0.24)',
    },
    monitorTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f341c',
        marginBottom: 8,
    },
    monitorText: {
        fontSize: 13,
        color: '#4b5568',
        marginBottom: 4,
    },
    monitorToggle: {
        marginTop: 10,
        marginBottom: 8,
    },
    monitorHint: {
        fontSize: 13,
        color: '#5f6778',
        lineHeight: 19,
    },
    countdownWrap: {
        marginTop: 4,
        backgroundColor: '#fff4f0',
        borderWidth: 1,
        borderColor: '#ffd4c8',
        borderRadius: 10,
        padding: 12,
    },
    countdownTitle: {
        color: '#9d2f18',
        fontWeight: '700',
        marginBottom: 10,
    },
    cancelButton: {
        backgroundColor: '#c0392b',
        borderRadius: 10,
        paddingVertical: 10,
        alignItems: 'center',
    },
    cancelButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
});

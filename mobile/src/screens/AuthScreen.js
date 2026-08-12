import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
} from 'react-native';
import {
    authAPI,
    getApiBaseUrl,
    saveToken,
    saveApiBaseUrl,
    saveRememberedLogin,
    getRememberedLogin,
    getUserProfile,
    clearRememberedLogin,
    saveUserProfile,
} from '../api';
import AppFooter from '../components/AppFooter';

const SUBSCRIPTION_OPTIONS = [
    {
        value: 'monthly',
        label: 'Monthly',
        price: 'R99 / month',
        detail: 'Flexible access billed every month.',
    },
    {
        value: 'yearly',
        label: 'Yearly',
        price: 'R999 / year',
        detail: 'Lower cost for full-year access.',
    },
    {
        value: 'premium_monthly',
        label: 'Premium Monthly',
        price: 'R199 / month',
        detail: 'Up to 5 emergency contacts plus camera snapshot attachments.',
    },
    {
        value: 'premium_yearly',
        label: 'Premium Yearly',
        price: 'R1999 / year',
        detail: 'Best annual value for multi-contact emergency messaging.',
    },
];

const LOCAL_DEV_API_URL = 'https://regardless-july-calling-camel.trycloudflare.com';

export default function AuthScreen({ onLoginSuccess }) {
    const [tab, setTab] = useState('login');
    const [loading, setLoading] = useState(false);
    const [apiBaseUrl, setApiBaseUrl] = useState('');

    // Register fields
    const [regUsername, setRegUsername] = useState('');
    const [regPassword, setRegPassword] = useState('');
    const [regPhone, setRegPhone] = useState('');
    const [regEmail, setRegEmail] = useState('');
    const [regSubscriptionPlan, setRegSubscriptionPlan] = useState('monthly');

    // Login fields
    const [loginUsername, setLoginUsername] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [rememberDetails, setRememberDetails] = useState(true);
    const [cachedSubscriptionStatus, setCachedSubscriptionStatus] = useState(null);

    useEffect(() => {
        const loadRememberedLogin = async () => {
            const rememberedLogin = await getRememberedLogin();
            const savedProfile = await getUserProfile();
            const savedApiBaseUrl = await getApiBaseUrl();

            if (rememberedLogin?.username) {
                setLoginUsername(rememberedLogin.username);
                setLoginPassword(rememberedLogin.password || '');
                setRememberDetails(true);
            }

            setApiBaseUrl(savedApiBaseUrl || LOCAL_DEV_API_URL);
            setCachedSubscriptionStatus(savedProfile?.subscriptionStatus || null);
        };

        loadRememberedLogin();
    }, []);

    const getAuthErrorMessage = (error) => {
        if (error.response?.data?.error) {
            return error.response.data.error;
        }

        if (error.code === 'ECONNABORTED') {
            return `FarmSafe server timed out at ${apiBaseUrl || 'the configured URL'}.`;
        }

        if (error.request) {
            return `Cannot reach FarmSafe server at ${apiBaseUrl || 'the configured URL'}.`;
        }

        return error.message || 'Login failed';
    };

    const normalizeApiUrl = (value) => {
        const trimmed = (value || '').trim();

        if (!trimmed) {
            return '';
        }

        try {
            const parsed = new URL(trimmed);
            if (!parsed.hostname) {
                return '';
            }

            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.toString().replace(/\/$/, '');
            }
        } catch (error) {
            if (/^[^\s/]+:\d+$/.test(trimmed) || /^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(trimmed)) {
                return `http://${trimmed}`;
            }
        }

        return '';
    };

    const persistApiBaseUrl = async () => {
        const enteredUrl = normalizeApiUrl(apiBaseUrl) || LOCAL_DEV_API_URL;

        await saveApiBaseUrl(enteredUrl);
        const activeApiBaseUrl = await getApiBaseUrl();
        setApiBaseUrl(activeApiBaseUrl);
        return true;
    };

    const handleRegister = async () => {
        if (!regUsername || !regPassword || !regPhone || !regEmail) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }

        if (!(await persistApiBaseUrl())) {
            return;
        }

        setLoading(true);
        try {
            await authAPI.register(
                regUsername,
                regPassword,
                regPhone,
                regEmail,
                regSubscriptionPlan
            );
            Alert.alert('Success', 'User registered. Please log in.');
            setTab('login');
            setLoginUsername(regUsername);
            setRegUsername('');
            setRegPassword('');
            setRegPhone('');
            setRegEmail('');
            setRegSubscriptionPlan('monthly');
        } catch (error) {
            Alert.alert('Error', getAuthErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async () => {
        if (!loginUsername || !loginPassword) {
            Alert.alert('Error', 'Please fill in all fields');
            return;
        }

        if (!(await persistApiBaseUrl())) {
            return;
        }

        setLoading(true);
        try {
            const response = await authAPI.login(loginUsername, loginPassword);
            await saveToken(response.data.token);

            if (rememberDetails) {
                await saveRememberedLogin(loginUsername, loginPassword);
            } else {
                await clearRememberedLogin();
            }

            await saveUserProfile(response.data.user || { username: loginUsername });
            onLoginSuccess(response.data.user || { username: loginUsername });
        } catch (error) {
            Alert.alert('Error', getAuthErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <View style={styles.content}>
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.formArea}>
                        <Text style={styles.title}>FarmSafe</Text>
                        <Text style={styles.subtitle}>Farm Safety Alert System</Text>

                        <View style={styles.serverCard}>
                            <Text style={styles.serverTitle}>FarmSafe Server</Text>
                            <Text style={styles.serverCopy}>
                                Enter your server URL (http://... for setup, or https://... for production).
                            </Text>
                            <TextInput
                                style={styles.input}
                                placeholder={LOCAL_DEV_API_URL}
                                value={apiBaseUrl}
                                onChangeText={setApiBaseUrl}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="url"
                                editable={!loading}
                            />
                        </View>

                        <View style={styles.tabs}>
                            <TouchableOpacity
                                style={[styles.tab, tab === 'login' && styles.tabActive]}
                                onPress={() => setTab('login')}
                            >
                                <Text style={[styles.tabText, tab === 'login' && styles.tabTextActive]}>
                                    Login
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.tab, tab === 'register' && styles.tabActive]}
                                onPress={() => setTab('register')}
                            >
                                <Text style={[styles.tabText, tab === 'register' && styles.tabTextActive]}>
                                    Register
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {tab === 'login' ? (
                            <View style={styles.form}>
                                <View style={styles.lockBanner}>
                                    <Text style={styles.lockBannerTitle}>Subscription Required</Text>
                                    <Text style={styles.lockBannerCopy}>
                                        Emergency Alert and CCTV streaming unlock with an active plan.
                                        Premium plans add more emergency contacts and camera snapshot messaging.
                                        Sign in to renew or complete payment on the Subscription tab.
                                    </Text>
                                    {cachedSubscriptionStatus && cachedSubscriptionStatus !== 'active' ? (
                                        <Text style={styles.lockBannerStatus}>
                                            Last known status: {cachedSubscriptionStatus.replace('_', ' ')}
                                        </Text>
                                    ) : null}
                                </View>

                                <Text style={styles.label}>Username</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter username"
                                    value={loginUsername}
                                    onChangeText={setLoginUsername}
                                    editable={!loading}
                                />

                                <Text style={styles.label}>Password</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter password"
                                    value={loginPassword}
                                    onChangeText={setLoginPassword}
                                    secureTextEntry
                                    editable={!loading}
                                />

                                <TouchableOpacity
                                    style={styles.rememberRow}
                                    onPress={() => setRememberDetails((prev) => !prev)}
                                    disabled={loading}
                                >
                                    <View style={[styles.checkbox, rememberDetails && styles.checkboxChecked]}>
                                        {rememberDetails ? <Text style={styles.checkboxTick}>✓</Text> : null}
                                    </View>
                                    <Text style={styles.rememberText}>Remember login details</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.button, loading && styles.buttonDisabled]}
                                    onPress={handleLogin}
                                    disabled={loading}
                                >
                                    <Text style={styles.buttonText}>
                                        {loading ? 'Logging in...' : 'Login'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.form}>
                                <Text style={styles.label}>Username</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Choose username"
                                    value={regUsername}
                                    onChangeText={setRegUsername}
                                    editable={!loading}
                                />

                                <Text style={styles.label}>Password</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Choose password"
                                    value={regPassword}
                                    onChangeText={setRegPassword}
                                    secureTextEntry
                                    editable={!loading}
                                />

                                <Text style={styles.label}>Phone (WhatsApp)</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="+1234567890"
                                    value={regPhone}
                                    onChangeText={setRegPhone}
                                    editable={!loading}
                                />

                                <Text style={styles.label}>Email</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="you@example.com"
                                    value={regEmail}
                                    onChangeText={setRegEmail}
                                    keyboardType="email-address"
                                    editable={!loading}
                                />

                                <Text style={styles.label}>Subscription</Text>
                                <View style={styles.subscriptionRow}>
                                    {SUBSCRIPTION_OPTIONS.map((option) => (
                                        <TouchableOpacity
                                            key={option.value}
                                            style={[
                                                styles.subscriptionCard,
                                                regSubscriptionPlan === option.value && styles.subscriptionCardActive,
                                            ]}
                                            onPress={() => setRegSubscriptionPlan(option.value)}
                                            disabled={loading}
                                        >
                                            <Text
                                                style={[
                                                    styles.subscriptionTitle,
                                                    regSubscriptionPlan === option.value && styles.subscriptionTitleActive,
                                                ]}
                                            >
                                                {option.label}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.subscriptionPrice,
                                                    regSubscriptionPlan === option.value && styles.subscriptionPriceActive,
                                                ]}
                                            >
                                                {option.price}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.subscriptionDetail,
                                                    regSubscriptionPlan === option.value && styles.subscriptionDetailActive,
                                                ]}
                                            >
                                                {option.detail}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                <TouchableOpacity
                                    style={[styles.button, loading && styles.buttonDisabled]}
                                    onPress={handleRegister}
                                    disabled={loading}
                                >
                                    <Text style={styles.buttonText}>
                                        {loading ? 'Registering...' : 'Register'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                    <View style={styles.footerWrap}>
                        <AppFooter />
                    </View>
                </ScrollView>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#e5efe8',
    },
    content: {
        flex: 1,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 28,
    },
    formArea: {
        paddingTop: 28,
    },
    footerWrap: {
        marginTop: 20,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#0f341c',
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: '#4c6754',
        textAlign: 'center',
        marginBottom: 32,
    },
    serverCard: {
        backgroundColor: '#f2f8f4',
        borderWidth: 1,
        borderColor: '#c7dbcd',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
    },
    serverTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f341c',
        marginBottom: 4,
    },
    serverCopy: {
        fontSize: 13,
        color: '#4c6754',
        marginBottom: 12,
    },
    serverPresetButton: {
        alignSelf: 'flex-start',
        backgroundColor: '#d9ebe0',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    serverPresetText: {
        color: '#1f6b32',
        fontSize: 12,
        fontWeight: '700',
    },
    tabs: {
        flexDirection: 'row',
        marginBottom: 24,
        backgroundColor: '#d5e6db',
        borderRadius: 12,
        padding: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
    },
    tabActive: {
        backgroundColor: '#fff',
    },
    tabText: {
        fontSize: 16,
        color: '#4c6754',
        fontWeight: '500',
    },
    tabTextActive: {
        color: '#1f6b32',
    },
    form: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 20,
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
    button: {
        backgroundColor: '#1f6b32',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    rememberRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: 5,
        borderWidth: 1,
        borderColor: '#89b397',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
        backgroundColor: '#fff',
    },
    checkboxChecked: {
        borderColor: '#1f6b32',
        backgroundColor: '#1f6b32',
    },
    checkboxTick: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '700',
    },
    rememberText: {
        color: '#425b49',
        fontSize: 14,
        fontWeight: '500',
    },
    lockBanner: {
        backgroundColor: '#fff6df',
        borderWidth: 1,
        borderColor: '#e2c36d',
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
    },
    lockBannerTitle: {
        color: '#6d5000',
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 6,
    },
    lockBannerCopy: {
        color: '#7b6340',
        fontSize: 13,
        lineHeight: 18,
    },
    lockBannerStatus: {
        color: '#8c5b16',
        fontSize: 12,
        fontWeight: '700',
        marginTop: 8,
        textTransform: 'capitalize',
    },
    subscriptionRow: {
        gap: 10,
        marginBottom: 8,
    },
    subscriptionCard: {
        borderWidth: 1,
        borderColor: '#b8d0bf',
        backgroundColor: '#f2f8f4',
        borderRadius: 14,
        padding: 14,
    },
    subscriptionCardActive: {
        backgroundColor: '#1f6b32',
        borderColor: '#1f6b32',
    },
    subscriptionTitle: {
        color: '#0f341c',
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 4,
    },
    subscriptionTitleActive: {
        color: '#fff',
    },
    subscriptionPrice: {
        color: '#1f6b32',
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 4,
    },
    subscriptionPriceActive: {
        color: '#d9f3df',
    },
    subscriptionDetail: {
        color: '#4c6754',
        fontSize: 12,
        lineHeight: 18,
    },
    subscriptionDetailActive: {
        color: '#e8f7eb',
    },
});

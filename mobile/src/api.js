import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const AWS_API_PLACEHOLDER = 'https://YOUR_AWS_API_DOMAIN';
const LIGHTSAIL_PUBLIC_IP = 'http://35.177.146.194';
const LOCAL_DEV_API_URL = 'https://regardless-july-calling-camel.trycloudflare.com';
const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim();
const HAS_REAL_DEFAULT_API_URL =
    Boolean(DEFAULT_API_URL) && DEFAULT_API_URL !== AWS_API_PLACEHOLDER;
const DEFAULT_BACKEND_URL = HAS_REAL_DEFAULT_API_URL ? DEFAULT_API_URL : LIGHTSAIL_PUBLIC_IP;
const API_BASE_URL_KEY = 'farmsafe_api_base_url';
const TOKEN_KEY = 'farmsafe_token';
const REMEMBERED_LOGIN_KEY = 'farmsafe_remembered_login';
const USER_PROFILE_KEY = 'farmsafe_user_profile';
const LEGACY_API_URLS = new Set([
    'https://chilly-needles-design.loca.lt',
    'https://lucky-cobras-stand.loca.lt',
    'https://warm-nights-mix.loca.lt',
    'https://dec19471dff2bd.lhr.life',
    'https://f7aa655fb3f79c.lhr.life',
    'https://tahoe-debug-linux-hit.trycloudflare.com',
    'https://57710b07e738ec.lhr.life',
    'https://YOUR_LIGHTSAIL_DOMAIN_OR_IP',
    'https://supreme-integral-ireland-disabilities.trycloudflare.com',
    AWS_API_PLACEHOLDER,
]);

const normalizeApiBaseUrl = (value) => {
    const trimmedValue = (value || '').trim();
    const fallbackUrl = HAS_REAL_DEFAULT_API_URL ? DEFAULT_API_URL : DEFAULT_BACKEND_URL;

    if (trimmedValue && trimmedValue.includes('trycloudflare.com') && trimmedValue !== DEFAULT_API_URL) {
        return fallbackUrl;
    }

    if (!trimmedValue || LEGACY_API_URLS.has(trimmedValue)) {
        return fallbackUrl;
    }

    return trimmedValue;
};

const api = axios.create({
    baseURL: HAS_REAL_DEFAULT_API_URL ? DEFAULT_API_URL : '',
    timeout: 15000,
});

api.interceptors.request.use(
    async (config) => {
        const token = await AsyncStorage.getItem(TOKEN_KEY);
        const runtimeApiUrl = await AsyncStorage.getItem(API_BASE_URL_KEY);
        const activeBaseUrl = normalizeApiBaseUrl(runtimeApiUrl || DEFAULT_API_URL);

        if (activeBaseUrl) {
            config.baseURL = activeBaseUrl;
        }

        if (token) {
            config.headers.Authorization = token;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

export const authAPI = {
    register: (username, password, phone, email, subscriptionPlan) =>
        api.post('/register', {
            username,
            password,
            phone,
            email,
            subscription_plan: subscriptionPlan,
        }),
    login: (username, password) =>
        api.post('/login', { username, password }),
};

export const subscriptionAPI = {
    getCurrent: () => api.get('/subscription/me'),
    getHistory: () => api.get('/subscription/history'),
    createCheckout: (plan) => api.post('/subscription/checkout', { plan }),
    adminRenew: (adminKey, username, plan) =>
        api.post(
            '/admin/subscription/renew',
            { username, plan },
            { headers: { 'X-Admin-Key': adminKey } }
        ),
    adminCancel: (adminKey, username) =>
        api.post(
            '/admin/subscription/cancel',
            { username },
            { headers: { 'X-Admin-Key': adminKey } }
        ),
};

export const alertAPI = {
    getSettings: () => api.get('/alert/settings'),
    updateSettings: (contacts, cameraSnapshotUrls) =>
        api.post('/alert/settings', { contacts, cameraSnapshotUrls }),
    sendAlert: (lat, lng) =>
        api.post('/alert', { lat, lng }),
};

export const saveToken = async (token) => {
    await AsyncStorage.setItem(TOKEN_KEY, token);
};

export const saveApiBaseUrl = async (apiBaseUrl) => {
    const nextValue = (apiBaseUrl || '').trim();
    if (!nextValue) {
        await AsyncStorage.removeItem(API_BASE_URL_KEY);
        return;
    }
    await AsyncStorage.setItem(API_BASE_URL_KEY, normalizeApiBaseUrl(nextValue));
};

export const getApiBaseUrl = async () => {
    const runtimeApiUrl = await AsyncStorage.getItem(API_BASE_URL_KEY);
    const activeBaseUrl = normalizeApiBaseUrl(runtimeApiUrl || DEFAULT_API_URL);

    if (activeBaseUrl !== (runtimeApiUrl || '').trim()) {
        await AsyncStorage.setItem(API_BASE_URL_KEY, activeBaseUrl);
    }

    return activeBaseUrl;
};

export const clearApiBaseUrl = async () => {
    await AsyncStorage.removeItem(API_BASE_URL_KEY);
};

export const getToken = async () => {
    return await AsyncStorage.getItem(TOKEN_KEY);
};

export const clearToken = async () => {
    await AsyncStorage.removeItem(TOKEN_KEY);
};

export const saveRememberedLogin = async (username, password) => {
    await AsyncStorage.setItem(
        REMEMBERED_LOGIN_KEY,
        JSON.stringify({ username, password })
    );
};

export const getRememberedLogin = async () => {
    const storedValue = await AsyncStorage.getItem(REMEMBERED_LOGIN_KEY);

    if (!storedValue) {
        return null;
    }

    try {
        return JSON.parse(storedValue);
    } catch (error) {
        return null;
    }
};

export const clearRememberedLogin = async () => {
    await AsyncStorage.removeItem(REMEMBERED_LOGIN_KEY);
};

export const saveUserProfile = async (profile) => {
    await AsyncStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
};

export const getUserProfile = async () => {
    const profile = await AsyncStorage.getItem(USER_PROFILE_KEY);

    if (!profile) {
        return null;
    }

    try {
        return JSON.parse(profile);
    } catch (error) {
        return null;
    }
};

export const clearUserProfile = async () => {
    await AsyncStorage.removeItem(USER_PROFILE_KEY);
};

export const recommendedApiBaseUrl = HAS_REAL_DEFAULT_API_URL ? DEFAULT_API_URL : DEFAULT_BACKEND_URL;

export default api;

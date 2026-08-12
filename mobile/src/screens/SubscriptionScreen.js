import React, { useEffect, useMemo, useState } from 'react';
import {
    ScrollView,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
    Linking,
} from 'react-native';
import AppFooter from '../components/AppFooter';
import {
    clearToken,
    clearUserProfile,
    subscriptionAPI,
} from '../api';

const SUBSCRIPTION_OPTIONS = [
    {
        value: 'monthly',
        label: 'Monthly',
        price: 'R99 / month',
        detail: 'Flexible month-to-month access.',
    },
    {
        value: 'yearly',
        label: 'Yearly',
        price: 'R999 / year',
        detail: 'Best value for continuous monitoring.',
    },
    {
        value: 'premium_monthly',
        label: 'Premium Monthly',
        price: 'R199 / month',
        detail: 'Message up to 5 emergency contacts and attach camera snapshots.',
    },
    {
        value: 'premium_yearly',
        label: 'Premium Yearly',
        price: 'R1999 / year',
        detail: 'Annual premium access for larger emergency contact groups.',
    },
];

function formatDate(value) {
    if (!value) {
        return 'Not active yet';
    }

    try {
        return new Date(value).toLocaleDateString();
    } catch (error) {
        return value;
    }
}

export default function SubscriptionScreen({ profile, onProfileUpdate, onLogout }) {
    const [selectedPlan, setSelectedPlan] = useState(profile?.subscriptionPlan || 'monthly');
    const [adminPlan, setAdminPlan] = useState(profile?.subscriptionPlan || 'monthly');
    const [loading, setLoading] = useState(false);
    const [adminLoading, setAdminLoading] = useState(false);
    const [history, setHistory] = useState([]);
    const [adminKey, setAdminKey] = useState('');
    const [adminUsername, setAdminUsername] = useState(profile?.username || '');

    useEffect(() => {
        setSelectedPlan(profile?.subscriptionPlan || 'monthly');
        setAdminPlan(profile?.subscriptionPlan || 'monthly');
        setAdminUsername(profile?.username || '');
    }, [profile?.subscriptionPlan, profile?.username]);

    useEffect(() => {
        loadHistory();
    }, []);

    const statusTone = useMemo(() => {
        switch (profile?.subscriptionStatus) {
            case 'active':
                return styles.statusActive;
            case 'trial':
                return styles.statusTrial;
            case 'pending_payment':
                return styles.statusPending;
            case 'expired':
            case 'trial_expired':
            case 'canceled':
                return styles.statusExpired;
            default:
                return styles.statusNeutral;
        }
    }, [profile?.subscriptionStatus]);

    const refreshSubscription = async () => {
        setLoading(true);
        try {
            const response = await subscriptionAPI.getCurrent();
            await onProfileUpdate(response.data.user);
            await loadHistory();
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || 'Could not refresh subscription.');
        } finally {
            setLoading(false);
        }
    };

    const loadHistory = async () => {
        try {
            const response = await subscriptionAPI.getHistory();
            setHistory(response.data.events || []);
        } catch (error) {
            // Keep screen usable if history fetch fails.
        }
    };

    const startCheckout = async () => {
        setLoading(true);
        try {
            const response = await subscriptionAPI.createCheckout(selectedPlan);
            if (!response.data.paymentUrl) {
                throw new Error('Missing payment URL');
            }
            await Linking.openURL(response.data.paymentUrl);
            Alert.alert(
                'Payment Opened',
                'Complete the payment in your browser. You will be sent to a FarmSafe success or cancel page, then return here and tap Refresh Status.'
            );
            await loadHistory();
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || error.message || 'Could not start checkout.');
        } finally {
            setLoading(false);
        }
    };

    const handleAdminRenew = async () => {
        if (!adminKey || !adminUsername) {
            Alert.alert('Error', 'Enter the admin key and username to renew.');
            return;
        }

        setAdminLoading(true);
        try {
            const response = await subscriptionAPI.adminRenew(adminKey, adminUsername, adminPlan);
            await onProfileUpdate(response.data.user);
            await loadHistory();
            Alert.alert('Success', 'Subscription renewed from admin controls.');
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || 'Could not renew subscription.');
        } finally {
            setAdminLoading(false);
        }
    };

    const handleAdminCancel = async () => {
        if (!adminKey || !adminUsername) {
            Alert.alert('Error', 'Enter the admin key and username to cancel.');
            return;
        }

        setAdminLoading(true);
        try {
            const response = await subscriptionAPI.adminCancel(adminKey, adminUsername);
            await onProfileUpdate(response.data.user);
            await loadHistory();
            Alert.alert('Success', 'Subscription canceled from admin controls.');
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || 'Could not cancel subscription.');
        } finally {
            setAdminLoading(false);
        }
    };

    const handleLogout = async () => {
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
                <Text style={styles.title}>Manage Subscription</Text>
                <TouchableOpacity onPress={handleLogout}>
                    <Text style={styles.logoutBtn}>Logout</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Current Access</Text>
                    <View style={[styles.statusPill, statusTone]}>
                        <Text style={styles.statusText}>
                            {(profile?.subscriptionStatus || 'unknown').replace('_', ' ').toUpperCase()}
                        </Text>
                    </View>
                    <Text style={styles.metaText}>Plan: {(profile?.subscriptionPlan || 'monthly').toUpperCase()}</Text>
                    <Text style={styles.metaText}>Renews / expires: {formatDate(profile?.subscriptionExpiresAt)}</Text>
                    {profile?.subscriptionStatus === 'trial' && (
                        <View style={styles.trialBanner}>
                            <Text style={styles.trialBannerText}>
                                🎉 Free trial — {profile?.trialDaysLeft ?? 0} day{profile?.trialDaysLeft === 1 ? '' : 's'} remaining
                            </Text>
                            <Text style={styles.trialBannerSub}>
                                Subscribe before your trial ends to keep access.
                            </Text>
                        </View>
                    )}
                    <Text style={styles.helperText}>
                        Active subscriptions unlock Emergency Alert and CCTV tabs. Pending, expired,
                        or canceled accounts can renew from here.
                    </Text>
                    <Text style={styles.helperText}>
                        After PayFast finishes, your browser will land on a FarmSafe success or cancel page.
                        Then return here and tap Refresh Status.
                    </Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Choose Plan</Text>
                    <View style={styles.optionStack}>
                        {SUBSCRIPTION_OPTIONS.map((option) => (
                            <TouchableOpacity
                                key={option.value}
                                style={[
                                    styles.optionCard,
                                    selectedPlan === option.value && styles.optionCardActive,
                                ]}
                                onPress={() => setSelectedPlan(option.value)}
                                disabled={loading}
                            >
                                <Text
                                    style={[
                                        styles.optionTitle,
                                        selectedPlan === option.value && styles.optionTitleActive,
                                    ]}
                                >
                                    {option.label}
                                </Text>
                                <Text
                                    style={[
                                        styles.optionPrice,
                                        selectedPlan === option.value && styles.optionPriceActive,
                                    ]}
                                >
                                    {option.price}
                                </Text>
                                <Text
                                    style={[
                                        styles.optionDetail,
                                        selectedPlan === option.value && styles.optionDetailActive,
                                    ]}
                                >
                                    {option.detail}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <TouchableOpacity
                        style={[styles.primaryButton, loading && styles.buttonDisabled]}
                        onPress={startCheckout}
                        disabled={loading}
                    >
                        <Text style={styles.primaryButtonText}>
                            {loading ? 'Opening Checkout...' : 'Pay With PayFast'}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.secondaryButton, loading && styles.buttonDisabled]}
                        onPress={refreshSubscription}
                        disabled={loading}
                    >
                        <Text style={styles.secondaryButtonText}>Refresh Status</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Payment History</Text>
                    {history.length === 0 ? (
                        <Text style={styles.helperText}>No subscription events yet.</Text>
                    ) : (
                        <View style={styles.historyStack}>
                            {history.map((event) => (
                                <View key={event.id} style={styles.historyItem}>
                                    <Text style={styles.historyTitle}>{event.eventType.replace('_', ' ')}</Text>
                                    <Text style={styles.historyMeta}>
                                        {event.plan ? `${event.plan.toUpperCase()} · ` : ''}
                                        {event.status ? `${event.status.toUpperCase()} · ` : ''}
                                        {event.amount ? `R${event.amount}` : 'No amount'}
                                    </Text>
                                    {event.note ? <Text style={styles.historyNote}>{event.note}</Text> : null}
                                    <Text style={styles.historyDate}>{formatDate(event.createdAt)}</Text>
                                </View>
                            ))}
                        </View>
                    )}
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Admin Controls</Text>
                    <Text style={styles.helperText}>
                        Use the admin key to renew or cancel any user's subscription directly from the app.
                    </Text>

                    <Text style={styles.inputLabel}>Admin API Key</Text>
                    <TextInput
                        style={styles.input}
                        value={adminKey}
                        onChangeText={setAdminKey}
                        placeholder="Enter ADMIN_API_KEY"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.inputLabel}>Username</Text>
                    <TextInput
                        style={styles.input}
                        value={adminUsername}
                        onChangeText={setAdminUsername}
                        placeholder="Username to update"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.inputLabel}>Renewal Plan</Text>
                    <View style={styles.inlineOptions}>
                        {SUBSCRIPTION_OPTIONS.map((option) => (
                            <TouchableOpacity
                                key={option.value}
                                style={[
                                    styles.inlineChip,
                                    adminPlan === option.value && styles.inlineChipActive,
                                ]}
                                onPress={() => setAdminPlan(option.value)}
                                disabled={adminLoading}
                            >
                                <Text
                                    style={[
                                        styles.inlineChipText,
                                        adminPlan === option.value && styles.inlineChipTextActive,
                                    ]}
                                >
                                    {option.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <TouchableOpacity
                        style={[styles.primaryButton, adminLoading && styles.buttonDisabled]}
                        onPress={handleAdminRenew}
                        disabled={adminLoading}
                    >
                        <Text style={styles.primaryButtonText}>
                            {adminLoading ? 'Updating...' : 'Admin Renew'}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.cancelButton, adminLoading && styles.buttonDisabled]}
                        onPress={handleAdminCancel}
                        disabled={adminLoading}
                    >
                        <Text style={styles.cancelButtonText}>Admin Cancel</Text>
                    </TouchableOpacity>
                </View>

                <AppFooter />
            </ScrollView>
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
        padding: 20,
        paddingBottom: 28,
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 18,
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0f341c',
        marginBottom: 10,
    },
    statusPill: {
        alignSelf: 'flex-start',
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 999,
        marginBottom: 10,
    },
    statusActive: {
        backgroundColor: '#1f6b32',
    },
    statusTrial: {
        backgroundColor: '#1a6b8a',
    },
    statusPending: {
        backgroundColor: '#b7791f',
    },
    statusExpired: {
        backgroundColor: '#b42318',
    },
    statusNeutral: {
        backgroundColor: '#5f7666',
    },
    statusText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
    trialBanner: {
        backgroundColor: '#e8f4fb',
        borderWidth: 1,
        borderColor: '#aad4e8',
        borderRadius: 10,
        padding: 12,
        marginTop: 10,
    },
    trialBannerText: {
        color: '#1a4f6b',
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 4,
    },
    trialBannerSub: {
        color: '#2a6080',
        fontSize: 13,
        lineHeight: 18,
    },
    metaText: {
        color: '#244d31',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 4,
    },
    helperText: {
        color: '#5b6d61',
        fontSize: 13,
        lineHeight: 19,
        marginTop: 6,
    },
    inputLabel: {
        color: '#244d31',
        fontSize: 13,
        fontWeight: '700',
        marginTop: 10,
        marginBottom: 6,
    },
    input: {
        borderWidth: 1,
        borderColor: '#b8d0bf',
        borderRadius: 12,
        padding: 12,
        fontSize: 14,
        backgroundColor: '#f2f8f4',
        color: '#0f341c',
    },
    optionStack: {
        gap: 10,
        marginBottom: 12,
    },
    optionCard: {
        borderWidth: 1,
        borderColor: '#b8d0bf',
        backgroundColor: '#f2f8f4',
        borderRadius: 14,
        padding: 14,
    },
    optionCardActive: {
        backgroundColor: '#1f6b32',
        borderColor: '#1f6b32',
    },
    optionTitle: {
        color: '#0f341c',
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 4,
    },
    optionTitleActive: {
        color: '#fff',
    },
    optionPrice: {
        color: '#1f6b32',
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 4,
    },
    optionPriceActive: {
        color: '#d9f3df',
    },
    optionDetail: {
        color: '#4c6754',
        fontSize: 12,
        lineHeight: 18,
    },
    optionDetailActive: {
        color: '#e8f7eb',
    },
    primaryButton: {
        backgroundColor: '#1f6b32',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginBottom: 10,
    },
    primaryButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
    },
    secondaryButton: {
        backgroundColor: '#d5e6db',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
    },
    secondaryButtonText: {
        color: '#1f6b32',
        fontSize: 15,
        fontWeight: '700',
    },
    cancelButton: {
        backgroundColor: '#fdecea',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginTop: 10,
    },
    cancelButtonText: {
        color: '#b42318',
        fontSize: 15,
        fontWeight: '700',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    historyStack: {
        gap: 10,
    },
    historyItem: {
        backgroundColor: '#f2f8f4',
        borderWidth: 1,
        borderColor: '#cadecf',
        borderRadius: 12,
        padding: 12,
    },
    historyTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f341c',
        textTransform: 'capitalize',
        marginBottom: 4,
    },
    historyMeta: {
        fontSize: 13,
        color: '#245234',
        fontWeight: '700',
        marginBottom: 4,
    },
    historyNote: {
        color: '#4c6754',
        fontSize: 12,
        lineHeight: 17,
        marginBottom: 4,
    },
    historyDate: {
        color: '#6c7c72',
        fontSize: 11,
        fontWeight: '600',
    },
    inlineOptions: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
    },
    inlineChip: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#b8d0bf',
        backgroundColor: '#f2f8f4',
    },
    inlineChipActive: {
        backgroundColor: '#1f6b32',
        borderColor: '#1f6b32',
    },
    inlineChipText: {
        color: '#245234',
        fontSize: 12,
        fontWeight: '700',
    },
    inlineChipTextActive: {
        color: '#fff',
    },
});
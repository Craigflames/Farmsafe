import React, { useEffect, useState } from 'react';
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
} from 'react-native';
import AppFooter from '../components/AppFooter';
import {
    alertAPI,
    clearToken,
    clearUserProfile,
} from '../api';

export default function EmergencySettingsScreen({ profile, onProfileUpdate, onLogout }) {
    const [loading, setLoading] = useState(false);
    const [contactsText, setContactsText] = useState('');
    const [snapshotUrlsText, setSnapshotUrlsText] = useState('');
    const [contactLimit, setContactLimit] = useState(profile?.emergencyContactLimit || 1);
    const [snapshotLimit, setSnapshotLimit] = useState(profile?.cameraSnapshotLimit || 1);

    useEffect(() => {
        setContactLimit(profile?.emergencyContactLimit || 1);
        setSnapshotLimit(profile?.cameraSnapshotLimit || 1);
        setContactsText((profile?.emergencyContacts || []).join('\n'));
        setSnapshotUrlsText((profile?.cameraSnapshotUrls || []).join('\n'));
    }, [
        profile?.emergencyContactLimit,
        profile?.cameraSnapshotLimit,
        profile?.emergencyContacts,
        profile?.cameraSnapshotUrls,
    ]);

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const response = await alertAPI.getSettings();
            setContactsText((response.data.contacts || []).join('\n'));
            setSnapshotUrlsText((response.data.cameraSnapshotUrls || []).join('\n'));
            setContactLimit(response.data.contactLimit || 1);
            setSnapshotLimit(response.data.cameraSnapshotLimit || 1);
            if (response.data.user) {
                await onProfileUpdate(response.data.user);
            }
        } catch (error) {
            Alert.alert('Error', 'Could not load emergency settings.');
        }
    };

    const saveSettings = async () => {
        setLoading(true);
        try {
            const contacts = contactsText
                .split(/\n|,/)
                .map((value) => value.trim())
                .filter(Boolean);
            const cameraSnapshotUrls = snapshotUrlsText
                .split(/\n|,/)
                .map((value) => value.trim())
                .filter(Boolean);

            const response = await alertAPI.updateSettings(contacts, cameraSnapshotUrls);
            setContactsText((response.data.contacts || []).join('\n'));
            setSnapshotUrlsText((response.data.cameraSnapshotUrls || []).join('\n'));
            setContactLimit(response.data.contactLimit || 1);
            setSnapshotLimit(response.data.cameraSnapshotLimit || 1);
            if (response.data.user) {
                await onProfileUpdate(response.data.user);
            }
            Alert.alert('Saved', 'Emergency settings were updated.');
        } catch (error) {
            Alert.alert('Error', error.response?.data?.error || 'Could not save emergency settings.');
        } finally {
            setLoading(false);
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
                <Text style={styles.title}>Emergency Settings</Text>
                <TouchableOpacity onPress={handleLogout}>
                    <Text style={styles.logoutBtn}>Logout</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Emergency Contacts</Text>
                    <Text style={styles.helperText}>
                        Add one WhatsApp number per line. Your account phone number is always included separately.
                    </Text>
                    <Text style={styles.helperText}>
                        Current plan allows up to {contactLimit} emergency contact{contactLimit === 1 ? '' : 's'}.
                    </Text>

                    <Text style={styles.inputLabel}>Contact Numbers</Text>
                    <TextInput
                        style={[styles.input, styles.multilineInput]}
                        value={contactsText}
                        onChangeText={setContactsText}
                        placeholder={'+27123456789\n+27987654321'}
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading}
                        multiline
                        textAlignVertical="top"
                    />
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Camera Snapshots</Text>
                    <Text style={styles.helperText}>
                        Add one public snapshot image URL per line. The backend fetches these at alert time and attaches them.
                    </Text>
                    <Text style={styles.helperText}>
                        Current plan allows up to {snapshotLimit} snapshot URL{snapshotLimit === 1 ? '' : 's'}.
                    </Text>

                    <Text style={styles.inputLabel}>Snapshot URLs</Text>
                    <TextInput
                        style={[styles.input, styles.multilineInput]}
                        value={snapshotUrlsText}
                        onChangeText={setSnapshotUrlsText}
                        placeholder={'https://camera-host.example/latest1.jpg\nhttps://camera-host.example/latest2.jpg'}
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading}
                        multiline
                        textAlignVertical="top"
                    />

                    <Text style={styles.helperText}>
                        Use only public http/https image endpoints. RTSP links cannot be attached directly to WhatsApp.
                    </Text>
                </View>

                <TouchableOpacity
                    style={[styles.primaryButton, loading && styles.buttonDisabled]}
                    onPress={saveSettings}
                    disabled={loading}
                >
                    <Text style={styles.primaryButtonText}>
                        {loading ? 'Saving...' : 'Save Emergency Settings'}
                    </Text>
                </TouchableOpacity>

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
    multilineInput: {
        minHeight: 110,
        paddingTop: 12,
    },
    primaryButton: {
        backgroundColor: '#1f6b32',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginBottom: 12,
    },
    primaryButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
});

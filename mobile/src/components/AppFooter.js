import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';

const logo = require('../assets/logo.png');

export default function AppFooter() {
    return (
        <View style={styles.footer}>
            <View style={styles.logoRow}>
                <Image source={logo} style={styles.logoImage} resizeMode="contain" />
            </View>

            <View style={styles.divider} />

            <View style={styles.contactGrid}>
                <View style={styles.contactItem}>
                    <Text style={styles.contactLabel}>Phone</Text>
                    <Text style={styles.contactValue}>+27 81 446 7703</Text>
                </View>
                <View style={styles.contactItem}>
                    <Text style={styles.contactLabel}>Email</Text>
                    <Text style={styles.contactValue}>tian@fsssa.com</Text>
                </View>
                <View style={styles.contactItem}>
                    <Text style={styles.contactLabel}>Website</Text>
                    <Text style={styles.contactValue}>www.farmsafe.com.au</Text>
                </View>
                <View style={styles.contactItem}>
                    <Text style={styles.contactLabel}>Emergency</Text>
                    <Text style={[styles.contactValue, styles.emergency]}>000</Text>
                </View>
            </View>

            <Text style={styles.copy}>© {new Date().getFullYear()} FarmSafe. All rights reserved.</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    footer: {
        backgroundColor: '#0b2613',
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 16,
        marginTop: 12,
    },
    logoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
    },
    logoImage: {
        height: 52,
        width: '60%',
    },
    divider: {
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.15)',
        marginBottom: 14,
    },
    contactGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginBottom: 14,
    },
    contactItem: {
        width: '50%',
        marginBottom: 10,
    },
    contactLabel: {
        color: '#7fa88c',
        fontSize: 10,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: 2,
    },
    contactValue: {
        color: '#cde5d4',
        fontSize: 13,
        fontWeight: '500',
    },
    emergency: {
        color: '#ff6b6b',
        fontWeight: '700',
    },
    copy: {
        color: 'rgba(255,255,255,0.3)',
        fontSize: 10,
        textAlign: 'center',
        marginTop: 4,
    },
});

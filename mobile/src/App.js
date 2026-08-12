import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AuthScreen from './screens/AuthScreen';
import AlertScreen from './screens/AlertScreen';
import CameraStreamScreen from './screens/CameraStreamScreen';
import EmergencySettingsScreen from './screens/EmergencySettingsScreen';
import SubscriptionScreen from './screens/SubscriptionScreen';
import { getToken, getUserProfile, saveUserProfile, subscriptionAPI } from './api';

const Tab = createBottomTabNavigator();

export default function App() {
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [userProfile, setUserProfile] = useState(null);

    useEffect(() => {
        checkToken();
    }, []);

    const checkToken = async () => {
        const token = await getToken();
        const profile = await getUserProfile();

        if (token) {
            setUserProfile(profile);

            try {
                const response = await subscriptionAPI.getCurrent();
                setUserProfile(response.data.user);
                await saveUserProfile(response.data.user);
            } catch (error) {
                // Keep cached profile if backend is unavailable at launch.
            }
        } else {
            setUserProfile(null);
        }

        setIsLoggedIn(!!token);
        setIsLoading(false);
    };

    const handleLoginSuccess = (profile) => {
        setUserProfile(profile || null);
        setIsLoggedIn(true);
    };

    const handleLogout = () => {
        setUserProfile(null);
        setIsLoggedIn(false);
    };

    const handleProfileUpdate = async (nextProfile) => {
        setUserProfile(nextProfile);
        if (nextProfile) {
            await saveUserProfile(nextProfile);
        }
    };

    const hasInactiveSubscription = Boolean(
        userProfile && !['active', 'trial'].includes(userProfile.subscriptionStatus)
    );
    const showProtectedTabs = isLoggedIn && !hasInactiveSubscription;

    if (isLoading) {
        return null;
    }

    return (
        <SafeAreaProvider>
            <NavigationContainer>
                {isLoggedIn ? (
                    <Tab.Navigator
                        screenOptions={{
                            headerShown: false,
                            tabBarActiveTintColor: '#1f6b32',
                            tabBarInactiveTintColor: '#5f7666',
                            tabBarLabelStyle: {
                                fontSize: 12,
                                fontWeight: '600',
                            },
                            tabBarStyle: {
                                backgroundColor: '#e8f2eb',
                                borderTopColor: '#bfd5c5',
                            },
                        }}
                    >
                        {showProtectedTabs ? (
                            <Tab.Screen
                                name="Alert"
                                options={{ tabBarLabel: 'Emergency Alert' }}
                            >
                                {() => <AlertScreen onLogout={handleLogout} />}
                            </Tab.Screen>
                        ) : null}
                        {showProtectedTabs ? (
                            <Tab.Screen
                                name="CCTV"
                                options={{ tabBarLabel: 'CCTV Stream' }}
                            >
                                {() => <CameraStreamScreen onLogout={handleLogout} />}
                            </Tab.Screen>
                        ) : null}
                        {showProtectedTabs ? (
                            <Tab.Screen
                                name="Emergency Settings"
                                options={{ tabBarLabel: 'Emergency Settings' }}
                            >
                                {() => (
                                    <EmergencySettingsScreen
                                        onLogout={handleLogout}
                                        profile={userProfile}
                                        onProfileUpdate={handleProfileUpdate}
                                    />
                                )}
                            </Tab.Screen>
                        ) : null}
                        <Tab.Screen
                            name="Subscription"
                            options={{ tabBarLabel: 'Subscription' }}
                        >
                            {() => (
                                <SubscriptionScreen
                                    onLogout={handleLogout}
                                    profile={userProfile}
                                    onProfileUpdate={handleProfileUpdate}
                                />
                            )}
                        </Tab.Screen>
                    </Tab.Navigator>
                ) : (
                    <AuthScreen onLoginSuccess={handleLoginSuccess} />
                )}
            </NavigationContainer>
        </SafeAreaProvider>
    );
}

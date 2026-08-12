# FarmSafe Mobile App

A React Native mobile app for the FarmSafe farm safety alert system. Works on iOS and Android.

## Features

- User registration and login
- GPS location capture
- Send alerts with location data
- WhatsApp notifications

## Prerequisites

- Node.js 16+
- React Native CLI: `npm install -g react-native-cli`
- iOS: Xcode 14+
- Android: Android Studio + SDK

## Installation

```bash
cd mobile
npm install
```

Configure your backend URL in `src/api.js` or set `EXPO_PUBLIC_API_URL` before building:

```js
const API_URL = 'http://35.177.146.194';
```

## Running

### iOS

```bash
npm run ios
```

### Android

```bash
npm run android
```

### Development Server

```bash
npm start
```

## Permissions Required

- **Location (GPS)**: To capture current location for alerts
- **Network**: To communicate with backend API

## Project Structure

```
mobile/
├── src/
│   ├── App.js          # Main app with auth flow
│   ├── api.js          # Backend API client
│   └── screens/
│       ├── AuthScreen.js    # Login & register
│       └── AlertScreen.js   # Alert & location
├── package.json
├── index.js
└── app.json
```

## Notes

- Update the API_URL in `src/api.js` to your AWS domain or load balancer URL
- For production, use `https://` and environment variables
- Test on real device for accurate GPS

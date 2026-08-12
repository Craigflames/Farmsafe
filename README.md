whoami
hostname
ls -la ~/.ssh# Farmsafe WhatsApp Alert App

This is a Flask-based backend API for a farm safety alert system that sends WhatsApp alerts when a drop is detected.

## Features

- User registration and login with JWT authentication
- Alert endpoint that saves location data and sends WhatsApp message to the user's phone
- Uses Twilio for WhatsApp messaging

## Setup

1. Install dependencies: `pip install -r requirements.txt`
2. Set up environment variables in a `.env` file:
   - `SECRET_KEY`: A secret key for JWT
   - `DATABASE_URL`: Database connection string (e.g., for SQLite: `sqlite:///farmsafe.db`)
   - `TWILIO_SID`: Your Twilio Account SID
   - `TWILIO_TOKEN`: Your Twilio Auth Token
   - `TWILIO_WHATSAPP_FROM`: Your approved Twilio WhatsApp sender number (E.164, e.g., `+1234567890`)
   - `TWILIO_WHATSAPP_NUMBER`: Optional backward-compatible fallback if `TWILIO_WHATSAPP_FROM` is not set

3. Run the app: `python Farmsafe.py`

## API Endpoints

- `GET /`: Health check
- `POST /register`: Register a new user (JSON: username, password, phone, email)
- `POST /login`: Login (JSON: username, password) -> returns JWT token
- `POST /alert`: Send alert (headers: Authorization: Bearer <token>, JSON: lat, lng)

## WhatsApp Setup

To use WhatsApp with Twilio:

1. Sign up for Twilio and enable WhatsApp in your console.
2. Complete WhatsApp sender approval for your business account.
3. Set your approved sender in `.env`:
   - `TWILIO_WHATSAPP_FROM=+<your-approved-number>`
4. Restart the Flask app after any `.env` change.

### One-Command WhatsApp Regression Test

Run this from the project root:

```bash
/Users/craiglane/Documents/Coding/Practice/.venv/bin/python test_farmsafe.py --phone +27656135219
```

The script will:

1. Register a temporary user
2. Login and obtain a JWT
3. Trigger `/alert`
4. Print Twilio message SIDs and any failed recipients

## Deployment

Deploy as a regular Flask app to your preferred hosting service.

## Mobile Clients

### Web UI (Browser)

A simple phone-friendly web app is included in `static/index.html`.

- Start the Flask app with `python Farmsafe.py`
- Open `http://localhost:5000/app` in your browser
- On a phone on the same network, open `http://<computer-ip>:5000/app`

This web UI can register users, log in, and send alerts with latitude/longitude.

### React Native Mobile App

A full React Native app for iOS and Android is in the `mobile/` folder.

Setup:

```bash
cd mobile
npm install
```

Configure your backend URL in `src/api.js` or set `EXPO_PUBLIC_API_URL` before building:

```js
const API_URL = 'https://YOUR_AWS_API_DOMAIN';
```

Run on iOS:

```bash
npm run ios
```

Run on Android:

```bash
npm run android
```

Features:

- Native register/login screens
- GPS location capture
- Alert with coordinates
- Session persistence

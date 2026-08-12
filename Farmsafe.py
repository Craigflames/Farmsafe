import os
import hashlib
import json
import jwt
import bcrypt
from datetime import datetime, timedelta
from pathlib import Path
from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import inspect, text
from flask_cors import CORS
from dotenv import load_dotenv
from jwt import PyJWTError
import requests
from requests.auth import HTTPBasicAuth, HTTPDigestAuth
from urllib.parse import quote_plus, unquote, urlsplit, urlunsplit
from waitress import serve

load_dotenv()

app = Flask(__name__)
CORS(app)

# ---------------- CONFIG ---------------- #

PORT = int(os.getenv('PORT', '5000'))
app.config['SECRET_KEY'] = os.getenv("SECRET_KEY")
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv("DATABASE_URL")

db = SQLAlchemy(app)

TWILIO_MESSAGES_API_URL = "https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"


def send_whatsapp_message(to, body, media_url=None):
    """Send a WhatsApp message via Twilio. Returns Twilio SID or raises on failure."""
    sid = os.getenv('TWILIO_SID')
    token = os.getenv('TWILIO_TOKEN')
    sender = (os.getenv('TWILIO_WHATSAPP_FROM') or os.getenv('TWILIO_WHATSAPP_NUMBER') or '').strip()

    placeholder_senders = {
        '',
        '+10000000000',
        '<your-approved-number>',
        'your-approved-number',
    }

    if not sid or not token or sender in placeholder_senders:
        raise ValueError('TWILIO_SID, TWILIO_TOKEN, or a valid TWILIO_WHATSAPP_FROM is not configured')

    to_number = to.strip()
    if not to_number.startswith('+'):
        to_number = f'+{to_number}'

    from_whatsapp = sender if sender.startswith('whatsapp:') else f'whatsapp:{sender}'
    to_whatsapp = to_number if to_number.startswith('whatsapp:') else f'whatsapp:{to_number}'

    payload = {
        'From': from_whatsapp,
        'To': to_whatsapp,
        'Body': body,
    }
    if media_url:
        payload['MediaUrl'] = media_url

    response = requests.post(
        TWILIO_MESSAGES_API_URL.format(sid=sid),
        data=payload,
        auth=HTTPBasicAuth(sid, token),
        timeout=10,
    )
    response.raise_for_status()
    return response.json().get('sid')

# ---------------- MODELS ---------------- #
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True)
    password = db.Column(db.String(200))
    phone = db.Column(db.String(20))
    email = db.Column(db.String(100))
    subscription_plan = db.Column(db.String(20), nullable=False, default='monthly')
    subscription_status = db.Column(db.String(20), nullable=False, default='active')
    subscription_expires_at = db.Column(db.DateTime)
    emergency_contacts = db.Column(db.Text)
    camera_snapshot_url = db.Column(db.String(500))
    camera_snapshot_urls = db.Column(db.Text)

class Alert(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)


class SubscriptionEvent(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, nullable=False)
    event_type = db.Column(db.String(50), nullable=False)
    plan = db.Column(db.String(20))
    status = db.Column(db.String(20))
    amount = db.Column(db.String(20))
    note = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)


TRIAL_DURATION = timedelta(days=14)
SALES_TEST_USERNAME = os.getenv('SALES_TEST_USERNAME', 'sales_test_account')
SALES_TEST_PASSWORD = os.getenv('SALES_TEST_PASSWORD', 'SalesTest123!')
SALES_TEST_EMAIL = os.getenv('SALES_TEST_EMAIL', 'sales-team@farmsafe.local')

SUBSCRIPTION_PLANS = {
    'monthly': timedelta(days=30),
    'yearly': timedelta(days=365),
    'premium_monthly': timedelta(days=30),
    'premium_yearly': timedelta(days=365),
}

SUBSCRIPTION_PRICES = {
    'monthly': '99.00',
    'yearly': '999.00',
    'premium_monthly': '199.00',
    'premium_yearly': '1999.00',
}

EMERGENCY_CONTACT_LIMITS = {
    'monthly': 1,
    'yearly': 1,
    'premium_monthly': 5,
    'premium_yearly': 5,
}

CAMERA_SNAPSHOT_LIMITS = {
    'monthly': 1,
    'yearly': 1,
    'premium_monthly': 3,
    'premium_yearly': 3,
}

PAYFAST_BASE_URL = {
    'sandbox': 'https://sandbox.payfast.co.za/eng/process',
    'production': 'https://www.payfast.co.za/eng/process',
}


def normalize_subscription_plan(value):
    plan = (value or '').strip().lower()
    return plan if plan in SUBSCRIPTION_PLANS else None


def format_subscription_plan(plan):
    return (plan or '').replace('_', ' ').title()


def get_emergency_contact_limit(plan):
    return EMERGENCY_CONTACT_LIMITS.get(plan, 1)


def get_camera_snapshot_limit(plan):
    return CAMERA_SNAPSHOT_LIMITS.get(plan, 1)


def normalize_emergency_contacts(value):
    if value is None:
        return []

    if isinstance(value, str):
        raw_items = value.replace(',', '\n').splitlines()
    elif isinstance(value, list):
        raw_items = value
    else:
        raw_items = []

    contacts = []
    seen = set()
    for raw_item in raw_items:
        contact = str(raw_item or '').strip()
        if not contact:
            continue
        if contact in seen:
            continue
        contacts.append(contact)
        seen.add(contact)
    return contacts


def get_user_emergency_contacts(user):
    if not user.emergency_contacts:
        return []

    try:
        parsed = json.loads(user.emergency_contacts)
    except (TypeError, ValueError):
        return []

    return normalize_emergency_contacts(parsed)


def get_user_camera_snapshot_urls(user):
    values = []

    if user.camera_snapshot_urls:
        try:
            parsed = json.loads(user.camera_snapshot_urls)
            values = normalize_emergency_contacts(parsed)
        except (TypeError, ValueError):
            values = []

    if not values and user.camera_snapshot_url:
        values = normalize_emergency_contacts([user.camera_snapshot_url])

    return [value for value in values if has_public_media_url(value)]


def has_public_media_url(value):
    return bool(value and value.startswith(('http://', 'https://')))


def get_public_base_url():
    value = (os.getenv('PUBLIC_BASE_URL') or '').strip().rstrip('/')
    return value


def build_snapshot_candidate_urls(source_url):
    candidates = []

    parsed = urlsplit(source_url)
    if parsed.scheme not in {'http', 'https'} or not parsed.hostname:
        return [source_url]

    def make_url(port=None):
        host = parsed.hostname
        if port:
            host = f"{host}:{port}"
        return urlunsplit((parsed.scheme, host, parsed.path, parsed.query, parsed.fragment))

    candidates.append(make_url(parsed.port))

    if parsed.port == 554:
        candidates.append(make_url(80))
        candidates.append(make_url(8080))
        candidates.append(make_url(None))

    seen = set()
    unique = []
    for item in candidates:
        if item and item not in seen:
            seen.add(item)
            unique.append(item)
    return unique


def persist_snapshot_from_source(user_id, source_url, index):
    parsed = urlsplit(source_url)
    username = unquote(parsed.username) if parsed.username else None
    password = unquote(parsed.password) if parsed.password else None

    auth_options = [None]
    if username:
        auth_options.append(HTTPDigestAuth(username, password or ''))
        auth_options.append(HTTPBasicAuth(username, password or ''))

    response = None
    for candidate_url in build_snapshot_candidate_urls(source_url):
        for auth in auth_options:
            try:
                current = requests.get(candidate_url, timeout=8, auth=auth)
            except requests.RequestException:
                continue

            content_type = (current.headers.get('content-type') or '').split(';')[0].strip().lower()
            if current.status_code == 200 and content_type.startswith('image/'):
                response = current
                break
        if response is not None:
            break

    if response is None:
        return None

    content_type = (response.headers.get('content-type') or '').split(';')[0].strip().lower()

    ext = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
    }.get(content_type, 'jpg')

    static_dir = Path(app.static_folder or 'static')
    snapshot_dir = static_dir / 'alert_snapshots'
    snapshot_dir.mkdir(parents=True, exist_ok=True)

    stamp = int(datetime.utcnow().timestamp())
    filename = f"u{user_id}_{stamp}_{index}.{ext}"
    path = snapshot_dir / filename
    path.write_bytes(response.content)
    return filename


def capture_snapshot_media_urls(user):
    base_url = get_public_base_url()
    if not base_url:
        return []

    source_urls = get_user_camera_snapshot_urls(user)[:get_camera_snapshot_limit(user.subscription_plan)]
    if not source_urls:
        return []

    media_urls = []
    for idx, source_url in enumerate(source_urls, start=1):
        filename = persist_snapshot_from_source(user.id, source_url, idx)
        if filename:
            media_urls.append(f"{base_url}/static/alert_snapshots/{filename}")
    return media_urls


def calculate_subscription_expiry(plan):
    return datetime.utcnow() + SUBSCRIPTION_PLANS[plan]


def extend_subscription_expiry(user, plan):
    base = datetime.utcnow()
    if user.subscription_expires_at and user.subscription_expires_at > base:
        base = user.subscription_expires_at
    return base + SUBSCRIPTION_PLANS[plan]


def refresh_subscription_status(user):
    if user.subscription_status in {'pending_payment', 'canceled'}:
        return
    if user.subscription_expires_at and user.subscription_expires_at < datetime.utcnow():
        if user.subscription_status == 'trial':
            user.subscription_status = 'trial_expired'
        else:
            user.subscription_status = 'expired'


def serialize_user(user):
    refresh_subscription_status(user)
    trial_days_left = None
    if user.subscription_status == 'trial' and user.subscription_expires_at:
        delta = user.subscription_expires_at - datetime.utcnow()
        trial_days_left = max(0, delta.days)
    emergency_contacts = get_user_emergency_contacts(user)
    camera_snapshot_urls = get_user_camera_snapshot_urls(user)
    return {
        'id': user.id,
        'username': user.username,
        'phone': user.phone,
        'email': user.email,
        'subscriptionPlan': user.subscription_plan,
        'subscriptionStatus': user.subscription_status,
        'subscriptionExpiresAt': (
            user.subscription_expires_at.isoformat() if user.subscription_expires_at else None
        ),
        'subscriptionPrice': SUBSCRIPTION_PRICES.get(user.subscription_plan),
        'trialDaysLeft': trial_days_left,
        'emergencyContacts': emergency_contacts,
        'emergencyContactLimit': get_emergency_contact_limit(user.subscription_plan),
        'cameraSnapshotUrl': camera_snapshot_urls[0] if camera_snapshot_urls else '',
        'cameraSnapshotUrls': camera_snapshot_urls,
        'cameraSnapshotLimit': get_camera_snapshot_limit(user.subscription_plan),
    }


def serialize_subscription_event(event):
    return {
        'id': event.id,
        'eventType': event.event_type,
        'plan': event.plan,
        'status': event.status,
        'amount': event.amount,
        'note': event.note,
        'createdAt': event.created_at.isoformat() if event.created_at else None,
    }


def log_subscription_event(user_id, event_type, plan=None, status=None, amount=None, note=None):
    event = SubscriptionEvent(
        user_id=user_id,
        event_type=event_type,
        plan=plan,
        status=status,
        amount=amount,
        note=note,
    )
    db.session.add(event)


def get_payfast_config():
    mode = 'sandbox' if os.getenv('PAYFAST_SANDBOX', 'true').lower() == 'true' else 'production'
    return {
        'merchant_id': os.getenv('PAYFAST_MERCHANT_ID'),
        'merchant_key': os.getenv('PAYFAST_MERCHANT_KEY'),
        'passphrase': os.getenv('PAYFAST_PASSPHRASE', ''),
        'return_url': os.getenv('PAYFAST_RETURN_URL'),
        'cancel_url': os.getenv('PAYFAST_CANCEL_URL'),
        'notify_url': os.getenv('PAYFAST_NOTIFY_URL'),
        'base_url': PAYFAST_BASE_URL[mode],
    }


def require_payfast_config():
    config = get_payfast_config()
    missing = [
        key for key in ('merchant_id', 'merchant_key', 'return_url', 'cancel_url', 'notify_url')
        if not config[key]
    ]
    if missing:
        return None, f"Missing PayFast configuration: {', '.join(missing)}"
    return config, None


def build_payfast_signature(payload, passphrase=''):
    filtered = []
    for key, value in payload.items():
        if key == 'signature' or value in (None, ''):
            continue
        filtered.append(f"{key}={quote_plus(str(value))}")

    if passphrase:
        filtered.append(f"passphrase={quote_plus(passphrase)}")

    return hashlib.md5('&'.join(filtered).encode('utf-8')).hexdigest()


def build_payfast_payment_url(user, plan):
    config, error = require_payfast_config()
    if error:
        return None, error

    plan_label = format_subscription_plan(plan)

    payload = {
        'merchant_id': config['merchant_id'],
        'merchant_key': config['merchant_key'],
        'return_url': config['return_url'],
        'cancel_url': config['cancel_url'],
        'notify_url': config['notify_url'],
        'name_first': user.username,
        'email_address': user.email or '',
        'm_payment_id': f"farmsafe-{user.id}-{plan}-{int(datetime.utcnow().timestamp())}",
        'amount': SUBSCRIPTION_PRICES[plan],
        'item_name': f"FarmSafe {plan_label} Subscription",
        'item_description': f"FarmSafe {plan_label} plan",
        'custom_str1': str(user.id),
        'custom_str2': plan,
    }
    payload['signature'] = build_payfast_signature(payload, config['passphrase'])
    query = '&'.join(f"{key}={quote_plus(str(value))}" for key, value in payload.items())
    return f"{config['base_url']}?{query}", None


def render_payment_page(title, message, accent_color, status_label):
    return f"""
    <!DOCTYPE html>
    <html lang=\"en\">
    <head>
        <meta charset=\"UTF-8\" />
        <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />
        <title>{title}</title>
        <style>
            :root {{
                --bg: #e5efe8;
                --card: #ffffff;
                --ink: #0f341c;
                --muted: #4c6754;
                --accent: {accent_color};
            }}

            * {{ box-sizing: border-box; }}

            body {{
                margin: 0;
                min-height: 100vh;
                display: grid;
                place-items: center;
                padding: 24px;
                font-family: Avenir Next, Segoe UI, sans-serif;
                background: radial-gradient(circle at top, #f7fbf8 0, #dde8e1 48%, #d4e2da 100%);
                color: var(--ink);
            }}

            .card {{
                width: min(100%, 440px);
                background: var(--card);
                border-radius: 24px;
                padding: 28px;
                box-shadow: 0 20px 48px rgba(11, 38, 19, 0.16);
                border: 1px solid #c8d9cf;
            }}

            .badge {{
                display: inline-block;
                padding: 8px 14px;
                border-radius: 999px;
                font-size: 12px;
                font-weight: 800;
                color: #fff;
                background: var(--accent);
                margin-bottom: 14px;
                letter-spacing: 0.04em;
            }}

            h1 {{
                margin: 0 0 10px;
                font-size: 28px;
            }}

            p {{
                margin: 0 0 16px;
                color: var(--muted);
                line-height: 1.6;
            }}

            .steps {{
                background: #f2f8f4;
                border: 1px solid #d5e6db;
                border-radius: 16px;
                padding: 16px;
                margin: 18px 0;
            }}

            .steps b {{
                display: block;
                margin-bottom: 8px;
                color: var(--ink);
            }}

            .steps ol {{
                margin: 0;
                padding-left: 18px;
                color: var(--muted);
            }}

            .button {{
                display: inline-block;
                margin-top: 8px;
                text-decoration: none;
                background: var(--accent);
                color: #fff;
                border-radius: 12px;
                padding: 12px 18px;
                font-weight: 800;
            }}
        </style>
    </head>
    <body>
        <div class=\"card\">
            <div class=\"badge\">{status_label}</div>
            <h1>{title}</h1>
            <p>{message}</p>
            <div class=\"steps\">
                <b>What to do next</b>
                <ol>
                    <li>Return to the FarmSafe app.</li>
                    <li>Open the Subscription tab.</li>
                    <li>Tap Refresh Status to pull the latest payment result.</li>
                </ol>
            </div>
            <a class=\"button\" href=\"/\">Back To FarmSafe API</a>
        </div>
    </body>
    </html>
    """


def verify_payfast_signature(payload):
    config, error = require_payfast_config()
    if error:
        return False

    sent_signature = payload.get('signature', '')
    expected_signature = build_payfast_signature(payload, config['passphrase'])
    return sent_signature == expected_signature


def get_authenticated_user():
    token = request.headers.get('Authorization')
    decoded = verify_token(token)
    if not decoded:
        return None, (jsonify({"error": "Unauthorized"}), 401)

    user = User.query.get(decoded['user_id'])
    if not user:
        return None, (jsonify({"error": "User not found"}), 404)

    refresh_subscription_status(user)
    db.session.commit()
    return user, None


def require_active_subscription(user):
    if user.subscription_status not in {'active', 'trial'}:
        return jsonify({
            "error": "Active subscription required",
            "user": serialize_user(user),
        }), 403
    return None


def require_admin_key():
    configured_key = os.getenv('ADMIN_API_KEY')
    request_key = request.headers.get('X-Admin-Key')
    if not configured_key or request_key != configured_key:
        return jsonify({"error": "Admin authorization failed"}), 403
    return None


def ensure_user_subscription_columns():
    inspector = inspect(db.engine)
    if 'user' not in inspector.get_table_names():
        return

    existing_columns = {column['name'] for column in inspector.get_columns('user')}
    statements = []

    if 'subscription_plan' not in existing_columns:
        statements.append(
            "ALTER TABLE user ADD COLUMN subscription_plan VARCHAR(20) DEFAULT 'monthly'"
        )
    if 'subscription_status' not in existing_columns:
        statements.append(
            "ALTER TABLE user ADD COLUMN subscription_status VARCHAR(20) DEFAULT 'active'"
        )
    if 'subscription_expires_at' not in existing_columns:
        statements.append(
            'ALTER TABLE user ADD COLUMN subscription_expires_at DATETIME'
        )
    if 'emergency_contacts' not in existing_columns:
        statements.append(
            'ALTER TABLE user ADD COLUMN emergency_contacts TEXT'
        )
    if 'camera_snapshot_url' not in existing_columns:
        statements.append(
            'ALTER TABLE user ADD COLUMN camera_snapshot_url VARCHAR(500)'
        )
    if 'camera_snapshot_urls' not in existing_columns:
        statements.append(
            'ALTER TABLE user ADD COLUMN camera_snapshot_urls TEXT'
        )

    if not statements:
        return

    with db.engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
        connection.execute(text(
            "UPDATE user SET subscription_plan = COALESCE(subscription_plan, 'monthly')"
        ))
        connection.execute(text(
            "UPDATE user SET subscription_status = COALESCE(subscription_status, 'active')"
        ))


def ensure_sales_test_account():
    if not SALES_TEST_USERNAME or not SALES_TEST_PASSWORD:
        return

    hashed_password = bcrypt.hashpw(SALES_TEST_PASSWORD.encode(), bcrypt.gensalt()).decode()
    user = User.query.filter_by(username=SALES_TEST_USERNAME).first()
    expires_at = datetime.utcnow() + timedelta(days=365)

    if not user:
        user = User(
            username=SALES_TEST_USERNAME,
            password=hashed_password,
            email=SALES_TEST_EMAIL,
            subscription_plan='premium_yearly',
            subscription_status='active',
            subscription_expires_at=expires_at,
        )
        db.session.add(user)
    else:
        user.password = hashed_password
        user.email = SALES_TEST_EMAIL
        user.subscription_plan = 'premium_yearly'
        user.subscription_status = 'active'
        user.subscription_expires_at = expires_at

    db.session.commit()


with app.app_context():
    db.create_all()
    ensure_user_subscription_columns()
    ensure_sales_test_account()

# ---------------- AUTH ---------------- #
def generate_token(user_id):
    return jwt.encode({
        "user_id": user_id,
        "exp": datetime.utcnow() + timedelta(days=1)
    }, app.config['SECRET_KEY'], algorithm="HS256")

def verify_token(token):
    try:
        return jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
    except PyJWTError:
        return None

# ---------------- ROUTES ---------------- #

@app.route("/")
def home():
    return "✅ Production API running"

@app.route('/app')
def app_page():
    return app.send_static_file('index.html')

# REGISTER
@app.route('/register', methods=['POST'])
def register():
    data = request.json

    plan = normalize_subscription_plan(data.get('subscription_plan'))

    if not plan:
        return jsonify({"error": "Please choose a monthly or yearly subscription"}), 400

    if User.query.filter_by(username=data['username']).first():
        return jsonify({"error": "User exists"}), 400

    hashed = bcrypt.hashpw(data['password'].encode(), bcrypt.gensalt())

    trial_expires = datetime.utcnow() + TRIAL_DURATION

    user = User(
        username=data['username'],
        password=hashed.decode(),
        phone=data.get('phone'),
        email=data.get('email'),
        subscription_plan=plan,
        subscription_status='trial',
        subscription_expires_at=trial_expires,
    )

    db.session.add(user)
    db.session.flush()
    log_subscription_event(
        user_id=user.id,
        event_type='trial_started',
        plan=plan,
        status='trial',
        amount=None,
        note=f'14-day free trial started. Expires {trial_expires.strftime("%Y-%m-%d")}.',
    )
    db.session.commit()

    return jsonify({
        "message": "Account created. Your 14-day free trial has started.",
        "user": serialize_user(user),
    })

# LOGIN
@app.route('/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    if not username or not password:
        return jsonify({"error": "Missing username or password"}), 400

    user = User.query.filter_by(username=username).first()

    if not user:
        return jsonify({"error": "Invalid credentials"}), 401

    refresh_subscription_status(user)
    db.session.commit()

    if bcrypt.checkpw(password.encode(), user.password.encode()):
        token = generate_token(user.id)
        response = {"token": token, "user": serialize_user(user)}
        if user.subscription_status not in {'active', 'trial'}:
            response['message'] = 'Subscription payment or renewal required.'
        return jsonify(response)

    return jsonify({"error": "Invalid credentials"}), 401


@app.route('/subscription/me', methods=['GET'])
def subscription_me():
    user, error = get_authenticated_user()
    if error:
        return error

    return jsonify({"user": serialize_user(user)})


@app.route('/subscription/history', methods=['GET'])
def subscription_history():
    user, error = get_authenticated_user()
    if error:
        return error

    events = (
        SubscriptionEvent.query
        .filter_by(user_id=user.id)
        .order_by(SubscriptionEvent.created_at.desc())
        .limit(20)
        .all()
    )
    return jsonify({"events": [serialize_subscription_event(event) for event in events]})


@app.route('/alert/settings', methods=['GET'])
def alert_settings_get():
    user, error = get_authenticated_user()
    if error:
        return error

    return jsonify({
        "contacts": get_user_emergency_contacts(user),
        "contactLimit": get_emergency_contact_limit(user.subscription_plan),
        "cameraSnapshotUrl": (get_user_camera_snapshot_urls(user) or [''])[0],
        "cameraSnapshotUrls": get_user_camera_snapshot_urls(user),
        "cameraSnapshotLimit": get_camera_snapshot_limit(user.subscription_plan),
        "user": serialize_user(user),
    })


@app.route('/alert/settings', methods=['POST'])
def alert_settings_update():
    user, error = get_authenticated_user()
    if error:
        return error

    data = request.json or {}
    contacts = normalize_emergency_contacts(data.get('contacts'))
    contact_limit = get_emergency_contact_limit(user.subscription_plan)
    if len(contacts) > contact_limit:
        return jsonify({
            "error": f"Your plan supports up to {contact_limit} emergency contact{'s' if contact_limit != 1 else ''}."
        }), 400

    snapshot_urls = normalize_emergency_contacts(data.get('cameraSnapshotUrls'))
    if not snapshot_urls and data.get('cameraSnapshotUrl'):
        snapshot_urls = normalize_emergency_contacts([data.get('cameraSnapshotUrl')])

    snapshot_limit = get_camera_snapshot_limit(user.subscription_plan)
    if len(snapshot_urls) > snapshot_limit:
        return jsonify({
            "error": f"Your plan supports up to {snapshot_limit} camera snapshot URL{'s' if snapshot_limit != 1 else ''}."
        }), 400

    invalid_snapshot = next((url for url in snapshot_urls if not has_public_media_url(url)), None)
    if invalid_snapshot:
        return jsonify({
            "error": "Camera snapshot URL must be a public http:// or https:// image URL."
        }), 400

    user.emergency_contacts = json.dumps(contacts)
    user.camera_snapshot_urls = json.dumps(snapshot_urls)
    user.camera_snapshot_url = snapshot_urls[0] if snapshot_urls else None
    db.session.commit()

    return jsonify({
        "message": "Alert settings updated",
        "contacts": contacts,
        "contactLimit": contact_limit,
        "cameraSnapshotUrl": user.camera_snapshot_url or '',
        "cameraSnapshotUrls": snapshot_urls,
        "cameraSnapshotLimit": snapshot_limit,
        "user": serialize_user(user),
    })


@app.route('/subscription/checkout', methods=['POST'])
def subscription_checkout():
    user, error = get_authenticated_user()
    if error:
        return error

    data = request.json or {}
    plan = normalize_subscription_plan(data.get('plan'))
    if not plan:
        return jsonify({"error": "Please choose a valid subscription plan"}), 400

    payment_url, build_error = build_payfast_payment_url(user, plan)
    if build_error:
        return jsonify({"error": build_error}), 500

    user.subscription_plan = plan
    if user.subscription_status != 'active':
        user.subscription_status = 'pending_payment'
    log_subscription_event(
        user_id=user.id,
        event_type='checkout_started',
        plan=plan,
        status=user.subscription_status,
        amount=SUBSCRIPTION_PRICES[plan],
        note='Hosted PayFast checkout created.',
    )
    db.session.commit()

    return jsonify({
        "paymentUrl": payment_url,
        "plan": plan,
        "amount": SUBSCRIPTION_PRICES[plan],
    })


@app.route('/subscription/notify', methods=['POST'])
def subscription_notify():
    payload = request.form.to_dict(flat=True)

    if not payload:
        return 'no payload', 400

    if not verify_payfast_signature(payload):
        return 'invalid signature', 400

    if payload.get('payment_status') != 'COMPLETE':
        return 'ignored', 200

    plan = normalize_subscription_plan(payload.get('custom_str2'))
    user_id = payload.get('custom_str1')
    if not plan or not user_id:
        return 'invalid metadata', 400

    user = User.query.get(int(user_id))
    if not user:
        return 'user missing', 404

    user.subscription_plan = plan
    user.subscription_status = 'active'
    user.subscription_expires_at = extend_subscription_expiry(user, plan)
    log_subscription_event(
        user_id=user.id,
        event_type='payment_completed',
        plan=plan,
        status='active',
        amount=payload.get('amount_gross') or SUBSCRIPTION_PRICES[plan],
        note=f"PayFast payment completed. PF payment id: {payload.get('pf_payment_id', 'n/a')}",
    )
    db.session.commit()
    return 'ok', 200


@app.route('/payment/success', methods=['GET'])
def payment_success_page():
    return render_payment_page(
        'Payment Received',
        'Your FarmSafe payment was accepted. If the payment notification has already reached the server, your subscription will reactivate as soon as you refresh the Subscription tab.',
        '#1f6b32',
        'PAYMENT SUCCESS'
    )


@app.route('/payment/cancel', methods=['GET'])
def payment_cancel_page():
    return render_payment_page(
        'Payment Cancelled',
        'The payment was canceled before completion. Your subscription status has not changed. You can return to FarmSafe and start checkout again whenever you are ready.',
        '#b42318',
        'PAYMENT CANCELLED'
    )


@app.route('/admin/subscription/renew', methods=['POST'])
def admin_renew_subscription():
    auth_error = require_admin_key()
    if auth_error:
        return auth_error

    data = request.json or {}
    plan = normalize_subscription_plan(data.get('plan'))
    if not plan:
        return jsonify({"error": "Please specify a valid subscription plan"}), 400

    user = None
    if data.get('user_id'):
        user = User.query.get(data['user_id'])
    elif data.get('username'):
        user = User.query.filter_by(username=data['username']).first()

    if not user:
        return jsonify({"error": "User not found"}), 404

    user.subscription_plan = plan
    user.subscription_status = 'active'
    user.subscription_expires_at = extend_subscription_expiry(user, plan)
    log_subscription_event(
        user_id=user.id,
        event_type='admin_renewed',
        plan=plan,
        status='active',
        amount=SUBSCRIPTION_PRICES[plan],
        note='Renewed from admin endpoint.',
    )
    db.session.commit()
    return jsonify({"message": "Subscription renewed", "user": serialize_user(user)})


@app.route('/admin/subscription/cancel', methods=['POST'])
def admin_cancel_subscription():
    auth_error = require_admin_key()
    if auth_error:
        return auth_error

    data = request.json or {}
    user = None
    if data.get('user_id'):
        user = User.query.get(data['user_id'])
    elif data.get('username'):
        user = User.query.filter_by(username=data['username']).first()

    if not user:
        return jsonify({"error": "User not found"}), 404

    user.subscription_status = 'canceled'
    user.subscription_expires_at = datetime.utcnow()
    log_subscription_event(
        user_id=user.id,
        event_type='admin_canceled',
        plan=user.subscription_plan,
        status='canceled',
        amount=None,
        note='Canceled from admin endpoint.',
    )
    db.session.commit()
    return jsonify({"message": "Subscription canceled", "user": serialize_user(user)})

# ALERT
@app.route('/alert', methods=['POST'])
def alert():
    user, error = get_authenticated_user()
    if error:
        return error

    subscription_error = require_active_subscription(user)
    if subscription_error:
        return subscription_error

    data = request.json or {}

    new_alert = Alert(
        user_id=user.id,
        latitude=data['lat'],
        longitude=data['lng']
    )

    db.session.add(new_alert)
    db.session.commit()

    print(f"🚨 ALERT: {data['lat']}, {data['lng']}")

    # Send WhatsApp message via Twilio
    delivered_to = 0
    attached_media = 0
    message_sids = []
    failed_recipients = []

    recipients = []
    if user and user.phone:
        recipients.append(user.phone)
    recipients.extend(get_user_emergency_contacts(user)[:get_emergency_contact_limit(user.subscription_plan)])
    recipients = list(dict.fromkeys(recipients))

    if recipients:
        media_urls = capture_snapshot_media_urls(user)
        alert_body = (
            f"🚨 FarmSafe emergency alert for {user.username} at {data['lat']}, {data['lng']}. "
            f"Map: https://maps.google.com/?q={data['lat']},{data['lng']}"
        )
        # Send one image with caption if available, otherwise plain text
        media_url = media_urls[0] if media_urls else None
        if media_url:
            attached_media = 1

        for recipient in recipients:
            try:
                msg_id = send_whatsapp_message(recipient, alert_body, media_url=media_url)
                delivered_to += 1
                message_sids.append(msg_id)
                print(f"WhatsApp message queued: id={msg_id} to={recipient}")
            except Exception as e:
                failed_recipients.append({
                    'to': recipient,
                    'errorMessage': str(e),
                })
                print(f"Failed to send WhatsApp message to {recipient}: {e}")

    return jsonify({
        "status": "alert saved",
        "recipientCount": delivered_to,
        "attachedMediaCount": attached_media,
        "messageIds": message_sids,
        "twilioMessageSids": message_sids,
        "failedRecipients": failed_recipients,
    })


if __name__ == '__main__':
    serve(app, host='0.0.0.0', port=PORT, threads=32)
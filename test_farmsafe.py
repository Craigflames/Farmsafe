import uuid
import argparse
from Farmsafe import app


def test_emergency_contacts_are_scoped_per_user():
    client = app.test_client()

    user_a = f"user_a_{uuid.uuid4().hex[:8]}"
    user_b = f"user_b_{uuid.uuid4().hex[:8]}"

    for username, password in [(user_a, "password123"), (user_b, "password123")]:
        reg_resp = client.post('/register', json={
            "username": username,
            "password": password,
            "phone": f"+27{uuid.uuid4().hex[:9]}",
            "subscription_plan": "monthly"
        })
        assert reg_resp.status_code == 200, reg_resp.get_json()

        login_resp = client.post('/login', json={
            "username": username,
            "password": password,
        })
        assert login_resp.status_code == 200, login_resp.get_json()

    user_a_login = client.post('/login', json={"username": user_a, "password": "password123"})
    user_b_login = client.post('/login', json={"username": user_b, "password": "password123"})
    token_a = user_a_login.get_json()["token"]
    token_b = user_b_login.get_json()["token"]

    contacts_a = ["+27111111111"]
    contacts_b = ["+27222222222"]

    save_a = client.post('/alert/settings', json={
        "contacts": contacts_a,
        "cameraSnapshotUrls": [],
    }, headers={"Authorization": token_a})
    assert save_a.status_code == 200, save_a.get_json()

    save_b = client.post('/alert/settings', json={
        "contacts": contacts_b,
        "cameraSnapshotUrls": [],
    }, headers={"Authorization": token_b})
    assert save_b.status_code == 200, save_b.get_json()

    settings_a = client.get('/alert/settings', headers={"Authorization": token_a})
    settings_b = client.get('/alert/settings', headers={"Authorization": token_b})

    assert settings_a.status_code == 200, settings_a.get_json()
    assert settings_b.status_code == 200, settings_b.get_json()
    assert settings_a.get_json()["contacts"] == contacts_a
    assert settings_b.get_json()["contacts"] == contacts_b
    assert settings_a.get_json()["contacts"] != settings_b.get_json()["contacts"]


def run_test(phone):
    client = app.test_client()
    username = f"user_{uuid.uuid4().hex[:8]}"

    # 1. Register
    reg_resp = client.post('/register', json={
        "username": username,
        "password": "password123",
        "phone": phone,
        "subscription_plan": "monthly"
    })
    print(f"register: {reg_resp.status_code}")

    # 2. Login
    login_resp = client.post('/login', json={
        "username": username,
        "password": "password123"
    })
    data = login_resp.get_json()
    token = data.get('token') if login_resp.status_code == 200 else None
    print(f"login: {login_resp.status_code}")

    # 3. Alert
    if token:
        alert_resp = client.post('/alert', 
            json={"lat": -33.9249, "lng": 18.4241},
            headers={"Authorization": f"Bearer {token}"}
        )
        # Fallback if 401
        if alert_resp.status_code == 401:
            alert_resp = client.post('/alert', 
                json={"lat": -33.9249, "lng": 18.4241},
                headers={"Authorization": token}
            )
        print(f"alert: {alert_resp.status_code}")
        
        alert_data = alert_resp.get_json() if alert_resp.is_json else {}
        print(f"recipient_count: {alert_data.get('recipientCount', 0)}")
        print(f"twilio_sids: {alert_data.get('twilioMessageSids', [])}")
        print(f"failed_recipients: {alert_data.get('failedRecipients', [])}")
    else:
        print("alert: skipped")
        print("twilio_sids: []")
        print("failed_recipients: []")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('--phone', required=True)
    args = parser.parse_args()
    run_test(args.phone)

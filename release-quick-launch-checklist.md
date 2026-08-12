# FarmSafe Quick Launch Checklist

Date:
Owner:
Version/Commit:
Environment: Production

## 1) Pre-Launch (Go/No-Go)

- [ ] .env loaded on server
- [ ] SECRET_KEY is strong (32+ chars)
- [ ] PAYFAST_SANDBOX=false
- [ ] TWILIO_WHATSAPP_FROM set to approved sender
- [ ] TWILIO_WHATSAPP_FROM is not Twilio sandbox default (+14155238886)
- [ ] Backend restarted after env changes

## 2) Smoke Tests (Must Pass)

- [ ] WhatsApp test command run:
  - /Users/craiglane/Documents/Coding/Practice/.venv/bin/python test_farmsafe.py --phone +27656135219
- [ ] Alert response: status 200
- [ ] recipient_count >= 1
- [ ] twilio_sids is non-empty
- [ ] failed_recipients is empty

## 3) Payment Verification (Must Pass)

- [ ] One live checkout completed
- [ ] /subscription/notify received and processed
- [ ] Subscription status became active

## 4) 5-Minute Health Check

- [ ] No unhandled backend exceptions
- [ ] No Twilio send failure burst
- [ ] No PayFast notify/signature failure burst
- [ ] New alert row visible in DB

## 5) Decision

- Go/No-Go:
- Time:
- Notes:

## 6) If Rollback Needed

- [ ] Revert to last known-good credentials/config
- [ ] Restart backend
- [ ] Re-run WhatsApp smoke test
- [ ] Confirm service restored

# FarmSafe Release Incident Log

Date:
Release Owner:
Environment: Production
Version/Commit:
Start Time:

## 1) Pre-Release Gate

- Env validated (.env loaded): Yes/No
- PAYFAST_SANDBOX=false: Yes/No
- TWILIO_WHATSAPP_FROM is production-approved (not +14155238886): Yes/No
- WhatsApp smoke test passed: Yes/No
  - recipientCount:
  - twilioMessageSids:
  - failedRecipients:
- Payment live test passed: Yes/No
- Go/No-Go Decision:
- Decision Time:

## 2) Timeline (UTC or Local, choose one)

- [HH:MM] Release started
- [HH:MM] Backend restarted
- [HH:MM] First WhatsApp alert test triggered
- [HH:MM] Twilio status checked
- [HH:MM] First live payment tested
- [HH:MM] Subscription notify confirmed
- [HH:MM] Release completed

## 3) WhatsApp Monitoring

- Test recipient phone:
- Alert API status code:
- API payload summary:
  - status:
  - recipientCount:
  - twilioMessageSids:
  - failedRecipients:
- Twilio console message status:
- Delivery latency (seconds):
- Errors/codes (if any):

## 4) Payments Monitoring (PayFast)

- Checkout attempt ID/reference:
- Payment completed in gateway: Yes/No
- /subscription/notify received: Yes/No
- Signature verification passed: Yes/No
- User subscription status after notify:
- Subscription history event logged: Yes/No
- Errors (if any):

## 5) API/System Health

- 5xx error count (first 5 min):
- 401/403 anomaly observed: Yes/No
- Unhandled exceptions observed: Yes/No

- Notable log lines
  -

  -
  -

## 6) Data Integrity Checks

- Alert row written to DB: Yes/No
- Lat/Lng correct: Yes/No
- Timestamp correct timezone: Yes/No
- Recipient fanout correct per plan: Yes/No

## 7) Incident Records (repeat per incident)

Incident #:

- Time detected:
- Severity: Low/Medium/High/Critical
- Symptom:
- Affected users:
- Root cause (known/unknown):
- Immediate mitigation:
- Owner:
- Status: Open/Monitoring/Resolved
- Resolution time:
- Follow-up action:

## 8) Rollback Section

- Rollback triggered: Yes/No
- Trigger reason:
- Rollback start time:
- Steps executed:
  1.
  2.
  3.
- Rollback verification result:
- Service restored time:

## 9) Sign-Off

- Final status: Stable/Monitoring/Rolled back
- Open risks:
- Action items for next 24h:
  1.
  2.
  3.
- Signed by:
- End Time:

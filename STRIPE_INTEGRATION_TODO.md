# Stripe Checkout

Embedded form (`ui_mode: "form"`). Remaining setup lives in this file.

## Values to Replace

The following values are placeholders and must be updated before going live.

**Files containing placeholders:**
- [src/routes/api/create-checkout-session.ts](src/routes/api/create-checkout-session.ts)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| mode | payment | Set to "payment" for one-time charges or "subscription" for recurring billing. `payment_method_collection` is only sent when mode is `subscription`. |
| line_items[].price | price_... | Your actual Stripe Price ID from the Dashboard (https://dashboard.stripe.com/prices) or API. |

## Configured Parameters

These parameters were configured in Checkout Studio and are already set correctly.

**Files containing these parameters:**
- [src/routes/api/create-checkout-session.ts](src/routes/api/create-checkout-session.ts)

| Parameter | Value |
|-----------|-------|
| ui_mode | form |
| billing_address_collection | auto |
| phone_number_collection | { enabled: false } |
| automatic_tax | { enabled: false } |
| submit_type | auto |
| integration_identifier | custom_embedded_web_0001 |

`payment_method_collection` is not sent. Mode is `payment`.

## Setup and next steps

### Environment variables

Server-only. Do not prefix with `VITE_`.

- `STRIPE_SECRET_KEY` — secret key from https://dashboard.stripe.com/test/apikeys

Browser. Must be prefixed with `VITE_` because this app uses Vite.

- `VITE_STRIPE_PUBLISHABLE_KEY` — publishable key from the same page

The server reads `process.env.STRIPE_SECRET_KEY`. The form reads `import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY`. `.grok/app-env.json` only keeps `VITE_` keys, so the publishable key can go there. The secret key has to be a real process environment variable on the server. Do not put either key in source.

### API version

The installed Stripe server SDK (stripe@23) pins `2026-09-30.endive`, which is later than `2026-03-25.dahlia`. The session is created on that version. No payment-form preview header is set. Stripe.js is loaded from `https://js.stripe.com/dahlia/stripe.js` in [src/routes/__root.tsx](src/routes/__root.tsx). It is not bundled.

### Project structure

- [src/routes/api/create-checkout-session.ts](src/routes/api/create-checkout-session.ts) — `POST /api/create-checkout-session`, returns `{ client_secret }`
- [src/components/checkout-form.tsx](src/components/checkout-form.tsx) — mounts the form in `#checkout-form`
- [src/components/cards-desk.tsx](src/components/cards-desk.tsx) — the form is on Cards, under Money

### How it works

1. Cards renders `#checkout-form`.
2. The browser loads Stripe.js from Stripe, then `POST /api/create-checkout-session`.
3. The server creates a Checkout Session in `form` mode and returns `client_secret`.
4. `initCheckoutFormSdk` mounts the expanded form. Confirm calls `actions.confirm`.

### Testing

Use Stripe test mode and a test card from https://docs.stripe.com/testing (4242 4242 4242 4242, any future expiry, any CVC). The call will fail until `price_...` is a real Price id and both keys are set.

### Next steps

- Replace `price_...` with the live Price.
- Decide whether this stays a one-time payment or becomes a subscription. If it becomes a subscription, set `mode` to `"subscription"` and then include `payment_method_collection: "always"`.
- Fulfill `checkout.session.completed` on your side when you are ready to record the payment. No webhook handler was added.
- There is no customer or subscription id stored. This app had no Stripe customer table to attach one to.

### Resources

- https://support.stripe.com
- https://docs.stripe.com/mcp

# UAE Pass sign-in: status and plan

**Status: not built.** The sign-in page shows a disabled "Sign in with UAE Pass" button marked "Planned". Athar does not imitate the UAE Pass sign-in screen and does not collect Emirates ID details.

## Why it is not available yet

UAE Pass is the UAE's national digital identity, run by TDRA with Abu Dhabi and Dubai digital authorities. Only approved service providers can use it. To switch it on, Athar needs:

1. **Onboarding as a service provider** through the UAE Pass programme (application, use-case description, and a sponsoring entity or trade licence).
2. **Staging credentials** (client ID and secret) for the UAE Pass staging environment, then a round of testing and an assessment by the UAE Pass team.
3. **Production credentials**, issued after the assessment passes.

A student team cannot complete this inside the hackathon, so the honest position is "planned".

## How it would plug in

UAE Pass uses OAuth 2.0 / OpenID Connect (authorization-code flow). Athar's accounts live in Supabase Auth, so the integration is:

1. "Sign in with UAE Pass" sends the user to the UAE Pass authorization endpoint with Athar's client ID and redirect URL.
2. UAE Pass returns a code to `/auth/uaepass/callback`.
3. A server route exchanges the code for tokens and reads the user's profile (name, verified mobile, Emirates ID type).
4. The route finds or creates the matching Supabase user and starts the session. New users choose customer or farmer as today.
5. The verified identity is stored on the profile, which would let Athar mark farm owners as identity-verified and speed up farm verification.

Nothing in the database blocks this: `profiles` is keyed by the Supabase user id, and roles are assigned the same way whichever sign-in method is used.

## What it would add for users

- No new password to remember.
- A verified name and mobile number, which makes farm verification faster and reservations more trustworthy.
- A familiar, government-backed sign-in for farmers who are less comfortable with email accounts.

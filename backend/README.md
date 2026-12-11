# Backend setup

LinkedIn sign-in uses OpenID Connect and requests
`openid profile w_member_social`. In LinkedIn Developer Portal, enable **Sign
In with LinkedIn using OpenID Connect** and **Share on LinkedIn**, and add the
exact value of `LINKEDIN_REDIRECT_URI` from `backend/.env` to the app's
authorized redirect URLs.

Existing databases can remove the Company Page schema with:

```sh
psql "$DATABASE_URL" -f sql/migrations/20261211_personal_profile_only.sql
```

The migration drops organization columns and tables. Pending Company Page
posts are marked failed so they cannot be accidentally published to a personal
profile; posts that were processing are marked for manual verification.

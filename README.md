# Expense Tracker

A personal finance tracker with accounts, income and expenses, charts, and monthly budgets.

## Deploy to Netlify

1. Push this project to GitHub and import that repository in Netlify.
2. In **Site configuration → Environment variables**, add `MONGODB_URI` with your MongoDB Atlas connection string. Add `SESSION_SECRET` with a randomly generated value of at least 32 characters. Keep both values private.
3. In MongoDB Atlas, allow network access from Netlify (or use `0.0.0.0/0` if your Atlas plan does not support Netlify's changing outbound IPs). Use a database user with access to the `expense_tracker` database.
4. Set the Netlify build command to `npm install` and the publish directory to `public`. The included `netlify.toml` already sets these paths and routes `/api/*` to the function.
5. Deploy the site. After changing environment variables, trigger a new deploy. Open the site and create an account.

The API stores accounts, entries, and budgets in `expense_tracker.personal_expenses`. The old `expense_tracker.expenses` collection is not changed or automatically assigned to an account. Existing accounts from the local in-memory demo do not carry over.

## Run locally

Requires Node.js 20.12 or later and MongoDB Atlas. Add `MONGODB_URI` and a `SESSION_SECRET` of at least 32 characters to a private `.env` file, then run `npm install` and `npm start`. Open <http://127.0.0.1:3000>.

Do not commit `.env`. Keep independent database backups. Sessions expire after eight hours; there is no password recovery.

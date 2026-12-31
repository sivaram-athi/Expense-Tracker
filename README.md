# Expense Tracker

A local React and Node.js expense tracker with separate username/password accounts, income and expenses, charts and monthly budgets.

Requirements: Node.js 20.12 or later, MongoDB Atlas, and read/write access to expense_tracker.personal_expenses. Set MONGODB_URI in the private .env file. Never commit or share .env.

In this folder run npm install, then npm start. Open http://127.0.0.1:3000 and create an account. Stop the server with Ctrl+C.

Accounts, entries and budgets are stored in expense_tracker.personal_expenses. The old expense_tracker.expenses collection is untouched and is not automatically assigned to an account.

Demo without Atlas: in PowerShell run $env:DEMO='1'; npm start. Demo accounts and data exist only in memory and disappear on restart. Remove-Item Env:DEMO before starting Atlas mode in that terminal.

Preview sample shows temporary example data without changing your entries. Return to your data to make changes.

This app binds to localhost only. It is not ready for public deployment or access from other devices. Sessions are in memory and end when the server restarts; there is no password recovery. Keep independent database backups.
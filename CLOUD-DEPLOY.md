# Run the website online with a private client ledger

This project uses a Node.js server and MySQL; GitHub Pages alone can only host static files. Deploy the repository as a Railway web service and add a Railway MySQL service. Railway can redeploy the web service automatically whenever you push a correction to the connected GitHub branch.

## First deployment

1. In Railway, create a project and choose **Deploy from GitHub repo**. Connect `1995Shabbir/my-first-website` and select the `main` branch. Keep automatic deployments enabled.
2. Add a **MySQL** service to the same Railway project. Use its persistent volume/database; do not use a temporary/local database file.
3. In the web service's **Variables**, add the following. Replace `MySQL` in the reference expressions if you named the database service differently:

   ```text
   HOST=0.0.0.0
   ADMIN_USERNAME=your-admin-name
   ADMIN_PASSWORD=a-long-unique-password
   DB_HOST=${{MySQL.MYSQLHOST}}
   DB_PORT=${{MySQL.MYSQLPORT}}
   DB_NAME=${{MySQL.MYSQLDATABASE}}
   DB_USER=${{MySQL.MYSQLUSER}}
   DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
   ```

   Generate a unique password and keep it only in Railway's Variables. Never commit database or admin passwords to GitHub. Railway supplies `PORT` automatically.
4. Open the MySQL service's **Connect** page and use its private/internal connection variables for the web service. Apply the repository's root `schema.sql` to that database once (Railway's MySQL console/client or a secure MySQL client). It creates the `faiz_it_solution` database and required tables. If Railway has already created a database with a different name, set `DB_NAME` to that name and run the table definitions after the `CREATE DATABASE`/`USE` lines.
5. Deploy/redeploy the web service and wait until `/api/health` reports a connected database. Use the Railway-generated HTTPS domain to open the website and test a booking. Keep the booking/ledger IDs for testing.
6. Open **Client records** or **Client lookup**. The browser asks for the admin username/password. These pages and their records APIs are protected; public visitors can submit a booking but cannot view the ledger. Use HTTPS only and do not share the admin password.

## Making changes from GitHub

Edit files on GitHub (or push commits to the connected `main` branch). Railway detects the commit, builds the Node app, and deploys it. Check the Railway deployment log and `/api/health` after each deployment. GitHub Pages is not the online app server; use the Railway HTTPS URL. You may disable Pages in **Settings → Pages** to avoid maintaining a separate, stale static copy.

## Important notes

- This app still needs a persistent MySQL service. The existing MySQL API rejects remote requests unless they pass through the Node server; the Node server now authorizes admin pages/ledger routes and accepts public booking submissions.
- The current `client-records.html` page is an admin tool. Its authentication is HTTP Basic Auth, so Railway's HTTPS URL is required. Set strong secrets in Railway and rotate them if exposed.
- Browser-local records from older use are not automatically copied to the hosted database. Export any old records before switching and import/migrate them separately; do not assume they are already in Railway MySQL.
- Existing Google Sheets integration is optional. A booking is saved in MySQL independently; leave `sheets-config.js` unconfigured if you do not want Sheets.
- Before real customer use, confirm the database has backups and restrict access to Railway/project credentials.

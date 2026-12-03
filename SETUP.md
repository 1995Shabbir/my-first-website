# Faiz IT Solution setup

## 1. Connect the site to local MySQL

The site uses a Node.js API between the browser and MySQL. The browser never receives your database password. MySQL should be running on this computer; the API binds to `127.0.0.1` by default and rejects database API requests from other devices.

1. Install Node.js and MySQL 8. The Windows MySQL service should be running.
2. Open MySQL Workbench and connect to the local server.
3. Open and run [`database/schema.sql`](./database/schema.sql). It creates the `faiz_it_solution` database and its `clients`, `bookings`, and `submissions` tables.
4. In Workbench, create a restricted app account. Replace the sample password before running these statements:

   ```sql
   CREATE USER 'faiz_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_A_STRONG_PASSWORD';
   GRANT SELECT, INSERT, UPDATE, DELETE ON faiz_it_solution.* TO 'faiz_app'@'localhost';
   ```

   If `faiz_app` already exists, use `ALTER USER` to set its password instead of running `CREATE USER` again.
5. In PowerShell, copy the example settings and open the new file:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Set `DB_PASSWORD` to the password you chose above. `.env` is ignored by Git; do not share or publish it.
6. In this folder, install dependencies and start the site:

   ```powershell
   npm install
   npm start
   ```

7. Open `http://127.0.0.1:3000/api/health`. A connected response confirms the app can reach MySQL. Then test a form and check the records in [`client-records.html`](./client-records.html); use [`client.html`](./client.html) to look up a client, booking, or form ID.

The booking, contact, career, and internship forms keep a browser-local copy and also try to save to MySQL. If MySQL is not configured or unavailable, the page reports the problem and retains the browser-local copy. The records page uses MySQL when available and otherwise clearly indicates that it is showing only this browser's records.

Records already present in `localStorage` are not automatically copied into MySQL. Download a JSON backup from the records page before switching, if you need to preserve any existing browser-only records.

The records manager has no login, so anyone using this Windows account can open it. Keep the website bound to `127.0.0.1`; do not set `HOST=0.0.0.0` or expose it to a network without adding authentication.

If `/api/health` reports that MySQL rejected the account, reset the local app user's password in Workbench and put the exact same password in `.env`:

```sql
ALTER USER 'faiz_app'@'localhost' IDENTIFIED BY 'YOUR_NEW_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON faiz_it_solution.* TO 'faiz_app'@'localhost';
```

Save `.env`, stop `npm start` with `Ctrl+C`, and start it again so Node.js reloads the settings. The API permits MySQL public-key retrieval only when `DB_HOST` is a loopback address, such as `127.0.0.1`.

## 2. Optionally save copies to Google Sheets

1. Create a Google Sheet and open **Extensions > Apps Script**.
2. Replace the editor contents with [`google-apps-script/Code.gs`](./google-apps-script/Code.gs), save, and choose `setupSheet` in the function list.
3. Run `setupSheet` and approve the requested permissions. It creates or initializes the `Enquiries`, `Clients`, and `Bookings` tabs.
4. In Apps Script, choose **Deploy > New deployment > Web app**. Set **Execute as** to your account and **Who has access** to **Anyone**, deploy, and copy the Web app URL ending in `/exec`.
5. Set the endpoint in [`sheets-config.js`](./sheets-config.js):

   ```js
   window.FAIZ_SHEETS_ENDPOINT = "PASTE_YOUR_WEB_APP_URL_HERE";
   ```

Career and internship applications are written to `Enquiries`. The client booking form creates or updates one client per email in `Clients` and creates a separate `Bookings` row. Booking status begins as `Requested`; requested times are preferences, not confirmed appointments. After updating `Code.gs`, publish a new version from **Deploy > Manage deployments > Edit > New version > Deploy**.

Google Sheets is optional and separate from MySQL. The browser uses a cross-origin `no-cors` request, so it cannot confirm the Apps Script response; check the Sheet after submitting. The public web-app URL can be called by anyone, so do not collect passwords, payment information, or other sensitive information in forms.

## 3. Use the site on this computer

Keep the terminal and computer running while using the local site. Stop the server with `Ctrl+C`.

## 4. Publish the site online

A static website host cannot connect to MySQL running on this computer. The local MySQL API is deliberately limited to this computer. For public access to shared records, deploy the API and database to a secure online host and add authentication before making the records manager available.

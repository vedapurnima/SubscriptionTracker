# SubTrack

SubTrack is a web app for keeping recurring subscriptions in one place. It helps people see what they have signed up for, when renewals are due, and how recurring services add up over time. Subscription amounts can be recorded in Indian rupees (INR) or US dollars (USD); totals remain separate by currency and are not converted.

## Why use SubTrack?

Recurring charges are easy to overlook when they are spread across streaming, music, software, storage, and other services. SubTrack provides a single, private view of those commitments, highlights upcoming renewals, and estimates recurring spend so users can make informed decisions. It records subscription details and payment history; it does **not** charge a payment method or cancel subscriptions with providers.

## Features

- **Account access:** Register, log in, log out, validate a saved session, and access the password-reset endpoint. API access uses expiring JWT bearer tokens.
- **Subscription management:** Add, view, edit, pause, resume, and cancel subscriptions. Record the service name, category, amount, billing frequency, start date, next renewal date, and review date.
- **Dashboard:** See active subscription totals, estimated monthly and annual spend, upcoming renewals, and subscriptions that may need review.
- **Analytics:** Explore estimated recurring spend over time and by category. The app identifies repeated service names and provides review suggestions with potential annual savings estimates.
- **Renewal calendar:** View active subscriptions on a calendar according to their billing cycles.
- **Search and filters:** Find subscriptions and narrow the list by status or category.
- **Payment records:** Record a payment date, amount, and status against a subscription. These are personal records only; no payment is processed.
- **Profile and appearance settings:** View and update profile details, choose a light or dark theme, and set local reminder/summary preferences.
- **CSV export:** Export subscription details for personal record keeping.
- **User data separation:** Authenticated API operations scope subscription and payment data to the signed-in user.
- **Currency support:** Subscription amounts can use INR or USD. Totals remain separate by currency; no exchange-rate conversion is applied.

Estimates are informational, not bank transactions or financial advice. Subscription prices are entered and maintained by the user; SubTrack does not fetch live prices from subscription providers.

**Important recovery limitation:** The current password-reset endpoint accepts an email address and a new password without an email-verification or other identity-confirmation step. Do not expose it as a production account-recovery flow until a verification mechanism has been implemented. Reminder and summary preferences are saved in the browser; SubTrack does not currently send push, email, or calendar notifications.

## Technology stack

| Area             | Technology                                   | Role                                                                                                 |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Frontend         | React, JavaScript, Vite                      | Builds the single-page interface and provides the local development server and production bundler.   |
| Routing          | React Router                                 | Maps login, dashboard, subscriptions, analytics, calendar, and settings views to client-side routes. |
| HTTP client      | Axios                                        | Calls the API and attaches the saved JWT to authenticated requests.                                  |
| Charts and icons | Recharts, Lucide React                       | Renders spending visualizations and interface icons.                                                 |
| Styling          | CSS                                          | Provides the application layout, responsive styling, and light/dark themes.                          |
| Backend          | Python, FastAPI, Pydantic                    | Implements the HTTP API, request validation, and interactive OpenAPI documentation.                  |
| Authentication   | Argon2, JWT (`python-jose`)                  | Hashes passwords and issues/validates expiring bearer tokens.                                        |
| Persistence      | Google Sheets API (`gspread`, `google-auth`) | Stores user, subscription, payment, and subscription-status history records in worksheets.           |
| Configuration    | `python-dotenv`                              | Loads local environment settings from `.env` files.                                                  |
| Tests            | pytest                                       | Runs the backend test suite, including isolated tests of Sheets-backed behavior.                     |

## Project layout

```text
.
├── backend/
│   ├── app/
│   │   ├── api/routes/       # Authentication and application API routes
│   │   ├── core/             # Settings and authentication primitives
│   │   └── services/         # Google Sheets persistence and analytics
│   ├── tests/                # Backend tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/       # Shared application shell and UI components
│   │   ├── pages/            # Route-level page modules and shared page helpers
│   │   ├── App.jsx           # Routes and shared application state
│   │   ├── api.js            # API client and endpoint methods
│   │   └── data.js           # Currency formatting and subscription calculations
│   └── package.json
└── README.md
```

The backend separates HTTP routes, core configuration/authentication, Sheets storage, and analytics calculations. The frontend keeps each screen in its own module and shares API access and recurring-cost/date helpers.

## Data storage

The backend initializes the following worksheets when needed:

| Worksheet                     | Purpose                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `Users`                       | Account name, email, password hash, and creation time.                                    |
| `Subscriptions`               | Owner, service details, amount and INR/USD currency, billing cycle, dates, and status.     |
| `Subscription_Status_History` | Timestamped pause, resume, and cancellation status changes used for historical estimates. |
| `Payment_History`             | User-entered payment records associated with subscriptions.                               |

Analytics are calculated from subscription records and recorded status changes. Historical estimates cannot reconstruct status changes that happened before status-history tracking was enabled. Google Sheets is suitable for a small prototype, but it does not offer the transactional, concurrency, or query guarantees of a production database.

## Run locally

### Requirements

- Node.js 20.19+ or 22.12+
- Python 3.13 (the current backend dependencies have been verified with Python 3.13)
- A Google spreadsheet and service account for backend data operations

### Configure the backend

From the repository root, create a virtual environment and install dependencies:

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set:

- `GOOGLE_SHEETS_SPREADSHEET_ID` to the ID in the spreadsheet URL.
- Either `GOOGLE_SERVICE_ACCOUNT_FILE` to a service-account JSON file path, or `GOOGLE_SERVICE_ACCOUNT_JSON` to the JSON contents.
- `JWT_SECRET_KEY` to a unique random secret of at least 32 characters.
- `CORS_ORIGINS` to the frontend origin(s), comma-separated. The defaults allow local Vite development.

Enable the Google Sheets API in the service account's Google Cloud project, then share the spreadsheet with the service account email as an editor. Keep the key file outside this repository. Do not commit `.env` files or credentials.

Start the API from the `backend` directory:

```powershell
python -m uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; OpenAPI docs are at `http://localhost:8000/docs`. `GET /health` checks that the API process is responsive. `GET /health/sheets` reports Sheets configuration readiness and missing variable names without returning secret values.

### Configure and start the frontend

In another terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL` in `frontend/.env` if the backend is not at its default `http://127.0.0.1:8000`. Open the Vite URL printed in the terminal (normally `http://localhost:5173`).

## API overview

All application endpoints are under `/api`. Endpoints that access account or subscription data require an `Authorization: Bearer <token>` header.

| Method and path                                     | Description                                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`                           | Create an account.                                                                                                   |
| `POST /api/auth/login`                              | Authenticate and return a JWT with the signed-in user's profile.                                                     |
| `POST /api/auth/password/reset`                     | Set a new password for an existing email address (currently has no identity verification; see the limitation above). |
| `GET /api/auth/me`                                  | Return the authenticated user's profile.                                                                             |
| `GET`, `POST`, `PATCH`, `DELETE /api/subscriptions` | List, add, update, and remove subscriptions (item routes use `/api/subscriptions/{subscription_id}`).                |
| `GET /api/analytics`                                | Return estimates, spend history, renewals, duplicate groups, and review suggestions for the signed-in user.          |
| `GET`, `POST /api/payments`                         | List and record payment history (item routes use `/api/payments/{payment_id}`).                                      |

The API docs at `/docs` provide the complete request and response schemas.

## Checks

From the repository root, run backend tests:

```powershell
python -m pytest backend/tests
```

Build the frontend production bundle:

```powershell
cd frontend
npm run build
```

Format frontend source using the configured Prettier rules:

```powershell
npm run format
```

## Deployment

Deploy the backend from the `backend` directory using a Python hosting service, and deploy the frontend from the `frontend` directory using Vercel.

1. Configure the backend with `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`, a strong `JWT_SECRET_KEY`, and `CORS_ORIGINS` for the deployed frontend origin.
2. Set the frontend's Vercel project root directory to `frontend`.
3. Configure the Vercel build environment variable `VITE_API_BASE_URL` to the deployed API origin.
4. Do not put Google credentials or the JWT secret in Vercel; only the public API origin belongs in the frontend configuration. The Vercel SPA rewrite is configured in `frontend/vercel.json`.

After deployment, verify the API health endpoints and test an authenticated flow. A free Render service may sleep when idle, so its first request after a period of inactivity can take longer.

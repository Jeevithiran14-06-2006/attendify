# Attendify – Smart Employee Attendance Management System

React (Vite) + Tailwind CSS · Node.js + Express · MySQL

## Features
- Admin login (JWT, bcrypt), protected routes, password change
- Dashboard with live statistics and charts
- Employees: CRUD, search, filters, pagination, profile page
- Attendance register: bulk marking, check-in/out, late and half-day rules, history, leave requests
- Shifts: CRUD (including night and custom shifts) and employee assignment
- Reports: daily, weekly, monthly, custom range, employee and department views, CSV, print
- Settings: profile, password, company, attendance rules, departments

## Requirements
- Node.js 18.18 or later (20 or 22 LTS recommended)
- MySQL Server 8.0 or later (MariaDB is not supported by the sample-data script as written)

## Setup on Windows (PowerShell)

### 1. Backend
```powershell
cd attendify\backend
npm install
copy .env.example .env
notepad .env        # set DB_PASSWORD, JWT_SECRET and ADMIN_PASSWORD
```
Generate a JWT secret:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 2. Database
**This resets all Attendify tables.**
```powershell
npm run db:init
```
Or with the MySQL Command Line Client:
```sql
SOURCE C:/path/to/attendify/database.sql;
```
For an empty system, delete everything below "Optional sample data" in `database.sql` first.

### 3. Start the API
```powershell
npm run dev          # http://localhost:5000
```

### 4. Frontend (second terminal)
```powershell
cd attendify\frontend
npm install
copy .env.example .env
npm run dev          # http://localhost:5173
```

Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `backend\.env`. The admin is created only when the
`users` table is empty, so editing `.env` later does not change an existing password.

If PowerShell blocks `npm`, use `npm.cmd` or a Command Prompt window.

## Architecture
```
React pages -> Axios (adds JWT) -> Express routes -> auth middleware
            -> controllers (validation, rules) -> models (parameterised SQL) -> MySQL
```
```
attendify/
  database.sql
  backend/   config/ controllers/ routes/ middleware/ models/ utils/ scripts/ tests/ server.js
  frontend/  src/{components,pages,layouts,services,hooks,context,assets} App.jsx main.jsx
```

## Database
| Table | Purpose | Key constraints |
|---|---|---|
| users | Admin accounts | unique email |
| departments | Departments | unique name |
| shifts | Working hours | unique name |
| employees | Staff | unique code and email; FK department, shift (RESTRICT) |
| attendance | Daily records | **unique (employee_id, attendance_date)**; FK employee (CASCADE), shift |
| leave_requests | Leave | FK employee, reviewer; end >= start |
| settings | Single row of company and attendance configuration | primary key |

## Attendance rules
| Term | Rule |
|---|---|
| Late | Check-in more than the grace period after shift start. It is a flag on an attended day. |
| Half Day | Marked by the admin, or a "Present" entry with fewer worked hours than the configured minimum |
| Leave | Backed by an approved leave record. Marking Leave in the register counts as approval. |
| Absent | Marked as absent. Unmarked days are not assumed absent. |

**Attendance % = (Present + 0.5 × Half Day) ÷ (Present + Absent + Half Day) × 100**

Approved leave and unmarked days are excluded from eligible days.

Approving a leave request creates Leave records for its working days (weekly offs skipped). Days already
marked are never overwritten.

## API
All routes except login and health need `Authorization: Bearer <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `GET /me`, `PUT /profile`, `PUT /password` |
| Employees | `GET, POST /api/employees`; `GET, PUT, DELETE /:id` |
| Departments | `GET, POST /api/departments`; `PUT, DELETE /:id` |
| Shifts | `GET, POST /api/shifts`; `PUT, DELETE /:id`; `PUT /:id/employees` |
| Attendance | `GET /api/attendance?date=`, `POST /api/attendance`, `PUT /register`, `PUT, DELETE /:id` |
| Leave | `GET, POST /api/leaves`; `PUT /:id/status`; `DELETE /:id` |
| Reports | `GET /api/reports?from=&to=`, `GET /api/reports/dashboard` |
| Settings | `GET /api/settings`, `PUT /company`, `PUT /attendance` |

## Tests
```powershell
cd backend
npm test             # attendance calculation rules
```

### Manual checklist before submitting
1. Wrong password is rejected; refresh keeps you signed in; logout protects pages.
2. Add, edit, view and delete an employee; a duplicate email shows an error.
3. Mark all present, save, change one record, reload the page.
4. Check in 11 minutes after shift start: marked Late. 10 minutes: not late.
5. Add a leave request, approve it, check the register for that date.
6. Try deleting a shift with employees: blocked.
7. Export CSV and open it in Excel; use Print preview.
8. Change the password and sign in again.
9. Check the layout at phone width.

## Interview talking points
- **Duplicates:** a database unique key is the guarantee. `POST /api/attendance` returns 409; the register uses an upsert so saving again edits the row.
- **Transactions:** a bulk register save succeeds or fails as a whole.
- **SQL injection:** values are always passed as `?` parameters; column names come from fixed lists.
- **Sessions:** the token is in `sessionStorage` and expires after 8 hours. `token_version` revokes old tokens on password change.
- **Night shifts:** lateness and worked time are calculated across midnight.
- **Dates:** stored and sent as plain `YYYY-MM-DD` strings to avoid timezone shifts.

## Known limitations
- One admin role; no employee self-service.
- No login rate limiting. Add it, plus HTTPS, before any real deployment.
- "Today" follows the server's local clock, so run server and browser in the same timezone.
- Switching pages discards unsaved register changes without a prompt (closing the tab or changing the date does warn).
- Sample data skips Sundays, so a Sunday start shows no attendance for today.
- Long report ranges are not paginated on screen.

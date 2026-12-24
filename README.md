# EventHive API

<p>
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
</p>

EventHive is a backend REST API for managing events and ticket bookings, built with Node.js, TypeScript, Express 5, and PostgreSQL (`pg`). It supports user signup/login with JWT, role-based access for organizers and attendees, event search, and transactional ticket booking and cancellation.

- **Live API:** https://event-hive-henna-ten.vercel.app/
- **Repository:** https://github.com/autanudatta/EventHive
- **Interview Video:** https://drive.google.com/file/d/1lvz_8c7NRI6BmgkBKbYZ0s7S_IfKNbOF/view?usp=drivesdk

## Stack

- Node.js & TypeScript (strict mode)
- Express 5
- PostgreSQL with `pg` (raw parameterized queries, no ORM)
- `bcrypt` for password hashing
- `jsonwebtoken` for JWT auth
- Vercel serverless deployment (`api/index.js`, `vercel.json`)

## What it handles

- Auth with `attendee` (default) and `organizer` roles, case-insensitive email uniqueness, and hashed passwords
- Organizer-only event creation, updates, and deletion (restricted to the event's owner)
- Public event listing ordered newest first, with `?category=` and `?search=` filtering
- Ticket booking for any signed-in user except the event's own organizer
- Row-level locking (`SELECT ... FOR UPDATE`) inside transactions for bookings, cancellations, seat updates, and deletions so concurrent requests don't oversell seats or deadlock
- Consistent JSON responses and centralized error handling (including malformed JSON and PostgreSQL error codes)

## Project Structure

```text
api/
  index.js              # Vercel serverless entry point (runs initDB once per cold start)
public/
  .gitkeep              # Keeps Vercel static build check happy without exposing dist/
src/
  config/
    db.ts               # pg.Pool setup and table creation (users, events, bookings)
    env.ts              # Environment variables
  middlewares/          # Auth check and global error handler
  modules/
    auth/               # Signup and login
    event/              # Event CRUD and search
    booking/            # Ticket booking, history, and cancellation
  types/
    index.ts
  utils/                # AppError, idValidation, sendResponse
  app.ts
  server.ts
.env.example
vercel.json
```

## Database Setup

Tables (`users`, `events`, `bookings`) are created automatically by `initDB()` when the server starts, so you don't need to run manual SQL migrations. Schema rules include:

- `CHECK` constraints for `role`, `total_seats > 0`, `0 <= available_seats <= total_seats`, `price >= 0`, `tickets_booked > 0`, and booking `status`
- `NUMERIC(10, 2)` for `price` and `total_price`
- `TIMESTAMPTZ` for dates and timestamps
- `ON DELETE CASCADE` on `bookings.event_id` so cancelled bookings are removed when an event is deleted (events with confirmed bookings are blocked from deletion with `400`)

## Local Setup

1. Clone the repo and install dependencies:

```bash
git clone [https://github.com/autanudatta/EventHive.git](https://github.com/autanudatta/EventHive.git)
cd EventHive
npm install
```

2. Create a `.env` file based on `.env.example`:

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
```

If you're connecting to a cloud Postgres provider that requires TLS, add `?sslmode=require` to `DATABASE_URL`.

3. Run in development:

```bash
npm run dev
```

4. Build and run compiled output:

```bash
npm run build
npm start
```

The server listens on `http://localhost:5000` (or the `PORT` value in `.env`).

## Vercel Deployment Notes

The repo uses `api/index.js` to wrap the compiled Express app from `dist/app.js`, with `vercel.json` rewriting all requests to `/api`. `PORT` isn't needed in Vercel environment variables; only `DATABASE_URL`, `JWT_SECRET`, and `JWT_EXPIRES_IN` need to be configured. Framework preset is set to `Other` with Build Command `npm run build`.

## API Reference

Base URL (production): `https://event-hive-henna-ten.vercel.app`
Base URL (local): `http://localhost:5000`

Protected routes accept the JWT in the `Authorization` header as either:

```http
Authorization: Bearer <token>
```

or the raw token:

```http
Authorization: <token>
```

### Health Check

- **`GET /`** (public) — returns `200`:

```json
{
  "success": true,
  "message": "EventHive API is running",
  "data": null
}
```

### Endpoint Overview

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/signup` | Public | Register a new user |
| `POST` | `/api/v1/auth/login` | Public | Login and get JWT |
| `POST` | `/api/v1/events` | Organizer | Create an event |
| `GET` | `/api/v1/events` | Public | List/filter events |
| `GET` | `/api/v1/events/:id` | Public | Get event with organizer info |
| `PATCH` | `/api/v1/events/:id` | Organizer (owner) | Partial update and seat math |
| `DELETE` | `/api/v1/events/:id` | Organizer (owner) | Delete if no confirmed bookings |
| `POST` | `/api/v1/bookings` | Authenticated | Book tickets (not own event) |
| `GET` | `/api/v1/bookings` | Authenticated | Get logged-in user's bookings |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Authenticated (owner) | Cancel before event date |

---

### Auth

#### `POST /api/v1/auth/signup`

Creates a user. `role` is optional and defaults to `"attendee"`. Allowed roles: `"attendee"`, `"organizer"`.

Request body:

```json
{
  "name": "Sarah Org",
  "email": "sarah@eventhive.com",
  "password": "password123",
  "role": "organizer"
}
```

Response (`201`):

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Org",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-12-24T12:00:00.000Z",
    "updated_at": "2026-12-24T12:00:00.000Z"
  }
}
```

Errors: `400` (missing/invalid fields, bad email, invalid role), `409` (email already registered, checked case-insensitively).

#### `POST /api/v1/auth/login`

Request body:

```json
{
  "email": "sarah@eventhive.com",
  "password": "password123"
}
```

Response (`200`):

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<jwt-token>",
    "user": {
      "id": 1,
      "name": "Sarah Org",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```

Errors: `400` (missing/invalid fields or email format), `401` (`"Invalid email or password"` for both unknown email and wrong password).

---

### Events

#### `POST /api/v1/events`

Organizer only. `available_seats` starts equal to `total_seats`.

Request body:

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Hands-on backend workshop with PostgreSQL",
  "category": "tech",
  "date": "2027-02-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 10,
  "price": 500
}
```

Response (`201`): `"message": "Event created successfully"`, `data` contains the inserted event row (`price` returned as string e.g. `"500.00"`).

Errors: `400` (invalid body, date, non-positive/non-integer `total_seats`, negative `price`), `401`, `403` (attendee).

#### `GET /api/v1/events`

Public. Ordered by `created_at DESC`.

Optional query params:
- `category` — exact case-insensitive match
- `search` — case-insensitive match against `title` or `description`

Response (`200`): `"message": "Events retrieved successfully"`, `data` is an array of events (empty array if no matches).

#### `GET /api/v1/events/:id`

Public. Returns the event with a nested `organizer` object:

```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Hands-on backend workshop with PostgreSQL",
    "category": "tech",
    "date": "2027-02-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 10,
    "available_seats": 10,
    "price": "500.00",
    "organizer_id": 1,
    "created_at": "2026-12-24T12:00:00.000Z",
    "updated_at": "2026-12-24T12:00:00.000Z",
    "organizer": {
      "id": 1,
      "name": "Sarah Org",
      "email": "sarah@eventhive.com"
    }
  }
}
```

Errors: `400` (non-positive/non-integer ID), `404` (not found).

#### `PATCH /api/v1/events/:id`

Organizer (owner only). Accepts any subset of `title`, `description`, `category`, `date`, `location`, `total_seats`, and `price`.

When `total_seats` is updated, the server checks that it is not less than the total confirmed tickets already sold and recalculates `available_seats = total_seats - sold`. Changing `price` only affects future bookings; existing bookings keep their original `total_price`.

Response (`200`): returns the updated event object with refreshed `updated_at`.

Errors: `400` (invalid ID, empty body, invalid fields, `total_seats` lower than booked seats), `401`, `403` (wrong organizer or attendee), `404` (checked before ownership).

#### `DELETE /api/v1/events/:id`

Organizer (owner only). Blocked if any confirmed booking exists for the event. Cancelled bookings are removed via `ON DELETE CASCADE`.

Response (`200`):

```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```

Errors: `400` (invalid ID or confirmed bookings exist), `401`, `403`, `404`.

---

### Bookings

#### `POST /api/v1/bookings`

Any authenticated user (attendee or another organizer), except the organizer who created the event. Runs in a transaction with `FOR UPDATE` on the event row, computes `total_price` from the event's current price, and deducts `available_seats`.

Request body:

```json
{
  "event_id": 1,
  "tickets_booked": 3
}
```

Response (`201`):

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 3,
    "tickets_booked": 3,
    "total_price": "1500.00",
    "status": "confirmed",
    "created_at": "2026-12-24T12:05:00.000Z",
    "updated_at": "2026-12-24T12:05:00.000Z"
  }
}
```

Errors: `400` (invalid ID/ticket count, past event, insufficient seats), `401`, `403` (booking own event), `404` (event not found).

#### `GET /api/v1/bookings`

Returns only the logged-in user's bookings, newest first:

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Advanced Architecture",
        "date": "2027-02-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 3,
      "total_price": "1500.00",
      "status": "confirmed",
      "created_at": "2026-12-24T12:05:00.000Z"
    }
  ]
}
```

Errors: `401`.

#### `PATCH /api/v1/bookings/:id/cancel`

Booking owner only. Locks the `events` row before the `bookings` row (matching the lock order in event deletion) to avoid deadlocks, marks the booking as `"cancelled"`, and adds `tickets_booked` back to `available_seats`.

Response (`200`): `"message": "Booking cancelled successfully"`, `data` returns the updated booking row with `"status": "cancelled"`.

Errors: `400` (invalid ID or event date already passed), `401`, `403` (another user's booking), `404` (booking not found), `409` (already cancelled).

---

### Error Response Format

All error responses share the same shape:

```json
{
  "success": false,
  "message": "Error description"
}
```

When validation details are present, an optional `errors` array is included. Malformed JSON returns `400`, PostgreSQL `23505` maps to `409`, `22P02` and `23503` map to `400`, and unexpected failures return a generic `500` without leaking SQL details or stack traces.
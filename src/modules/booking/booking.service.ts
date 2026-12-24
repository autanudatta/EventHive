import { pool } from "../../config/db.js";
import AppError from "../../utils/appError.js";
import { isValidId } from "../../utils/idValidation.js";
import type { TCreateBookingPayload } from "../../types/index.js";

const createBooking = async (
  userId: number,
  payload: TCreateBookingPayload
) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError(400, "Request body must be an object");
  }

  const { event_id, tickets_booked } = payload;

  if (!isValidId(event_id)) {
    throw new AppError(400, "Invalid event ID");
  }
  if (!Number.isInteger(tickets_booked) || tickets_booked <= 0) {
    throw new AppError(400, "tickets_booked must be a positive integer");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventRes = await client.query(
      "SELECT id, organizer_id, date, price, available_seats FROM events WHERE id = $1 FOR UPDATE",
      [event_id]
    );
    const event = eventRes.rows[0];

    if (!event) throw new AppError(404, "Event not found");
    if (event.organizer_id === userId) {
      throw new AppError(403, "Organizers cannot book their own events");
    }
    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(400, "Cannot book an event that has already started");
    }
    if (event.available_seats < tickets_booked) {
      throw new AppError(400, `Only ${event.available_seats} seats available`);
    }

    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1, updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id]
    );

    const bookingRes = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, ROUND($4::numeric * $3::int, 2), 'confirmed')
       RETURNING *`,
      [event_id, userId, tickets_booked, event.price]
    );

    await client.query("COMMIT");
    return bookingRes.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getMyBookings = async (userId: number) => {
  const result = await pool.query(
    `SELECT b.id,
            json_build_object(
              'id', e.id,
              'title', e.title,
              'date', e.date,
              'location', e.location
            ) AS event,
            b.tickets_booked,
            b.total_price,
            b.status,
            b.created_at
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );

  return result.rows;
};

const cancelBooking = async (bookingId: number, userId: number) => {
  if (!isValidId(bookingId)) {
    throw new AppError(400, "Invalid booking ID");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock event first (same order as deleteEvent) to prevent deadlocks
    const eventRes = await client.query(
      `SELECT id, date FROM events
       WHERE id = (SELECT event_id FROM bookings WHERE id = $1)
       FOR UPDATE`,
      [bookingId]
    );
    const event = eventRes.rows[0];
    if (!event) throw new AppError(404, "Booking not found");

    const bookingRes = await client.query(
      "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
      [bookingId]
    );
    const booking = bookingRes.rows[0];

    if (!booking) throw new AppError(404, "Booking not found");
    if (booking.attendee_id !== userId) {
      throw new AppError(403, "Forbidden: You can only cancel your own bookings");
    }
    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }
    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(400, "Cannot cancel a booking after the event date");
    }

    const updated = await client.query(
      `UPDATE bookings
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [bookingId]
    );

    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1, updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id]
    );

    await client.query("COMMIT");
    return updated.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const bookingService = {
  createBooking,
  getMyBookings,
  cancelBooking,
};
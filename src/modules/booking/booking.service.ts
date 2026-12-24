import { pool } from "../../config/db.js";
import AppError from "../../utils/appError.js";
import { isValidId } from "../../utils/idValidation.js";
import type { TCreateBookingPayload } from "../../types/index.js";

const createBooking = async (
  attendeeId: number,
  payload: TCreateBookingPayload
) => {
  const { event_id, tickets_booked } = payload;

  if (event_id === undefined || tickets_booked === undefined) {
    throw new AppError(400, "event_id and tickets_booked are required");
  }

  if (!isValidId(event_id)) {
    throw new AppError(400, "Invalid event ID");
  }

  if (!Number.isInteger(tickets_booked) || tickets_booked <= 0) {
    throw new AppError(400, "tickets_booked must be a positive integer");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [event_id]
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (event.available_seats < tickets_booked) {
      throw new AppError(
        400,
        `Only ${event.available_seats} seats available`
      );
    }

    const totalPrice = Number(event.price) * tickets_booked;

    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1,
           updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id]
    );

    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING *`,
      [event_id, attendeeId, tickets_booked, totalPrice]
    );

    await client.query("COMMIT");
    return bookingResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getMyBookings = async (attendeeId: number) => {
  const result = await pool.query(
    `SELECT * FROM bookings WHERE attendee_id = $1 ORDER BY created_at DESC`,
    [attendeeId]
  );

  return result.rows;
};

const cancelBooking = async (bookingId: number, attendeeId: number) => {
  if (!isValidId(bookingId)) {
    throw new AppError(400, "Invalid booking ID");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Read the event ID without locking the booking row yet.
    const referenceResult = await client.query(
      "SELECT event_id FROM bookings WHERE id = $1",
      [bookingId]
    );
    const reference = referenceResult.rows[0];

    if (!reference) {
      throw new AppError(404, "Booking not found");
    }

    // Lock the event first, matching the order used by event deletion.
    const eventResult = await client.query(
      "SELECT id FROM events WHERE id = $1 FOR UPDATE",
      [reference.event_id]
    );

    if (eventResult.rows.length === 0) {
      throw new AppError(404, "Booking not found");
    }

    // Now lock and re-read the booking.
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
      [bookingId]
    );
    const booking = bookingResult.rows[0];

    if (!booking) {
      throw new AppError(404, "Booking not found");
    }

    if (booking.attendee_id !== attendeeId) {
      throw new AppError(
        403,
        "Forbidden: You can only cancel your own bookings"
      );
    }

    if (booking.status === "cancelled") {
      throw new AppError(400, "Booking is already cancelled");
    }

    const updatedBooking = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [bookingId]
    );

    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1,
           updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id]
    );

    await client.query("COMMIT");
    return updatedBooking.rows[0];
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
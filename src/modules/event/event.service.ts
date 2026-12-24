import { pool } from "../../config/db.js";
import AppError from "../../utils/appError.js";
import { isValidId } from "../../utils/idValidation.js";
import type {
    TCreateEventPayload,
    TUpdateEventPayload,
} from "../../types/index.js";

const createEvent = async (
    organizerId: number,
    payload: TCreateEventPayload
) => {
    const { title, description, category, date, location, total_seats, price } =
        payload;

    if (
        !title ||
        !description ||
        !category ||
        !date ||
        !location ||
        total_seats === undefined ||
        price === undefined
    ) {
        throw new AppError(400, "All event fields are required");
    }

    if (total_seats <= 0) {
        throw new AppError(400, "total_seats must be greater than 0");
    }

    if (price < 0) {
        throw new AppError(400, "price cannot be negative");
    }

    const result = await pool.query(
        `INSERT INTO events
      (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
        [
            title,
            description,
            category,
            date,
            location,
            total_seats,
            total_seats,
            price,
            organizerId,
        ]
    );

    return result.rows[0];
};

const getAllEvents = async (query: Record<string, unknown>) => {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (query.category) {
        values.push(String(query.category));
        conditions.push(`LOWER(e.category) = LOWER($${values.length})`);
    }

    if (query.search) {
        values.push(`%${String(query.search)}%`);
        conditions.push(
            `(e.title ILIKE $${values.length} OR e.location ILIKE $${values.length})`
        );
    }

    const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await pool.query(
        `SELECT e.*, u.name AS organizer_name
     FROM events e
     JOIN users u ON e.organizer_id = u.id
     ${whereClause}
     ORDER BY e.date ASC`,
        values
    );

    return result.rows;
};

const getSingleEvent = async (eventId: number) => {
    if (!isValidId(eventId)) {
        throw new AppError(400, "Invalid event ID");
    }

    const result = await pool.query(
        `SELECT e.*, u.name AS organizer_name
     FROM events e
     JOIN users u ON e.organizer_id = u.id
     WHERE e.id = $1`,
        [eventId]
    );

    if (result.rows.length === 0) {
        throw new AppError(404, "Event not found");
    }

    return result.rows[0];
};

const updateEvent = async (
  eventId: number,
  organizerId: number,
  payload: TUpdateEventPayload
) => {
  if (!isValidId(eventId)) {
    throw new AppError(400, "Invalid event ID");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [eventId]
    );
    const event = existing.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (event.organizer_id !== organizerId) {
      throw new AppError(403, "Forbidden: You can only update your own events");
    }

    let newAvailableSeats = event.available_seats;
    if (payload.total_seats !== undefined) {
      const bookedSeats = event.total_seats - event.available_seats;

      if (payload.total_seats < bookedSeats) {
        throw new AppError(
          400,
          "total_seats cannot be less than already booked seats"
        );
      }

      newAvailableSeats = payload.total_seats - bookedSeats;
    }

    if (payload.price !== undefined && payload.price < 0) {
      throw new AppError(400, "price cannot be negative");
    }

    const result = await client.query(
      `UPDATE events
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           category = COALESCE($3, category),
           date = COALESCE($4, date),
           location = COALESCE($5, location),
           total_seats = COALESCE($6, total_seats),
           available_seats = $7,
           price = COALESCE($8, price),
           updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [
        payload.title ?? null,
        payload.description ?? null,
        payload.category ?? null,
        payload.date ?? null,
        payload.location ?? null,
        payload.total_seats ?? null,
        newAvailableSeats,
        payload.price ?? null,
        eventId,
      ]
    );

    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const deleteEvent = async (eventId: number, organizerId: number) => {
    if (!isValidId(eventId)) {
        throw new AppError(400, "Invalid event ID");
    }

    const existing = await pool.query("SELECT * FROM events WHERE id = $1", [
        eventId,
    ]);
    const event = existing.rows[0];

    if (!event) {
        throw new AppError(404, "Event not found");
    }

    if (event.organizer_id !== organizerId) {
        throw new AppError(403, "Forbidden: You can only delete your own events");
    }

    await pool.query("DELETE FROM events WHERE id = $1", [eventId]);
};

export const eventService = {
    createEvent,
    getAllEvents,
    getSingleEvent,
    updateEvent,
    deleteEvent,
};
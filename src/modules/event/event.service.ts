import { pool } from "../../config/db.js";
import AppError from "../../utils/appError.js";
import { isValidId } from "../../utils/idValidation.js";
import type {
  TCreateEventPayload,
  TUpdateEventPayload,
} from "../../types/index.js";

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isValidDate = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  !Number.isNaN(Date.parse(value));

const isValidSeats = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value > 0 &&
  value <= 2_147_483_647; // Postgres INT max

const isValidPrice = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const isPlainObject = (value: unknown): boolean =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const createEvent = async (
  organizerId: number,
  payload: TCreateEventPayload
) => {
  if (!isPlainObject(payload)) {
    throw new AppError(400, "Request body must be an object");
  }

  const { title, description, category, date, location, total_seats, price } =
    payload;

  if (
    !isText(title) ||
    !isText(description) ||
    !isText(category) ||
    !isText(location)
  ) {
    throw new AppError(
      400,
      "title, description, category, and location are required"
    );
  }
  if (!isValidDate(date)) throw new AppError(400, "Invalid date");
  if (!isValidSeats(total_seats)) {
    throw new AppError(400, "total_seats must be a positive integer");
  }
  if (!isValidPrice(price)) {
    throw new AppError(400, "price must be a non-negative number");
  }

  const result = await pool.query(
    `INSERT INTO events
      (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      title.trim(),
      description.trim(),
      category.trim(),
      date,
      location.trim(),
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

  const category =
    typeof query.category === "string" ? query.category.trim() : "";
  const search = typeof query.search === "string" ? query.search.trim() : "";

  if (category) {
    values.push(category);
    conditions.push(`LOWER(category) = LOWER($${values.length})`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(title ILIKE $${values.length} OR description ILIKE $${values.length})`
    );
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await pool.query(
    `SELECT * FROM events ${where} ORDER BY created_at DESC`,
    values
  );

  return result.rows;
};

const getSingleEvent = async (eventId: number) => {
  if (!isValidId(eventId)) {
    throw new AppError(400, "Invalid event ID");
  }

  const result = await pool.query(
    `SELECT e.*,
            json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer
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
  if (!isPlainObject(payload)) {
    throw new AppError(400, "Request body must be an object");
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  for (const field of ["title", "description", "category", "location"] as const) {
    const value = payload[field];
    if (value !== undefined) {
      if (!isText(value)) {
        throw new AppError(400, `${field} must be a non-empty string`);
      }
      values.push(value.trim());
      updates.push(`${field} = $${values.length}`);
    }
  }

  const { date, price, total_seats } = payload;

  if (date !== undefined) {
    if (!isValidDate(date)) throw new AppError(400, "Invalid date");
    values.push(date);
    updates.push(`date = $${values.length}`);
  }

  if (price !== undefined) {
    if (!isValidPrice(price)) {
      throw new AppError(400, "price must be a non-negative number");
    }
    values.push(price);
    updates.push(`price = $${values.length}`);
  }

  if (total_seats !== undefined && !isValidSeats(total_seats)) {
    throw new AppError(400, "total_seats must be a positive integer");
  }

  if (updates.length === 0 && total_seats === undefined) {
    throw new AppError(400, "Provide at least one valid field to update");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [eventId]
    );
    const event = existing.rows[0];

    if (!event) throw new AppError(404, "Event not found");
    if (event.organizer_id !== organizerId) {
      throw new AppError(403, "Forbidden: You can only update your own events");
    }

    if (total_seats !== undefined) {
      const soldResult = await client.query(
        `SELECT COALESCE(SUM(tickets_booked), 0) AS sold
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [eventId]
      );
      const sold = Number(soldResult.rows[0].sold);

      if (total_seats < sold) {
        throw new AppError(
          400,
          "total_seats cannot be less than already booked seats"
        );
      }

      values.push(total_seats);
      updates.push(`total_seats = $${values.length}`);
      values.push(total_seats - sold);
      updates.push(`available_seats = $${values.length}`);
    }

    values.push(eventId);
    const result = await client.query(
      `UPDATE events
       SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING *`,
      values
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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await client.query(
      "SELECT id, organizer_id FROM events WHERE id = $1 FOR UPDATE",
      [eventId]
    );
    const event = existing.rows[0];

    if (!event) throw new AppError(404, "Event not found");
    if (event.organizer_id !== organizerId) {
      throw new AppError(403, "Forbidden: You can only delete your own events");
    }

    const confirmed = await client.query(
      "SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1",
      [eventId]
    );

    if (confirmed.rows.length > 0) {
      throw new AppError(400, "Cannot delete an event with confirmed bookings");
    }

    await client.query("DELETE FROM events WHERE id = $1", [eventId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const eventService = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
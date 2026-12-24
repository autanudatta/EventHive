// Global Express type extension so req.user works everywhere
declare global {
  namespace Express {
    interface Request {
      user?: TJwtPayload;
    }
  }
}

// --- Auth & User ---
export type TUserRole = "attendee" | "organizer";

export type TJwtPayload = {
  id: number;
  role: TUserRole;
};

export type TSignupPayload = {
  name: string;
  email: string;
  password: string;
  role?: TUserRole;
};

export type TLoginPayload = {
  email: string;
  password: string;
};

// --- Events ---
export type TCreateEventPayload = {
  title: string;
  description: string;
  category: string;
  date: string;
  location: string;
  total_seats: number;
  price: number;
};

export type TUpdateEventPayload = Partial<TCreateEventPayload>;

// --- Bookings ---
export type TCreateBookingPayload = {
  event_id: number;
  tickets_booked: number;
};

// --- Errors ---
export type TErrorDetail = {
  field: string;
  message: string;
};

export {};
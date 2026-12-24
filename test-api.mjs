// Run locally:  node test-api.mjs
// Run on live:  $env:BASE_URL="https://your-app.onrender.com"; node test-api.mjs   (PowerShell)
//               BASE_URL="https://your-app.onrender.com" node test-api.mjs        (Bash)

const BASE_URL = (process.env.BASE_URL || "http://localhost:5000").replace(
  /\/+$/,
  ""
);

const stamp = Date.now();
const org1Email = `org1_${stamp}@eventhive.com`;
const org2Email = `org2_${stamp}@eventhive.com`;
const attEmail = `att1_${stamp}@eventhive.com`;
const uniqueDescKey = `pgunique${stamp}`;

let passed = 0;
let failed = 0;

// Shared state across tests
let org1Token = "";
let org2Token = "";
let attToken = "";
let org1Id = null;
let wrongEmailMessage = "";

let futureEventId = null;
let futureEventUpdatedAt = "";
let pastEventId = null;

let bookingAttId = null;
let bookingOrg2Id = null;
let bookingPastTestId = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const exactKeys = (obj, expected) => {
  assert(obj && typeof obj === "object", "Expected an object in response");
  const actual = Object.keys(obj).sort().join(",");
  const target = [...expected].sort().join(",");
  assert(actual === target, `Expected keys [${target}], got [${actual}]`);
};

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const api = async (method, path, { body, rawBody, headers = {} } = {}) => {
  const finalHeaders = { ...headers };
  let payload;

  if (rawBody !== undefined) {
    finalHeaders["Content-Type"] = "application/json";
    payload = rawBody;
  } else if (body !== undefined) {
    finalHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    body: payload,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return { status: res.status, json, text };
};

const runTest = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}\n      -> ${err.message}`);
  }
};

const main = async () => {
  console.log(`\nTesting EventHive API at ${BASE_URL}\n`);

  // --- GROUP 1: AUTH ---
  await runTest("01. Signup Organizer 1 -> 201", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "Sarah Org",
        email: org1Email,
        password: "password123",
        role: "organizer",
      },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(r.json?.success === true, "success must be true");
    assert(
      r.json?.message === "User registered successfully",
      `Unexpected message: ${r.json?.message}`
    );
    exactKeys(r.json.data, [
      "id",
      "name",
      "email",
      "role",
      "created_at",
      "updated_at",
    ]);
    assert(r.json.data.role === "organizer", "Expected role organizer");
    org1Id = r.json.data.id;
  });

  await runTest("02. Signup Organizer 2 -> 201", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "David Org",
        email: org2Email,
        password: "password123",
        role: "organizer",
      },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(r.json?.data?.role === "organizer", "Expected role organizer");
  });

  await runTest("03. Signup Attendee (default role) -> 201", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "Alex Attendee",
        email: attEmail,
        password: "password123",
      },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(r.json?.data?.role === "attendee", "Expected default role attendee");
  });

  await runTest("04. Duplicate email (spaces + uppercase) -> 409", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "Fake Duplicate",
        email: `  ${org1Email.toUpperCase()}  `,
        password: "password123",
      },
    });
    assert(r.status === 409, `Expected 409, got ${r.status} (${r.text})`);
    assert(r.json?.success === false, "success must be false");
  });

  await runTest("05. Signup invalid role -> 400", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "Bad Role",
        email: `badrole_${stamp}@eventhive.com`,
        password: "password123",
        role: "admin",
      },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("06. Signup invalid email format -> 400", async () => {
    const r = await api("POST", "/api/v1/auth/signup", {
      body: {
        name: "Bad Email",
        email: "not-an-email",
        password: "password123",
      },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("07. Signup missing body (no Content-Type) -> 400", async () => {
    const r = await api("POST", "/api/v1/auth/signup");
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("08. Login Organizer 1 -> 200", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      body: { email: org1Email, password: "password123" },
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(r.json?.message === "Login successful", `Got: ${r.json?.message}`);
    exactKeys(r.json.data, ["token", "user"]);
    exactKeys(r.json.data.user, ["id", "name", "email", "role"]);
    org1Token = r.json.data.token;
    assert(typeof org1Token === "string" && org1Token.length > 10, "Bad token");
  });

  await runTest("09. Login Organizer 2 -> 200", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      body: { email: org2Email, password: "password123" },
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    org2Token = r.json.data.token;
  });

  await runTest("10. Login Attendee -> 200", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      body: { email: attEmail, password: "password123" },
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    attToken = r.json.data.token;
  });

  await runTest("11. Login wrong email -> 401", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      body: { email: `nobody_${stamp}@eventhive.com`, password: "password123" },
    });
    assert(r.status === 401, `Expected 401, got ${r.status} (${r.text})`);
    wrongEmailMessage = r.json?.message || "";
  });

  await runTest("12. Login wrong password (same 401 message) -> 401", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      body: { email: org1Email, password: "wrongpassword" },
    });
    assert(r.status === 401, `Expected 401, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === wrongEmailMessage,
      `Message mismatch: "${r.json?.message}" vs "${wrongEmailMessage}"`
    );
  });

  // --- GROUP 2: MIDDLEWARE, MALFORMED JSON, 404 ---
  await runTest("13. Missing token -> 401", async () => {
    const r = await api("POST", "/api/v1/events", { body: {} });
    assert(r.status === 401, `Expected 401, got ${r.status} (${r.text})`);
  });

  await runTest("14. Invalid token -> 401", async () => {
    const r = await api("POST", "/api/v1/events", {
      headers: bearer("fake.invalid.token"),
      body: {},
    });
    assert(r.status === 401, `Expected 401, got ${r.status} (${r.text})`);
  });

  await runTest("15. Malformed JSON -> 400", async () => {
    const r = await api("POST", "/api/v1/auth/login", {
      rawBody: '{ "email": "test@eventhive.com", }',
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("16. Unknown route -> 404", async () => {
    const r = await api("GET", "/api/v1/does-not-exist");
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  // --- GROUP 3: EVENTS CREATE & READ ---
  await runTest("17. Create future event (Bearer token) -> 201", async () => {
    const r = await api("POST", "/api/v1/events", {
      headers: bearer(org1Token),
      body: {
        title: "TypeScript Advanced Architecture",
        description: `Hands-on backend workshop with ${uniqueDescKey}`,
        category: "tech",
        date: "2027-02-10T10:00:00.000Z",
        location: "Dhaka Tech Hub",
        total_seats: 10,
        price: 500.0,
      },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === "Event created successfully",
      `Got: ${r.json?.message}`
    );
    assert(r.json.data.available_seats === 10, "available_seats should be 10");
    assert(r.json.data.price === "500.00", `Expected "500.00", got ${r.json.data.price}`);
    assert(r.json.data.organizer_id === org1Id, "organizer_id mismatch");
    futureEventId = r.json.data.id;
    futureEventUpdatedAt = r.json.data.updated_at;
  });

  await runTest("18. Create past event (raw token, no Bearer) -> 201", async () => {
    await sleep(25);
    const r = await api("POST", "/api/v1/events", {
      headers: { Authorization: org1Token },
      body: {
        title: "Old Meetup 2025",
        description: "Already finished event for testing",
        category: "tech",
        date: "2025-01-10T10:00:00.000Z",
        location: "Sylhet Hub",
        total_seats: 20,
        price: 100,
      },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    pastEventId = r.json.data.id;
  });

  await runTest("19. Attendee tries to create event -> 403", async () => {
    const r = await api("POST", "/api/v1/events", {
      headers: bearer(attToken),
      body: {
        title: "Blocked",
        description: "Should fail",
        category: "tech",
        date: "2027-02-10T10:00:00.000Z",
        location: "Dhaka",
        total_seats: 5,
        price: 100,
      },
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  for (const [label, patch] of [
    ["20. Create event total_seats=0 -> 400", { total_seats: 0 }],
    ["21. Create event total_seats=2.5 -> 400", { total_seats: 2.5 }],
    ["22. Create event negative price -> 400", { price: -50 }],
    ["23. Create event invalid date -> 400", { date: "not-a-date" }],
  ]) {
    await runTest(label, async () => {
      const r = await api("POST", "/api/v1/events", {
        headers: bearer(org1Token),
        body: {
          title: "Invalid Event",
          description: "Bad input test",
          category: "tech",
          date: "2027-02-10T10:00:00.000Z",
          location: "Dhaka",
          total_seats: 10,
          price: 100,
          ...patch,
        },
      });
      assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
    });
  }

  await runTest("24. Get all events (newest first, no organizer_name) -> 200", async () => {
    const r = await api("GET", "/api/v1/events");
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === "Events retrieved successfully",
      `Got: ${r.json?.message}`
    );
    const list = r.json.data;
    assert(Array.isArray(list), "data must be an array");
    const pastIdx = list.findIndex((e) => e.id === pastEventId);
    const futureIdx = list.findIndex((e) => e.id === futureEventId);
    assert(pastIdx !== -1 && futureIdx !== -1, "Created events missing");
    assert(pastIdx < futureIdx, "Events must be ordered created_at DESC");
    assert(!("organizer_name" in list[0]), "organizer_name should not exist");
  });

  await runTest("25. Search events by description (case-insensitive) -> 200", async () => {
    const r = await api(
      "GET",
      `/api/v1/events?search=${uniqueDescKey.toUpperCase()}`
    );
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(r.json.data.length === 1, `Expected 1 match, got ${r.json.data.length}`);
    assert(r.json.data[0].id === futureEventId, "Wrong event matched");
  });

  await runTest("26. Search events with no match -> 200 []", async () => {
    const r = await api("GET", `/api/v1/events?search=zzznomatch${stamp}`);
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(Array.isArray(r.json.data) && r.json.data.length === 0, "Expected []");
  });

  await runTest("27. Get single event (nested organizer) -> 200", async () => {
    const r = await api("GET", `/api/v1/events/${futureEventId}`);
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === "Event retrieved successfully",
      `Got: ${r.json?.message}`
    );
    assert(!("organizer_name" in r.json.data), "organizer_name should not exist");
    exactKeys(r.json.data.organizer, ["id", "name", "email"]);
    assert(r.json.data.organizer.id === org1Id, "organizer.id mismatch");
  });

  for (const [idx, badId] of ["abc", "0", "-5", "1.5"].entries()) {
    await runTest(`${28 + idx}. Get event invalid id '${badId}' -> 400`, async () => {
      const r = await api("GET", `/api/v1/events/${badId}`);
      assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
    });
  }

  await runTest("32. Get non-existent event -> 404", async () => {
    const r = await api("GET", "/api/v1/events/999999");
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  // --- GROUP 4: BOOKINGS CREATE & READ ---
  await runTest("33. Get bookings when empty -> 200 []", async () => {
    const r = await api("GET", "/api/v1/bookings", {
      headers: bearer(attToken),
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(Array.isArray(r.json.data) && r.json.data.length === 0, "Expected []");
  });

  await runTest("34. Get bookings without token -> 401", async () => {
    const r = await api("GET", "/api/v1/bookings");
    assert(r.status === 401, `Expected 401, got ${r.status} (${r.text})`);
  });

  await runTest("35. Attendee books 3 tickets -> 201", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: futureEventId, tickets_booked: 3 },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === "Tickets booked successfully",
      `Got: ${r.json?.message}`
    );
    assert(r.json.data.total_price === "1500.00", `Got ${r.json.data.total_price}`);
    assert(r.json.data.status === "confirmed", "status must be confirmed");
    bookingAttId = r.json.data.id;
  });

  await runTest("36. Organizer 2 books 2 tickets on Org 1 event -> 201", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(org2Token),
      body: { event_id: futureEventId, tickets_booked: 2 },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(r.json.data.total_price === "1000.00", `Got ${r.json.data.total_price}`);
    bookingOrg2Id = r.json.data.id;
  });

  await runTest("37. Organizer 1 books OWN event -> 403", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(org1Token),
      body: { event_id: futureEventId, tickets_booked: 1 },
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("38. Book past event -> 400", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: pastEventId, tickets_booked: 1 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("39. Insufficient seats (request 6, 5 left) -> 400", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: futureEventId, tickets_booked: 6 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("40. Book non-existent event -> 404", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: 999999, tickets_booked: 1 },
    });
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  await runTest("41. Book tickets_booked=0 -> 400", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: futureEventId, tickets_booked: 0 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("42. Book tickets_booked=1.5 -> 400", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: futureEventId, tickets_booked: 1.5 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("43. Book event_id=-1 -> 400", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: -1, tickets_booked: 1 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("44. Get attendee bookings (nested event shape) -> 200", async () => {
    const r = await api("GET", "/api/v1/bookings", {
      headers: bearer(attToken),
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(r.json.data.length === 1, `Expected 1 booking, got ${r.json.data.length}`);
    const b = r.json.data[0];
    assert(b.id === bookingAttId, "Returned wrong booking");
    exactKeys(b, [
      "id",
      "event",
      "tickets_booked",
      "total_price",
      "status",
      "created_at",
    ]);
    exactKeys(b.event, ["id", "title", "date", "location"]);
  });

  // --- GROUP 5: EVENTS UPDATE & SEAT MATH ---
  await runTest("45. Lower total_seats below sold (4 < 5) -> 400", async () => {
    const r = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
      body: { total_seats: 4 },
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("46. Update total_seats=12 & price=700 -> available=7", async () => {
    await sleep(30);
    const r = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
      body: { total_seats: 12, price: 700 },
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(r.json.data.total_seats === 12, "total_seats should be 12");
    assert(r.json.data.available_seats === 7, `available_seats should be 7, got ${r.json.data.available_seats}`);
    assert(r.json.data.price === "700.00", `Got ${r.json.data.price}`);
    assert(
      new Date(r.json.data.updated_at).getTime() >
        new Date(futureEventUpdatedAt).getTime(),
      "updated_at did not refresh"
    );
  });

  await runTest("47. Existing booking kept old price (1500.00)", async () => {
    const r = await api("GET", "/api/v1/bookings", {
      headers: bearer(attToken),
    });
    assert(r.status === 200, `Expected 200, got ${r.status}`);
    assert(
      r.json.data[0]?.total_price === "1500.00",
      `Expected "1500.00", got ${r.json.data[0]?.total_price}`
    );
  });

  await runTest("48. Empty PATCH body -> 400", async () => {
    const r = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
      body: {},
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("49. Wrong organizer updates event -> 403", async () => {
    const r = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org2Token),
      body: { title: "Hacked" },
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("50. Attendee updates event -> 403", async () => {
    const r = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(attToken),
      body: { title: "Hacked" },
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("51. Update non-existent event (404 before 403)", async () => {
    const r = await api("PATCH", "/api/v1/events/999999", {
      headers: bearer(org2Token),
      body: { title: "Ghost" },
    });
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  // --- GROUP 6: BOOKINGS CANCEL & SEAT RESTORE ---
  await runTest("52. Cancel another user's booking -> 403", async () => {
    const r = await api("PATCH", `/api/v1/bookings/${bookingOrg2Id}/cancel`, {
      headers: bearer(attToken),
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("53. Cancel non-existent booking -> 404", async () => {
    const r = await api("PATCH", "/api/v1/bookings/999999/cancel", {
      headers: bearer(attToken),
    });
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  await runTest("54. Cancel invalid booking ID -> 400", async () => {
    const r = await api("PATCH", "/api/v1/bookings/abc/cancel", {
      headers: bearer(attToken),
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("55. Attendee cancels own booking (+3 seats -> 10)", async () => {
    const r = await api("PATCH", `/api/v1/bookings/${bookingAttId}/cancel`, {
      headers: bearer(attToken),
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    assert(
      r.json?.message === "Booking cancelled successfully",
      `Got: ${r.json?.message}`
    );
    assert(r.json.data.status === "cancelled", "status must be cancelled");

    const ev = await api("GET", `/api/v1/events/${futureEventId}`);
    assert(
      ev.json?.data?.available_seats === 10,
      `Expected available_seats=10, got ${ev.json?.data?.available_seats}`
    );
  });

  await runTest("56. Double cancel already cancelled booking -> 409", async () => {
    const r = await api("PATCH", `/api/v1/bookings/${bookingAttId}/cancel`, {
      headers: bearer(attToken),
    });
    assert(r.status === 409, `Expected 409, got ${r.status} (${r.text})`);
  });

  await runTest("57. Org 2 cancels own booking (+2 seats -> 12)", async () => {
    const r = await api("PATCH", `/api/v1/bookings/${bookingOrg2Id}/cancel`, {
      headers: bearer(org2Token),
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
    const ev = await api("GET", `/api/v1/events/${futureEventId}`);
    assert(
      ev.json?.data?.available_seats === 12,
      `Expected available_seats=12, got ${ev.json?.data?.available_seats}`
    );
  });

  await runTest("58. New booking uses updated price (700.00) -> 201", async () => {
    const r = await api("POST", "/api/v1/bookings", {
      headers: bearer(attToken),
      body: { event_id: futureEventId, tickets_booked: 1 },
    });
    assert(r.status === 201, `Expected 201, got ${r.status} (${r.text})`);
    assert(r.json.data.total_price === "700.00", `Got ${r.json.data.total_price}`);
    bookingPastTestId = r.json.data.id;
  });

  await runTest("59. Cancel booking after event date passed -> 400", async () => {
    const move = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
      body: { date: "2025-01-10T10:00:00.000Z" },
    });
    assert(move.status === 200, `Move date failed: ${move.status}`);

    const r = await api(
      "PATCH",
      `/api/v1/bookings/${bookingPastTestId}/cancel`,
      { headers: bearer(attToken) }
    );
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  // --- GROUP 7: EVENTS DELETE & CASCADE ---
  await runTest("60. Delete event with confirmed booking -> 400", async () => {
    const r = await api("DELETE", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
    });
    assert(r.status === 400, `Expected 400, got ${r.status} (${r.text})`);
  });

  await runTest("61. Wrong organizer deletes event -> 403", async () => {
    const r = await api("DELETE", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org2Token),
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("62. Attendee deletes event -> 403", async () => {
    const r = await api("DELETE", `/api/v1/events/${futureEventId}`, {
      headers: bearer(attToken),
    });
    assert(r.status === 403, `Expected 403, got ${r.status} (${r.text})`);
  });

  await runTest("63. Delete non-existent event -> 404", async () => {
    const r = await api("DELETE", "/api/v1/events/999999", {
      headers: bearer(org1Token),
    });
    assert(r.status === 404, `Expected 404, got ${r.status} (${r.text})`);
  });

  await runTest("64. Delete event with only cancelled bookings -> 200 + cascade", async () => {
    const restore = await api("PATCH", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
      body: { date: "2027-02-10T10:00:00.000Z" },
    });
    assert(restore.status === 200, `Restore date failed: ${restore.status}`);

    const cancelLast = await api(
      "PATCH",
      `/api/v1/bookings/${bookingPastTestId}/cancel`,
      { headers: bearer(attToken) }
    );
    assert(cancelLast.status === 200, `Cancel last failed: ${cancelLast.status}`);

    const del = await api("DELETE", `/api/v1/events/${futureEventId}`, {
      headers: bearer(org1Token),
    });
    assert(del.status === 200, `Expected 200, got ${del.status} (${del.text})`);
    assert(
      del.json?.message === "Event deleted successfully",
      `Got: ${del.json?.message}`
    );
    assert(del.json?.data === null, `Expected data=null, got ${del.json?.data}`);

    const checkEvent = await api("GET", `/api/v1/events/${futureEventId}`);
    assert(checkEvent.status === 404, "Deleted event should return 404");

    const checkAtt = await api("GET", "/api/v1/bookings", {
      headers: bearer(attToken),
    });
    assert(
      checkAtt.json?.data?.length === 0,
      "Cancelled attendee bookings should cascade-delete"
    );

    const checkOrg2 = await api("GET", "/api/v1/bookings", {
      headers: bearer(org2Token),
    });
    assert(
      checkOrg2.json?.data?.length === 0,
      "Cancelled org2 bookings should cascade-delete"
    );
  });

  await runTest("65. Cleanup past event -> 200", async () => {
    const r = await api("DELETE", `/api/v1/events/${pastEventId}`, {
      headers: bearer(org1Token),
    });
    assert(r.status === 200, `Expected 200, got ${r.status} (${r.text})`);
  });

  console.log(`\nDone: ${passed} passed, ${failed} failed\n`);
  process.exitCode = failed > 0 ? 1 : 0;
};

main();
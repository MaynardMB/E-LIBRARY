const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const request = require("supertest");
const { createApp, initializeDatabase, seedCatalog } = require("../server");

const jwtSecret = "unit-test-secret-that-is-long-enough-to-pass-validation";
const guestId = "test-guest-0001";
let pool;
let app;
let adminToken;
let studentToken;

before(async () => {
  const database = newDb();
  const { Pool } = database.adapters.createPg();
  pool = new Pool();
  await initializeDatabase(pool, {
    ADMIN_EMAIL: "admin@example.com",
    ADMIN_PASSWORD: "test-admin-password-123"
  });
  app = createApp({ pool, jwtSecret });

  const adminLogin = await request(app)
    .post("/api/auth/login")
    .send({ email: "ADMIN@example.com", password: "test-admin-password-123" });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.body.token;

  const registration = await request(app)
    .post("/api/auth/register")
    .send({ username: "Library Student", email: "student@example.com", password: "student-password-123" });
  assert.equal(registration.status, 201);
  studentToken = registration.body.token;
});

after(async () => {
  await pool.end();
});

test("catalog is shared, searchable, and provides book details", async () => {
  const health = await request(app).get("/api/health");
  assert.deepEqual(health.body, { status: "ok" });

  const catalog = await request(app).get("/api/books");
  assert.equal(catalog.status, 200);
  assert.equal(catalog.body.total, 200);

  const search = await request(app).get("/api/books?q=pragmatic");
  assert.equal(search.body.total, 1);
  assert.equal(search.body.items[0].author, "Andrew Hunt & David Thomas");

  const details = await request(app).get(`/api/books/${search.body.items[0].id}`);
  assert.equal(details.status, 200);
  assert.match(details.body.description, /software developers/);
});

test("web landing page gates book browsing behind sign-in or guest choice", async () => {
  const page = await request(app).get("/indexx.html");
  assert.equal(page.status, 200);
  assert.match(page.text, /id="welcome-gate"/);
  assert.match(page.text, /id="welcome-signin"/);
  assert.match(page.text, /id="welcome-signup"/);
  assert.match(page.text, /id="welcome-guest"/);
  assert.match(page.text, /<main class="page-shell" inert>/);
  assert.doesNotMatch(page.text, /What’s working and what’s next|Proposed database starting point/);
});

test("registration, login, and authenticated account lookup work", async () => {
  const me = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${studentToken}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.email, "student@example.com");
  assert.equal(me.body.role, "student");

  const duplicate = await request(app)
    .post("/api/auth/register")
    .send({ username: "Duplicate", email: "STUDENT@example.com", password: "another-password-123" });
  assert.equal(duplicate.status, 409);

  const invalidLogin = await request(app)
    .post("/api/auth/login")
    .send({ email: "student@example.com", password: "wrong-password" });
  assert.equal(invalidLogin.status, 401);
});

test("guest download limits are enforced and tracked", async () => {
  let firstResponse;
  for (let count = 0; count < 5; count += 1) {
    firstResponse = await request(app)
      .post("/api/downloads")
      .send({ bookId: 1, guestId });
    assert.equal(firstResponse.status, 201);
  }
  assert.equal(firstResponse.body.remaining, 0);

  const blocked = await request(app)
    .post("/api/downloads")
    .send({ bookId: 1, guestId });
  assert.equal(blocked.status, 403);

  const usage = await request(app).get(`/api/downloads?guestId=${guestId}`);
  assert.deepEqual(usage.body, { used: 5, limit: 5, remaining: 0 });
});

test("registered downloads are attached to the shared account", async () => {
  const download = await request(app)
    .post("/api/downloads")
    .set("Authorization", `Bearer ${studentToken}`)
    .send({ bookId: 1 });
  assert.equal(download.status, 201);
  assert.equal(download.body.remaining, 9);

  const history = await pool.query("SELECT user_id FROM downloads WHERE guest_id IS NULL");
  assert.equal(history.rows[0].user_id, 2);
});

test("assistant recommendations are sourced from the live catalog", async () => {
  const response = await request(app)
    .post("/api/assistant")
    .send({ message: "Recommend technology books" });
  assert.equal(response.status, 200);
  assert.ok(response.body.books.length > 0);
  assert.ok(response.body.books.every(book => book.category === "Technology"));
  assert.match(response.body.reply, /Technology titles from the library catalog/);
  assert.ok(response.body.reply.includes(response.body.books[0].title));
});

test("assistant uses connected catalog tools and requires confirmation before saving", async () => {
  const response = await request(app)
    .post("/api/assistant")
    .set("Authorization", `Bearer ${studentToken}`)
    .send({ message: "Find technology books I can save to My Library" });
  assert.equal(response.status, 200);
  assert.ok(response.body.tools.includes("search_catalog"));
  assert.ok(response.body.tools.includes("get_book_details"));
  assert.ok(response.body.confirmBookId);

  const denied = await request(app)
    .post("/api/assistant")
    .send({ message: "Yes, save it", confirmBookId: response.body.confirmBookId });
  assert.equal(denied.status, 401);

  const saved = await request(app)
    .post("/api/assistant")
    .set("Authorization", `Bearer ${studentToken}`)
    .send({ message: "Yes, save it", confirmBookId: response.body.confirmBookId });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.savedBookId, response.body.confirmBookId);

  const library = await request(app)
    .get("/api/library")
    .set("Authorization", `Bearer ${studentToken}`);
  assert.equal(library.status, 200);
  assert.equal(library.body.total, 1);
});

test("admin book management is role-protected and updates dashboard totals", async () => {
  const denied = await request(app)
    .get("/api/admin/dashboard")
    .set("Authorization", `Bearer ${studentToken}`);
  assert.equal(denied.status, 403);

  const created = await request(app)
    .post("/api/admin/books")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      title: "Test Library Book",
      author: "Test Author",
      category: "Technology",
      description: "A test entry."
    });
  assert.equal(created.status, 201);

  const dashboard = await request(app)
    .get("/api/admin/dashboard")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.deepEqual(dashboard.body, { books: 201, users: 2, downloads: 6 });

  const updated = await request(app)
    .put(`/api/admin/books/${created.body.id}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      title: "Updated Test Library Book",
      author: "Test Author",
      category: "Science",
      description: "Updated test entry."
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.category, "Science");

  const deleted = await request(app)
    .delete(`/api/admin/books/${created.body.id}`)
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(deleted.status, 204);

  const archived = await request(app).get(`/api/books/${created.body.id}`);
  assert.equal(archived.status, 404);
  const afterDelete = await request(app)
    .get("/api/admin/dashboard")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(afterDelete.body.books, 200);
  assert.equal(afterDelete.body.downloads, 6);
});

test("catalog seeding is idempotent", async () => {
  await seedCatalog(pool);
  const books = await pool.query("SELECT COUNT(*)::int AS total FROM books WHERE is_active = TRUE");
  const users = await pool.query("SELECT COUNT(*)::int AS total FROM users");
  assert.equal(books.rows[0].total, 200);
  assert.equal(users.rows[0].total, 2);
});

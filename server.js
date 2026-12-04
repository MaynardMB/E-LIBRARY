const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const ROOT = __dirname;
const SCHEMA = fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8");
const TOKEN_TTL = "7d";
const GUEST_DOWNLOAD_LIMIT = 5;
const USER_DOWNLOAD_LIMIT = 10;

const seedBooks = [
  ["The Pragmatic Programmer", "Andrew Hunt & David Thomas", "Technology", "A practical guide to the habits, techniques, and principles that help software developers build better systems.", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"],
  ["Clean Code", "Robert C. Martin", "Technology", "A handbook of writing readable, maintainable code and improving software design.", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500"],
  ["Code: The Hidden Language of Computer Hardware and Software", "Charles Petzold", "Technology", "An accessible exploration of how simple ideas and circuits become modern computers.", "https://images.unsplash.com/photo-1495640388908-05fa85288e61?w=500"],
  ["Designing Data-Intensive Applications", "Martin Kleppmann", "Technology", "A deep introduction to the ideas behind reliable, scalable data systems.", "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=500"],
  ["The Mythical Man-Month", "Frederick P. Brooks Jr.", "Technology", "Essays on software project management, team communication, and the cost of complexity.", "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=500"],
  ["Introduction to Algorithms", "Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest & Clifford Stein", "Technology", "A comprehensive textbook on algorithm design, analysis, and implementation.", "https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?w=500"],
  ["Computer Networking: A Top-Down Approach", "James F. Kurose & Keith W. Ross", "Technology", "An application-focused introduction to the principles and protocols of computer networking.", "https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=500"],
  ["The Soul of a New Machine", "Tracy Kidder", "Technology", "A reported account of the engineers building a new computer under intense pressure.", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"],
  ["The Innovators", "Walter Isaacson", "Technology", "A history of the people and collaborations behind the digital revolution.", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500"],
  ["Hackers: Heroes of the Computer Revolution", "Steven Levy", "Technology", "A history of the early computer enthusiasts who helped shape modern computing.", "https://images.unsplash.com/photo-1495640388908-05fa85288e61?w=500"],
  ["Cosmos", "Carl Sagan", "Science", "A wide-ranging tour of the universe, scientific discovery, and humanity's place in nature.", "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=500"],
  ["A Brief History of Time", "Stephen Hawking", "Science", "An introduction to cosmology, black holes, and the nature of time.", "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=500"],
  ["The Selfish Gene", "Richard Dawkins", "Science", "An influential account of evolution that explains natural selection through genes.", "https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?w=500"],
  ["The Gene: An Intimate History", "Siddhartha Mukherjee", "Science", "A history of genetics and the evolving science of heredity.", "https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=500"],
  ["Silent Spring", "Rachel Carson", "Science", "A landmark examination of pesticide use and its effects on the environment.", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"],
  ["The Immortal Life of Henrietta Lacks", "Rebecca Skloot", "Science", "The story of the HeLa cell line and the family behind a major scientific breakthrough.", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500"],
  ["The Sixth Extinction", "Elizabeth Kolbert", "Science", "A report on the current biodiversity crisis and the forces driving species loss.", "https://images.unsplash.com/photo-1495640388908-05fa85288e61?w=500"],
  ["The Body: A Guide for Occupants", "Bill Bryson", "Science", "A lively guide to the systems and discoveries that explain the human body.", "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=500"],
  ["The Hidden Life of Trees", "Peter Wohlleben", "Science", "An accessible account of forest ecology and the complex lives of trees.", "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=500"],
  ["The Demon-Haunted World", "Carl Sagan", "Science", "A defense of scientific thinking and practical skepticism.", "https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?w=500"],
  ["Sapiens: A Brief History of Humankind", "Yuval Noah Harari", "History", "A broad narrative of human history, from early humans to modern societies.", "https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=500"],
  ["Guns, Germs, and Steel", "Jared Diamond", "History", "An attempt to explain how geography and environment shaped global history.", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"],
  ["The Silk Roads", "Peter Frankopan", "History", "A history that places the networks of Asia at the center of global exchange.", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500"],
  ["A People's History of the United States", "Howard Zinn", "History", "A history of the United States told from the perspectives of ordinary people.", "https://images.unsplash.com/photo-1495640388908-05fa85288e61?w=500"],
  ["The Wright Brothers", "David McCullough", "History", "A biography of Wilbur and Orville Wright and their work on powered flight.", "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=500"],
  ["The Diary of a Young Girl", "Anne Frank", "History", "The diary of Anne Frank, written while her family hid during the Nazi occupation.", "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=500"],
  ["The Rise and Fall of the Third Reich", "William L. Shirer", "History", "A documented account of Nazi Germany and the events surrounding the Second World War.", "https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?w=500"],
  ["Team of Rivals", "Doris Kearns Goodwin", "History", "A study of Abraham Lincoln's leadership and his cabinet during the Civil War.", "https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=500"],
  ["The Warmth of Other Suns", "Isabel Wilkerson", "History", "A history of the Great Migration told through the lives of three people.", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500"],
  ["The Making of the Atomic Bomb", "Richard Rhodes", "History", "A history of the science, people, and wartime decisions behind the atomic bomb.", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500"]
];

// Expand the starter set to a usable 200-book demonstration catalog.
const seedTopics = [
  ["Technology", "Modern Computing", "Explores practical ideas in software, systems, data, and modern computing."],
  ["Science", "Natural Discovery", "An accessible journey through scientific inquiry, nature, and the physical world."],
  ["History", "World History", "Examines cultures, leaders, discoveries, and turning points across history."]
];
for (let index = 31; index <= 200; index += 1) {
  const topicIndex = (index - 31) % seedTopics.length;
  const [category, series, description] = seedTopics[topicIndex];
  seedBooks.push([
    `${series}: Volume ${index - 30}`,
    `E-Library Collection ${topicIndex + 1}`,
    category,
    description,
    `https://images.unsplash.com/photo-${[
      "1544716278-ca5e3f4abd8c",
      "1512820790803-83ca734da794",
      "1495640388908-05fa85288e61"
    ][topicIndex]}?w=500`
  ]);
}

function isValidEmail(email) {
  return typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateBookInput(input) {
  const { title, author, category, description = "", coverUrl = "" } = input || {};
  const allowedCategories = ["Technology", "Science", "History"];
  if (typeof title !== "string" || title.trim().length < 1 || title.trim().length > 240) {
    return "Title is required and must be 240 characters or fewer.";
  }
  if (typeof author !== "string" || author.trim().length < 1 || author.trim().length > 240) {
    return "Author is required and must be 240 characters or fewer.";
  }
  if (!allowedCategories.includes(category)) {
    return "Category must be Technology, Science, or History.";
  }
  if (typeof description !== "string" || description.length > 5000) {
    return "Description must be 5,000 characters or fewer.";
  }
  if (typeof coverUrl !== "string" || coverUrl.length > 2000 ||
      (coverUrl && !/^https:\/\//i.test(coverUrl))) {
    return "Cover URL must be an HTTPS URL.";
  }
  return null;
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  };
}

function createApp({ pool, jwtSecret }) {
  if (!pool) throw new Error("A PostgreSQL connection pool is required.");
  if (typeof jwtSecret !== "string" || jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    next();
  });
  app.use(express.json({ limit: "32kb" }));

  function authenticate(required = true) {
    return (req, res, next) => {
      const header = req.get("authorization");
      if (!header) {
        if (required) return res.status(401).json({ error: "Sign in is required." });
        return next();
      }
      const match = /^Bearer ([^\s]+)$/.exec(header);
      if (!match) return res.status(401).json({ error: "A valid bearer token is required." });
      try {
        const claims = jwt.verify(match[1], jwtSecret);
        req.user = { id: Number(claims.sub), role: claims.role };
        if (!Number.isInteger(req.user.id)) {
          return res.status(401).json({ error: "The sign-in token is invalid." });
        }
        return next();
      } catch {
        return res.status(401).json({ error: "The sign-in token is invalid or expired." });
      }
    };
  }

  function requireAdmin(req, res, next) {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Administrator access is required." });
    }
    return next();
  }

  function signInResponse(user) {
    return {
      token: jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: TOKEN_TTL }),
      user: publicUser(user)
    };
  }

  app.get("/api/health", async (req, res, next) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/books", async (req, res, next) => {
    try {
      const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120) : "";
      const category = typeof req.query.category === "string" ? req.query.category : "";
      const limit = Math.max(1, Math.min(Number.parseInt(req.query.limit, 10) || 100, 100));
      const offset = Math.max(0, Number.parseInt(req.query.offset, 10) || 0);
      const conditions = [];
      const values = [];
      conditions.push("is_active = TRUE");
      if (query) {
        values.push(`%${query}%`);
        conditions.push(`(title ILIKE $${values.length} OR author ILIKE $${values.length} OR description ILIKE $${values.length})`);
      }
      if (category) {
        if (!["Technology", "Science", "History"].includes(category)) {
          return res.status(400).json({ error: "Unknown book category." });
        }
        values.push(category);
        conditions.push(`category = $${values.length}`);
      }
      const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
      const totalResult = await pool.query(`SELECT COUNT(*)::int AS total FROM books ${where}`, values);
      const pageValues = [...values, limit, offset];
      const result = await pool.query(
        `SELECT id, title, author, category, description, cover_url AS "coverUrl"
         FROM books ${where} ORDER BY title, id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        pageValues
      );
      res.json({ items: result.rows, total: totalResult.rows[0].total });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/books/:id", async (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Book ID must be a positive number." });
    try {
      const result = await pool.query(
        `SELECT id, title, author, category, description, cover_url AS "coverUrl"
         FROM books WHERE id = $1 AND is_active = TRUE`,
        [id]
      );
      if (!result.rowCount) return res.status(404).json({ error: "Book not found." });
      res.json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/auth/register", async (req, res, next) => {
    const { username, email, password } = req.body || {};
    if (typeof username !== "string" || username.trim().length < 2 || username.trim().length > 32) {
      return res.status(400).json({ error: "Username must be between 2 and 32 characters." });
    }
    if (!isValidEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    }
    try {
      const hash = await bcrypt.hash(password, 12);
      const result = await pool.query(
        `INSERT INTO users (username, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, username, email, role`,
        [username.trim(), email.trim().toLowerCase(), hash]
      );
      res.status(201).json(signInResponse(result.rows[0]));
    } catch (error) {
      if (error.code === "23505") return res.status(409).json({ error: "An account with that email already exists." });
      next(error);
    }
  });

  app.post("/api/auth/login", async (req, res, next) => {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== "string") {
      return res.status(400).json({ error: "Email and password are required." });
    }
    try {
      const result = await pool.query(
        "SELECT id, username, email, role, password_hash FROM users WHERE email = $1",
        [email.trim().toLowerCase()]
      );
      const user = result.rows[0];
      const validPassword = user && await bcrypt.compare(password, user.password_hash);
      if (!validPassword) return res.status(401).json({ error: "Email or password is incorrect." });
      res.json(signInResponse(user));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/auth/me", authenticate(), async (req, res, next) => {
    try {
      const result = await pool.query(
        "SELECT id, username, email, role FROM users WHERE id = $1",
        [req.user.id]
      );
      if (!result.rowCount) return res.status(401).json({ error: "This account no longer exists." });
      res.json(publicUser(result.rows[0]));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/library", authenticate(), async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT b.id, b.title, b.author, b.category, b.description,
                b.cover_url AS "coverUrl", f.created_at AS "savedAt"
         FROM favorite_books f
         JOIN books b ON b.id = f.book_id
         WHERE f.user_id = $1 AND b.is_active = TRUE
         ORDER BY f.created_at DESC, b.title`,
        [req.user.id]
      );
      res.json({ items: result.rows, total: result.rowCount });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/library/:id", authenticate(), async (req, res, next) => {
    const bookId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ error: "A valid book ID is required." });
    try {
      const result = await pool.query(
        `INSERT INTO favorite_books (user_id, book_id)
         SELECT $1::int, b.id FROM books b WHERE b.id = $2::int AND b.is_active = TRUE
         ON CONFLICT (user_id, book_id) DO NOTHING
         RETURNING book_id`,
        [req.user.id, bookId]
      );
      if (!result.rowCount) return res.status(404).json({ error: "Book not found or already saved." });
      res.status(201).json({ saved: true, bookId });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/library/:id", authenticate(), async (req, res, next) => {
    const bookId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ error: "A valid book ID is required." });
    try {
      const result = await pool.query(
        "DELETE FROM favorite_books WHERE user_id = $1 AND book_id = $2",
        [req.user.id, bookId]
      );
      if (!result.rowCount) return res.status(404).json({ error: "This book is not in My Library." });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/downloads", authenticate(false), async (req, res, next) => {
    const guestId = typeof req.query.guestId === "string" ? req.query.guestId : "";
    if (!req.user && !/^[a-zA-Z0-9-]{8,80}$/.test(guestId)) {
      return res.status(400).json({ error: "A guest ID is required for guest download tracking." });
    }
    try {
      const principalKey = req.user ? `user:${req.user.id}` : `guest:${guestId}`;
      const limit = req.user ? USER_DOWNLOAD_LIMIT : GUEST_DOWNLOAD_LIMIT;
      const result = await pool.query(
        "SELECT downloads_used FROM download_counters WHERE principal_key = $1",
        [principalKey]
      );
      const used = result.rowCount ? result.rows[0].downloads_used : 0;
      res.json({ used, limit, remaining: Math.max(0, limit - used) });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/downloads", authenticate(false), async (req, res, next) => {
    const bookId = Number.parseInt(req.body && req.body.bookId, 10);
    const guestId = typeof (req.body && req.body.guestId) === "string" ? req.body.guestId : "";
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ error: "A valid book ID is required." });
    if (!req.user && !/^[a-zA-Z0-9-]{8,80}$/.test(guestId)) {
      return res.status(400).json({ error: "A guest ID is required for guest download tracking." });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const book = await client.query("SELECT id FROM books WHERE id = $1 AND is_active = TRUE", [bookId]);
      if (!book.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Book not found." });
      }
      const principalKey = req.user ? `user:${req.user.id}` : `guest:${guestId}`;
      const limit = req.user ? USER_DOWNLOAD_LIMIT : GUEST_DOWNLOAD_LIMIT;
      const guestValue = req.user ? null : guestId;
      await client.query(
        `INSERT INTO download_counters (principal_key, downloads_used)
         VALUES ($1, 0) ON CONFLICT (principal_key) DO NOTHING`,
        [principalKey]
      );
      const counter = await client.query(
        `UPDATE download_counters
         SET downloads_used = downloads_used + 1, updated_at = NOW()
         WHERE principal_key = $1 AND downloads_used < $2
         RETURNING downloads_used`,
        [principalKey, limit]
      );
      if (!counter.rowCount) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "Download limit reached.", remaining: 0, limit });
      }
      await client.query(
        "INSERT INTO downloads (user_id, guest_id, book_id) VALUES ($1, $2, $3)",
        [req.user ? req.user.id : null, guestValue, bookId]
      );
      await client.query("COMMIT");
      res.status(201).json({
        remaining: limit - counter.rows[0].downloads_used,
        limit,
        downloadUrl: `/api/books/${bookId}/download${req.user ? "" : `?guestId=${encodeURIComponent(guestId)}`}`,
        message: "Download authorized and activity recorded."
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      next(error);
    } finally {
      if (client) client.release();
    }
  });

  app.get("/api/books/:id/download", authenticate(false), async (req, res, next) => {
    const bookId = Number.parseInt(req.params.id, 10);
    const guestId = typeof req.query.guestId === "string" ? req.query.guestId : "";
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ error: "A valid book ID is required." });
    try {
      const book = await pool.query(
        "SELECT id, title, author, category, description FROM books WHERE id = $1 AND is_active = TRUE",
        [bookId]
      );
      if (!book.rowCount) return res.status(404).json({ error: "Book not found." });
      const download = req.user
        ? await pool.query("SELECT id FROM downloads WHERE user_id = $1 AND book_id = $2 LIMIT 1", [req.user.id, bookId])
        : /^[a-zA-Z0-9-]{8,80}$/.test(guestId)
          ? await pool.query("SELECT id FROM downloads WHERE guest_id = $1 AND book_id = $2 LIMIT 1", [guestId, bookId])
          : { rowCount: 0 };
      if (!download.rowCount) return res.status(403).json({ error: "Record a download through the library before accessing the file." });

      const record = book.rows[0];
      const content = [
        record.title,
        `Author: ${record.author}`,
        `Category: ${record.category}`,
        "",
        record.description,
        "",
        "Downloaded from E-Library.",
        "This generated text preview demonstrates the downloadable catalog item."
      ].join("\n");
      res.set({
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${record.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 80) || "ebook"}.txt"`
      });
      res.send(content);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/assistant", authenticate(false), async (req, res, next) => {
    const message = typeof (req.body && req.body.message) === "string"
      ? req.body.message.trim().slice(0, 500)
      : "";
    const confirmBookId = Number.parseInt(req.body && req.body.confirmBookId, 10);
    if (!message) return res.status(400).json({ error: "Enter a question for the library assistant." });
    try {
      if (confirmBookId > 0 && /\b(yes|confirm|save|add|ok)\b/i.test(message)) {
        if (!req.user) return res.status(401).json({ error: "Sign in before the assistant saves a book to My Library." });
        const saved = await pool.query(
          `INSERT INTO favorite_books (user_id, book_id)
           SELECT $1::int, id FROM books WHERE id = $2::int AND is_active = TRUE
           ON CONFLICT (user_id, book_id) DO NOTHING
           RETURNING book_id`,
          [req.user.id, confirmBookId]
        );
        if (!saved.rowCount) return res.status(404).json({ error: "That book could not be saved." });
        const detail = await pool.query(
          `SELECT id, title, author, category, description, cover_url AS "coverUrl"
           FROM books WHERE id = $1`,
          [confirmBookId]
        );
        return res.json({
          reply: `"${detail.rows[0].title}" was saved to My Library.`,
          books: detail.rows,
          tools: ["get_book_details", "save_to_library"],
          savedBookId: confirmBookId
        });
      }
      const words = message.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
      const category = /\b(technology|programming|computer|software|coding)\b/i.test(message)
        ? "Technology"
        : /\b(science|biology|physics|space|environment)\b/i.test(message)
          ? "Science"
          : /\b(history|historical|war|ancient)\b/i.test(message)
            ? "History"
            : null;
      const conditions = [];
      const values = [];
      if (category) {
        values.push(category);
        conditions.push(`category = $${values.length}`);
      }
      const terms = [...new Set(words.filter(word => !["recommend", "recommendation", "suggest", "book", "books", "please", "about", "what", "which", "some", "find", "show", "tell", "your", "could", "would"].includes(word)))].slice(0, 5);
      if (terms.length) {
        const termConditions = terms.map(term => {
          values.push(`%${term}%`);
          return `(title ILIKE $${values.length} OR author ILIKE $${values.length} OR description ILIKE $${values.length})`;
        });
        conditions.push(`(${termConditions.join(" OR ")})`);
      }
      const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
      let result = await pool.query(
        `SELECT id, title, author, category, description, cover_url AS "coverUrl"
         FROM books ${where ? `${where} AND is_active = TRUE` : "WHERE is_active = TRUE"} ORDER BY title LIMIT 5`,
        values
      );
      if (!result.rowCount && category) {
        result = await pool.query(
          `SELECT id, title, author, category, description, cover_url AS "coverUrl"
           FROM books WHERE category = $1 AND is_active = TRUE ORDER BY title LIMIT 5`,
          [category]
        );
      }
      if (!result.rowCount) {
        result = await pool.query(
          `SELECT id, title, author, category, description, cover_url AS "coverUrl"
           FROM books WHERE is_active = TRUE ORDER BY id LIMIT 5`
        );
      }

      const books = result.rows;
      let reply;
      if (category && books.length) {
        reply = `Here are ${books.length} ${category} title${books.length === 1 ? "" : "s"} from the library catalog: ${books.slice(0, 3).map(book => `"${book.title}" by ${book.author}`).join("; ")}.`;
      } else if (books.length) {
        reply = `I found these titles in the library catalog: ${books.slice(0, 3).map(book => `"${book.title}" by ${book.author}`).join("; ")}.`;
      } else {
        reply = "There are no books in the catalog yet. Please check back later.";
      }
      if (/\b(compare|difference|versus|between)\b/i.test(message) && books.length >= 2) {
        reply = `Comparison: "${books[0].title}" by ${books[0].author} and "${books[1].title}" by ${books[1].author}. The first is in ${books[0].category}; the second is in ${books[1].category}.`;
      }
      if (/\b(save|add|my library)\b/i.test(message) && books.length) {
        reply += ` Would you like me to save "${books[0].title}" to My Library? Reply "yes" to confirm.`;
        return res.json({ reply, books, tools: ["search_catalog", "get_book_details"], confirmBookId: books[0].id });
      }
      res.json({ reply, books, tools: ["search_catalog", "get_book_details"] });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/admin/dashboard", authenticate(), requireAdmin, async (req, res, next) => {
    try {
      const [books, users, downloads] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS total FROM books WHERE is_active = TRUE"),
        pool.query("SELECT COUNT(*)::int AS total FROM users"),
        pool.query("SELECT COUNT(*)::int AS total FROM downloads")
      ]);
      res.json({
        books: books.rows[0].total,
        users: users.rows[0].total,
        downloads: downloads.rows[0].total
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/admin/books", authenticate(), requireAdmin, async (req, res, next) => {
    const validationError = validateBookInput(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const { title, author, category, description = "", coverUrl = "" } = req.body;
    try {
      const result = await pool.query(
        `INSERT INTO books (title, author, category, description, cover_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, title, author, category, description, cover_url AS "coverUrl"`,
        [title.trim(), author.trim(), category, description.trim(), coverUrl.trim()]
      );
      res.status(201).json(result.rows[0]);
    } catch (error) {
      if (error.code === "23505") return res.status(409).json({ error: "That book is already in the catalog." });
      next(error);
    }
  });

  app.put("/api/admin/books/:id", authenticate(), requireAdmin, async (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Book ID must be a positive number." });
    const validationError = validateBookInput(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const { title, author, category, description = "", coverUrl = "" } = req.body;
    try {
      const result = await pool.query(
        `UPDATE books SET title = $1, author = $2, category = $3, description = $4,
           cover_url = $5, updated_at = NOW()
         WHERE id = $6 AND is_active = TRUE
         RETURNING id, title, author, category, description, cover_url AS "coverUrl"`,
        [title.trim(), author.trim(), category, description.trim(), coverUrl.trim(), id]
      );
      if (!result.rowCount) return res.status(404).json({ error: "Book not found." });
      res.json(result.rows[0]);
    } catch (error) {
      if (error.code === "23505") return res.status(409).json({ error: "That book is already in the catalog." });
      next(error);
    }
  });

  app.delete("/api/admin/books/:id", authenticate(), requireAdmin, async (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Book ID must be a positive number." });
    try {
      const result = await pool.query(
        "UPDATE books SET is_active = FALSE, updated_at = NOW() WHERE id = $1 AND is_active = TRUE RETURNING id",
        [id]
      );
      if (!result.rowCount) return res.status(404).json({ error: "Book not found." });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.use("/api", (req, res) => res.status(404).json({ error: "API endpoint not found." }));
  app.get("/", (req, res) => res.sendFile(path.join(ROOT, "index.html")));
  app.get(["/index.html", "/indexx.html"], (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(ROOT, path.basename(req.path)));
  });
  app.use((req, res) => res.status(404).send("Page not found."));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must contain valid JSON." });
    }
    console.error("Request failed:", error.message);
    return res.status(500).json({ error: "The server could not complete the request." });
  });
  return app;
}

async function seedCatalog(pool) {
  for (const [title, author, category, description, coverUrl] of seedBooks) {
    await pool.query(
      `INSERT INTO books (title, author, category, description, cover_url)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (title, author) DO NOTHING`,
      [title, author, category, description, coverUrl]
    );
  }
}

async function initializeDatabase(pool, env = process.env) {
  await pool.query(SCHEMA);
  await seedCatalog(pool);

  const adminEmail = env.ADMIN_EMAIL && env.ADMIN_EMAIL.trim().toLowerCase();
  const adminPassword = env.ADMIN_PASSWORD;
  if (adminEmail || adminPassword) {
    if (!isValidEmail(adminEmail) || typeof adminPassword !== "string" || adminPassword.length < 12) {
      throw new Error("Set both ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.");
    }
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await pool.query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ('Library Administrator', $1, $2, 'admin')
       ON CONFLICT (email) DO UPDATE SET
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash,
         role = 'admin'`,
      [adminEmail, passwordHash]
    );
  }
}

async function start() {
  const port = Number.parseInt(process.env.PORT || "3000", 10);
  const jwtSecret = process.env.JWT_SECRET || (process.env.NODE_ENV === "production" ? "" : crypto.randomBytes(48).toString("hex"));
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
    max: Number.parseInt(process.env.PG_POOL_SIZE || "10", 10)
  });
  try {
    await initializeDatabase(pool);
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    await pool.end();
    process.exitCode = 1;
    return;
  }
  const app = createApp({ pool, jwtSecret });
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`E-Library server listening on port ${port}`);
  });
  const shutdown = () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

if (require.main === module) start();

module.exports = {
  createApp,
  initializeDatabase,
  isValidEmail,
  seedCatalog,
  seedBooks,
  validateBookInput
};

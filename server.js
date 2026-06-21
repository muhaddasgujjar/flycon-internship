require("dotenv").config();

const express = require("express");
const session = require("express-session");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcrypt");
const { Pool } = require("pg");
const XLSX = require("xlsx");
const Groq = require("groq-sdk");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

const UPLOADS_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS submissions (
      id SERIAL PRIMARY KEY,
      app_id VARCHAR(50) UNIQUE NOT NULL,
      first_name VARCHAR(100) NOT NULL,
      last_name VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(50),
      domain VARCHAR(100) NOT NULL,
      university VARCHAR(255),
      linkedin VARCHAR(500),
      portfolio VARCHAR(500),
      message TEXT,
      resume_file VARCHAR(500),
      resume_original_name VARCHAR(500),
      submitted_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS admin_users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  const adminUser = process.env.ADMIN_USERNAME;
  const adminPass = process.env.ADMIN_PASSWORD;
  if (adminUser && adminPass) {
    const existing = await pool.query("SELECT id FROM admin_users WHERE username = $1", [adminUser]);
    if (existing.rows.length === 0) {
      const hash = await bcrypt.hash(adminPass, 14);
      await pool.query("INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)", [adminUser, hash]);
      console.log(`  ✓ Admin user "${adminUser}" created.`);
    }
  }
}

initDatabase().catch((err) => console.error("DB init error:", err));

// ---------- Middleware ----------
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "fallback-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 4, httpOnly: true, sameSite: "strict" },
  })
);

// ---------- Admin page guard (before static) ----------
function requireAdminPage(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.redirect("/admin/login.html");
}
app.get("/admin/dashboard.html", requireAdminPage, (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin", "dashboard.html"));
});

app.use(express.static(path.join(__dirname, "public")));

// ---------- File upload config ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
    cb(null, `${Date.now()}_${safeName}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error("Only PDF, DOC, or DOCX resumes are allowed."));
  },
});

// ---------- Auth middleware for API ----------
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: "Not authenticated." });
}

// ================= PUBLIC FORM SUBMISSION =================

const VALID_DOMAINS = [
  "UI/UX Designing",
  "Frontend Development",
  "Backend Development",
  "Artificial Intelligence",
  "Machine Learning",
];

app.post("/api/submit", upload.single("resume"), async (req, res) => {
  try {
    const { firstName, lastName, email, phone, domain, university, linkedin, portfolio, message } = req.body;

    if (!firstName || !lastName || !email || !domain) {
      return res.status(400).json({ error: "Please fill in all required fields." });
    }
    if (!VALID_DOMAINS.includes(domain)) {
      return res.status(400).json({ error: "Please select a valid internship domain." });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Resume upload is required." });
    }

    const appId = `FAI-${Date.now()}`;

    await pool.query(
      `INSERT INTO submissions (app_id, first_name, last_name, email, phone, domain, university, linkedin, portfolio, message, resume_file, resume_original_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        appId,
        firstName.trim(),
        lastName.trim(),
        email.trim(),
        (phone || "").trim(),
        domain,
        (university || "").trim(),
        (linkedin || "").trim(),
        (portfolio || "").trim(),
        (message || "").trim(),
        req.file.filename,
        req.file.originalname,
      ]
    );

    return res.json({ success: true, message: "Application submitted successfully." });
  } catch (err) {
    console.error("Submit error:", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// ================= ADMIN AUTH =================

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Too many login attempts. Try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

app.post("/admin/login", loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }

    const result = await pool.query("SELECT * FROM admin_users WHERE username = $1", [username]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid username or password." });
    }

    const admin = result.rows[0];
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid username or password." });
    }

    req.session.isAdmin = true;
    req.session.adminId = admin.id;
    return res.json({ success: true });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

app.post("/admin/logout", (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get("/admin/check", (req, res) => {
  res.json({ isAdmin: !!(req.session && req.session.isAdmin) });
});

// ================= ADMIN PROTECTED ROUTES =================

app.get("/api/submissions", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM submissions ORDER BY submitted_at DESC");
    const submissions = result.rows.map((row) => ({
      id: row.app_id,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      phone: row.phone,
      domain: row.domain,
      university: row.university,
      linkedin: row.linkedin,
      portfolio: row.portfolio,
      message: row.message,
      resumeFile: row.resume_file,
      resumeOriginalName: row.resume_original_name,
      submittedAt: new Date(row.submitted_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi" }),
    }));
    res.json(submissions);
  } catch (err) {
    console.error("Fetch submissions error:", err);
    res.status(500).json({ error: "Failed to load submissions." });
  }
});

app.get("/admin/download-excel", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM submissions ORDER BY submitted_at DESC");
    const rows = result.rows.map((s) => ({
      "Application ID": s.app_id,
      "First Name": s.first_name,
      "Last Name": s.last_name,
      "Email": s.email,
      "Phone": s.phone || "",
      "Domain": s.domain,
      "University / Institution": s.university || "",
      "LinkedIn Profile": s.linkedin || "",
      "Portfolio / GitHub": s.portfolio || "",
      "Message": s.message || "",
      "Resume File": s.resume_file || "",
      "Submitted At": new Date(s.submitted_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi" }),
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = [
      { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 26 }, { wch: 14 },
      { wch: 22 }, { wch: 26 }, { wch: 30 }, { wch: 30 }, { wch: 36 },
      { wch: 28 }, { wch: 20 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Submissions");

    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Disposition", "attachment; filename=Flycon_AI_Internship_Applications.xlsx");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.send(buffer);
  } catch (err) {
    console.error("Excel download error:", err);
    res.status(500).json({ error: "Failed to generate Excel file." });
  }
});

app.get("/admin/resume/:filename", requireAdmin, (req, res) => {
  const filename = req.params.filename;
  if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return res.status(400).send("Invalid filename.");
  }
  const filePath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send("File not found.");
  }
  res.download(filePath);
});

app.delete("/api/submissions/:id", requireAdmin, async (req, res) => {
  try {
    const appId = req.params.id;
    const result = await pool.query("SELECT resume_file FROM submissions WHERE app_id = $1", [appId]);

    if (result.rows.length > 0 && result.rows[0].resume_file) {
      const filePath = path.join(UPLOADS_DIR, result.rows[0].resume_file);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await pool.query("DELETE FROM submissions WHERE app_id = $1", [appId]);
    res.json({ success: true });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ error: "Failed to delete submission." });
  }
});

app.get("/admin", (req, res) => {
  if (req.session && req.session.isAdmin) {
    return res.redirect("/admin/dashboard.html");
  }
  return res.redirect("/admin/login.html");
});

// ================= ADMIN CHATBOT (GROQ) =================

app.post("/api/chat", requireAdmin, async (req, res) => {
  try {
    const { message, applicantId, history } = req.body;
    if (!message) return res.status(400).json({ error: "Message is required." });
    if (message.length > 500) return res.status(400).json({ error: "Message too long." });

    let context = "";

    if (applicantId) {
      const result = await pool.query("SELECT * FROM submissions WHERE app_id = $1", [applicantId]);
      if (result.rows.length > 0) {
        const s = result.rows[0];
        context = `\n\n--- APPLICANT PROFILE ---
Name: ${s.first_name} ${s.last_name}
Email: ${s.email}
Phone: ${s.phone || "Not provided"}
Domain Applied: ${s.domain}
University/Institution: ${s.university || "Not provided"}
LinkedIn: ${s.linkedin || "Not provided"}
Portfolio/GitHub: ${s.portfolio || "Not provided"}
Motivation Statement: ${s.message || "Not provided"}
Application Date: ${new Date(s.submitted_at).toLocaleDateString("en-GB")}
--- END PROFILE ---`;

        if (s.resume_file) {
          const resumePath = path.join(UPLOADS_DIR, s.resume_file);
          if (fs.existsSync(resumePath) && s.resume_file.toLowerCase().endsWith(".pdf")) {
            try {
              const pdfParse = require("pdf-parse");
              const pdfBuffer = fs.readFileSync(resumePath);
              const pdfData = await pdfParse(pdfBuffer);
              const resumeText = pdfData.text.substring(0, 5000).trim();
              if (resumeText) {
                context += `\n\n--- RESUME CONTENT ---\n${resumeText}\n--- END RESUME ---`;
              }
            } catch (e) {
              context += "\n\n[Resume PDF could not be parsed — file may be image-based]";
            }
          } else if (s.resume_file) {
            context += `\n\n[Resume uploaded: ${s.resume_original_name} — DOC/DOCX format, text extraction not available]`;
          }
        }
      }
    }

    const systemPrompt = `You are a senior HR evaluator and talent acquisition specialist for Flycon AI's Summer Internship Program. You assist the hiring admin in making data-driven decisions about intern candidates.

DOMAINS: UI/UX Designing, Frontend Development, Backend Development, Artificial Intelligence, Machine Learning.

YOUR EVALUATION FRAMEWORK:
1. **Technical Fit** (1-10): Skills alignment with the applied domain
2. **Academic Background** (1-10): University reputation, relevant coursework
3. **Portfolio Quality** (1-10): Projects, GitHub activity, design work
4. **Communication** (1-10): Motivation statement quality, LinkedIn presence
5. **Overall Recommendation**: Strong Yes / Yes / Maybe / No — with clear justification

GUIDELINES:
- Be direct, specific, and actionable in feedback
- Flag red flags clearly (gaps, mismatches, copy-paste statements)
- When suggesting interview questions, tailor them to the candidate's specific background
- When comparing candidates, create a structured comparison table
- Use markdown formatting: **bold** for emphasis, bullet lists, numbered steps
- Keep responses focused and professional — this is a hiring tool
- If no applicant is selected, help with general hiring strategy and best practices${context}`;

    const chatMessages = [{ role: "system", content: systemPrompt }];

    if (Array.isArray(history)) {
      const safeHistory = history.slice(-8);
      for (const msg of safeHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          chatMessages.push({ role: msg.role, content: String(msg.content).substring(0, 1000) });
        }
      }
    }

    chatMessages.push({ role: "user", content: message });

    const chatCompletion = await groq.chat.completions.create({
      messages: chatMessages,
      model: "llama-3.3-70b-versatile",
      temperature: 0.5,
      max_tokens: 2048,
      top_p: 0.9,
    });

    const reply = chatCompletion.choices[0]?.message?.content || "No response generated.";
    res.json({ reply });
  } catch (err) {
    console.error("Chat error:", err);
    const errorMsg = err.status === 429
      ? "Rate limit reached. Please wait a moment and try again."
      : "Failed to get AI response. Please try again.";
    res.status(500).json({ error: errorMsg });
  }
});

app.get("/api/submissions/summary", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT app_id, first_name, last_name, domain FROM submissions ORDER BY submitted_at DESC"
    );
    res.json(result.rows.map((r) => ({ id: r.app_id, name: `${r.first_name} ${r.last_name}`, domain: r.domain })));
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch summary." });
  }
});

// ---------- Multer error handler ----------
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err) {
    return res.status(400).json({ error: err.message });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`\n  Flycon AI Internship Form is running!`);
  console.log(`  ➜  Form:        http://localhost:${PORT}`);
  console.log(`  ➜  Admin Login: http://localhost:${PORT}/admin\n`);
});

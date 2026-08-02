import os
import json
import re
from flask import Flask, request, jsonify, render_template, session
import pdfplumber
import mysql.connector
from mysql.connector import Error
from dotenv import load_dotenv
from google import genai  

load_dotenv()

# ── Gemini config ──────────────────────────────────────────────────────────────
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY)  

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-secret-change-in-prod")

# ── MySQL config ───────────────────────────────────────────────────────────────
DB_CONFIG = {
    "host":     os.environ.get("DB_HOST",     "mysql-239e8c5c-sharifms669-bfe2.f.aivencloud.com"),
    "user":     os.environ.get("DB_USER",     "avnadmin"),
    "password": os.environ.get("DB_PASSWORD", ""),
    "database": os.environ.get("DB_NAME",     "defaultdb"),
}

UPLOAD_FOLDER = "/tmp"
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER, exist_ok=True)


# ── DB helpers ─────────────────────────────────────────────────────────────────
def get_db():
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        return conn
    except Error as e:
        print(f"[DB] Connection error: {e}")
        return None


def init_db():
    try:
        temp_config = {k: v for k, v in DB_CONFIG.items() if k != "database"}
        conn = mysql.connector.connect(**temp_config)
        cur = conn.cursor()
        cur.execute(f"CREATE DATABASE IF NOT EXISTS {DB_CONFIG['database']}")
        conn.commit()
        cur.close()
        conn.close()
        print(f"[DB] Database '{DB_CONFIG['database']}' ready.")
    except Error as e:
        print(f"[DB] Could not create database: {e}")

    conn = get_db()
    if not conn:
        return
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS scan_history (
            id            INT AUTO_INCREMENT PRIMARY KEY,
            session_id    VARCHAR(64),
            resume_name   VARCHAR(255),
            job_snippet   TEXT,
            match_score   INT,
            summary       TEXT,
            suggestions   TEXT,
            keywords      TEXT,
            created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    cur.close()
    conn.close()
    print("[DB] Table 'scan_history' ready.")


def save_scan(session_id, resume_name, job_snippet, score, summary, suggestions, keywords):
    conn = get_db()
    if not conn:
        return
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO scan_history
            (session_id, resume_name, job_snippet, match_score, summary, suggestions, keywords)
        VALUES (%s,%s,%s,%s,%s,%s,%s)
    """, (
        session_id, resume_name, job_snippet[:300],
        score, summary,
        json.dumps(suggestions),
        json.dumps(keywords),
    ))
    conn.commit()
    cur.close()
    conn.close()


def get_history(session_id):
    conn = get_db()
    if not conn:
        return []
    cur = conn.cursor(dictionary=True)
    cur.execute("""
        SELECT * FROM scan_history
        WHERE session_id = %s
        ORDER BY created_at DESC
        LIMIT 20
    """, (session_id,))
    rows = cur.fetchall()
    cur.close()
    conn.close()
    for r in rows:
        r["suggestions"] = json.loads(r["suggestions"] or "[]")
        r["keywords"]    = json.loads(r["keywords"]    or "[]")
        r["created_at"]  = r["created_at"].strftime("%b %d, %Y %H:%M")
    return rows


# ── PDF parsing ────────────────────────────────────────────────────────────────
def extract_text_from_pdf(path: str) -> str:
    text = ""
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            text += (page.extract_text() or "") + "\n"
    return text.strip()


# ── AI analysis ────────────────────────────────────────────────────────────────
SYSTEM_PROMPT = """You are an expert technical recruiter and career coach.
Analyse the provided resume against the job description and return ONLY valid JSON — no markdown fences.

JSON schema:
{
  "match_score": <integer 0-100>,
  "summary": "<2-3 sentence overall assessment>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "suggestions": ["<actionable tip 1>", "<actionable tip 2>", "<actionable tip 3>", "<actionable tip 4>"],
  "missing_keywords": ["<keyword1>", "<keyword2>", "..."],
  "present_keywords": ["<keyword1>", "<keyword2>", "..."]
}"""


def analyse_with_ai(resume_text: str, job_description: str) -> dict:
    prompt = f"""{SYSTEM_PROMPT}

## RESUME
{resume_text[:4000]}

## JOB DESCRIPTION
{job_description[:2000]}"""

    response = client.models.generate_content(
        model="gemini-2.5-flash-lite",
        contents=prompt
    )
    raw = response.text.strip()

    # Strip markdown fences if present
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)

    return json.loads(raw)


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    if "sid" not in session:
        session["sid"] = os.urandom(16).hex()
    return render_template("index.html")


@app.route("/api/analyse", methods=["POST"])
def analyse():
    if "sid" not in session:
        session["sid"] = os.urandom(16).hex()

    if "resume" not in request.files:
        return jsonify({"error": "No resume uploaded"}), 400

    file = request.files["resume"]
    jd   = request.form.get("job_description", "").strip()

    if not file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF resumes are supported"}), 400
    if not jd:
        return jsonify({"error": "Job description is required"}), 400

    # Save & parse PDF
    save_path = os.path.join(UPLOAD_FOLDER, f"{session['sid']}_{file.filename}")
    file.save(save_path)
    try:
        resume_text = extract_text_from_pdf(save_path)
    except Exception as e:
        return jsonify({"error": f"Could not read PDF: {e}"}), 500
    finally:
        if os.path.exists(save_path):
            os.remove(save_path)  # don't keep PII on disk

    if len(resume_text) < 50:
        return jsonify({"error": "Resume appears to be empty or image-based (not text-selectable PDF)"}), 400

    # AI analysis
    try:
        result = analyse_with_ai(resume_text, jd)
    except Exception as e:
        return jsonify({"error": f"AI analysis failed: {e}"}), 500

    # Persist to DB
    try:
        save_scan(
            session["sid"], file.filename, jd,
            result["match_score"], result["summary"],
            result.get("suggestions", []),
            result.get("present_keywords", []) + result.get("missing_keywords", []),
        )
    except Exception as e:
        print(f"[DB] Save error: {e}")  # non-fatal

    return jsonify(result)


@app.route("/api/history")
def history():
    if "sid" not in session:
        return jsonify([])
    return jsonify(get_history(session["sid"]))


if __name__ == "__main__":
    init_db()  
    app.run(debug=True)
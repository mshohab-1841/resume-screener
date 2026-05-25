# ResumeIQ — AI-Powered Resume Screener

A Flask web app that uses the OpenAI API to analyse how well a resume matches a
job description, returning a match score, strengths, suggestions, and keyword gaps.

---

## Tech Stack

| Layer       | Technology                  |
|-------------|-----------------------------|
| Backend     | Python 3.11 + Flask 3       |
| AI          | OpenAI API (GPT-4o mini)    |
| PDF Parsing | pdfplumber                  |
| Frontend    | HTML / CSS / Bootstrap 5    |
| Database    | MySQL 8                     |

---

## Quick Start

### 1. Clone & install dependencies

```bash
git clone <your-repo-url>
cd resume_screener
pip install -r requirements.txt
```

### 2. Set up MySQL

```bash
mysql -u root -p < db_setup.sql
```

### 3. Configure environment variables

Create a `.env` file (or export in your shell):

```
OPENAI_API_KEY=sk-...
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=yourpassword
DB_NAME=resume_screener
SECRET_KEY=change-me-in-production
```

### 4. Run the app

```bash
python app.py
```

Open `http://127.0.0.1:5000` in your browser.

---

## Project Structure

```
resume_screener/
├── app.py                  # Flask app — routes, DB helpers, AI call
├── requirements.txt
├── db_setup.sql            # One-time MySQL setup
├── templates/
│   └── index.html          # Single-page UI
└── static/
    ├── css/style.css
    └── js/app.js
```

---

## How It Works

1. User uploads a **PDF resume** → extracted with `pdfplumber`
2. User pastes a **job description**
3. Both are sent to **GPT-4o mini** with a structured prompt
4. AI returns JSON: `match_score`, `summary`, `strengths`, `suggestions`, `keywords`
5. Score + report rendered in the UI; result saved to **MySQL** for history

---

## Resume Bullet Points (copy-paste)

- Built an AI-powered web app that analyses resume–job description match using OpenAI GPT-4o mini
- Implemented PDF text extraction with pdfplumber; handled edge cases for scanned/image PDFs
- Designed a prompt-engineering pipeline returning structured JSON (score, suggestions, keyword gaps)
- Stored scan history in MySQL with per-session retrieval; secured file uploads (validate type, delete after parse)
- Built a responsive Bootstrap 5 + vanilla JS frontend with animated score ring and drag-and-drop upload

---

## Possible Extensions

- User login (Flask-Login + bcrypt)
- Export report as PDF
- Bulk screening (upload multiple resumes, rank against one JD)
- Deployment to Railway / Render / AWS EC2

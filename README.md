# SAVINT

**Free interactive quiz platform for schools.**

> **[English](README.md)** | **[Italiano](README.it.md)**

---

## Table of Contents

- [Description](#description)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [How it Works](#how-it-works)
- [Question Types](#question-types)
- [Main Commands](#main-commands)
- [Production Deploy](#production-deploy)
- [Publishing to savint.it](#publishing-to-savintit)
- [Admin User](#admin-user)
- [Google OAuth Setup](#google-oauth-setup)
- [License](#license)

---

## Description

SAVINT brings three tools for the classroom into one place: **live quizzes** that teachers project on the interactive whiteboard while students answer in real time from their phones, **maths exercises** with instant marking that are assigned to a class as homework, and **online tests** that are timed and marked automatically.

> SAVINT is and will always be **free for all schools**. New features will be added progressively to provide an ever-better experience for teachers and students.

## Features

- **9 question types**: multiple choice, true/false, open answer, ordering, matching, find the error, numeric estimation, image hotspot, code completion
- **Real-time live quizzes**: lobby with 6-digit PIN, countdown, animated leaderboard, final podium
- **Test mode (play solo)**: teachers can preview their quiz end-to-end as a single player before running it in class; results are not saved to stats
- **Confidence level**: students indicate how confident they are in their answer, with score bonus or penalty
- **Excel import**: create quizzes from Excel files, with downloadable template and AI support
- **Moodle import**: import quizzes from Moodle XML format (multichoice, truefalse, shortanswer, matching, numerical)
- **Exercises**: a catalogue of maths exercises with variable numbers (each student and each attempt gets different values), instant marking and a worked solution; includes 183 questions from the Italian INVALSI national tests (2011–2015, 2017)
- **Homework**: assign exercises to a class by topic (drawn at random), from a collection or hand-picked, with opening and due dates; see who completed them and how, exercise by exercise; printable on paper with solutions
- **Online tests**: timed tests with points per exercise, manual or scheduled start, optional formula sheet and calculator; same or different exercises per student, same or different numbers per student; scores can be adjusted before results are published
- **Accommodations**: per-student extra time, fewer exercises, calculator and formula sheet
- **Classes**: read from Google Workspace groups, or created by the teacher with a join code
- **Teacher dashboard**: create and edit quizzes, session history, advanced statistics
- **Statistics**: by session, quiz, student, topic, with interactive charts
- **Sharing**: share quizzes with colleagues with permissions (view/duplicate/edit)
- **Public library**: share quizzes publicly under Creative Commons 4.0 license for other teachers to play or duplicate
- **Export/Import**: .qlz format to share quizzes across schools, export results as CSV/PDF
- **Image upload**: upload images in questions or use external URLs
- **Custom emoticons**: custom avatars for students (just add PNGs to the `public/emoticons/` folder)
- **Authentication**: login with school Google Workspace
- **Students recognised from Google groups**: members of the student group or of a class group sign in as students, with no access to the editor or dashboard; classes are read from the groups
- **Multilingual**: Italian (default) and English, with automatic browser language detection and easy extensibility
- **Player reconnection**: players who switch apps or lose connection can automatically rejoin within 2 minutes
- **Session management**: teachers can rejoin active sessions and terminate them from the dashboard; sessions auto-expire after a configurable timeout (default 2 hours)
- **Time away from the page**: in live quizzes the session detail shows, per player and per question, how often and for how long a student left the quiz page while a question was open
- **Live view of who left the page**: while the quiz runs on the classroom screen, the teacher can open the session detail on a second computer and see, within a second, who is away from the quiz page right now (with a running timer), who left earlier and who has answered; this data never reaches the students or the projected screen
- **Fullscreen answers (optional)**: a switch in the lobby asks students to play in fullscreen; leaving fullscreen is reported like any other exit and the student gets a one-tap "Back to fullscreen" prompt (nothing is blocked or penalised); devices that cannot go fullscreen, such as iPhones, are flagged to the teacher
- **Remove disruptive players**: during the lobby, the teacher can kick a player from the session; the kicked nickname is blocked from rejoining that session
- **Content moderation**: report system, admin review panel, quiz suspension
- **Responsive**: optimized for interactive whiteboards (teacher) and phones (students)

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| UI | React 19, Tailwind CSS 4, shadcn/ui |
| Real-time | Socket.io 4 |
| Database | PostgreSQL 16 |
| ORM | Prisma 6 |
| Auth | NextAuth v5 (Google OAuth) |
| i18n | next-intl |
| Charts | Recharts |
| Test | Vitest + Playwright |

---

## Quick Start

### Prerequisites

- **Node.js 22+** (LTS)
- **PostgreSQL 16** (local or via Docker)
- **Google Cloud account** for OAuth

### Installation

```bash
git clone https://github.com/BaolCristian/savint.git
cd savint
npm install
```

### Configuration

```bash
cp .env.example .env
```

Edit `.env` with your values. Generate the NextAuth secret:

```bash
openssl rand -base64 32
```

### Database

```bash
# Create tables
npx prisma migrate dev

# (Optional) Load demo data
npx prisma db seed
```

The seed creates a demo teacher (`docente@scuola.it`) and a demo admin (`admin@scuola.it`) with sample quizzes covering all 9 question types.

### Start

```bash
npm run dev:custom
```

The server starts at **http://localhost:3000** with built-in Socket.io.

> **Note:** always use `dev:custom` instead of `dev`, because the custom server is required for Socket.io.

---

## How it Works

### Teacher

1. Log in with Google at `/login`
2. Create a quiz with the desired questions
3. (Optional) Click **Try** to play the quiz solo in test mode and verify it works as expected (no stats are recorded)
4. Click **Play** to start a live session
5. Project the screen on the whiteboard — students see the PIN
6. Start the quiz and manage the question flow
7. At the end: podium and detailed statistics

### Student

1. Open the site on your phone
2. Enter the 6-digit PIN shown on the whiteboard
3. Choose a nickname and an avatar
4. Answer questions before time runs out
5. Immediate feedback after each answer
6. Final leaderboard and podium

---

## Question Types

| Type | Description |
|------|-------------|
| Multiple choice | 2-6 options, one or more correct |
| True or false | Classic binary question |
| Open answer | Matched against accepted answers |
| Ordering | Reorder elements in the correct sequence |
| Matching | Connect left-right elements |
| Find the error | Find rows with errors in text or code |
| Numeric estimation | Enter a number, score based on proximity |
| Image hotspot | Tap the correct point on an image |
| Code completion | Complete the missing line (multiple choice or free text) |

---

## Main Commands

| Command | Description |
|---------|-------------|
| `npm run dev:custom` | Dev server with Socket.io |
| `npm run build` | Production build |
| `npm run start:custom` | Start in production |
| `npm run test:run` | Unit tests |
| `npm run test:e2e` | E2E tests |
| `npx prisma studio` | Database GUI |
| `npx prisma migrate dev` | Database migrations |
| `npx prisma db seed` | Load demo data |

---

## Production Deploy

### With Nginx (recommended)

SAVINT supports deployment under a subpath (e.g. `https://yourdomain.com/savint`) using Nginx as a reverse proxy.

```bash
cp .env.example .env
# Set .env with production values
npm install
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 start npm --name savint -- run start:custom
```

Configure Nginx with a `location /savint` block that proxies to the Node.js server. The `Upgrade` and `Connection "upgrade"` headers are required for Socket.io.

### Publishing to savint.it

When `SAVINT_HUB_URL`, `HUB_OAUTH_CLIENT_ID`, and `HUB_OAUTH_CLIENT_SECRET`
are configured, teachers see a "Publish to savint.it" button in the quiz
editor. The first click triggers an OAuth consent flow on the hub; once the
account is linked, subsequent publishes are one-click. Republishing the same
quiz increments the version on the hub. Linked accounts and revocation are
managed at `/account/hub-link`.

---

## Admin User

The seed creates a demo admin user with email `admin@scuola.it`. The admin has access to the **Admin** panel in the sidebar, where they can see all registered users, and each user's quiz and session counts.

To promote an existing user to admin in production:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'your-email@example.com';
```

Or via Prisma Studio:

```bash
npx prisma studio
```

| Role | Description |
|------|-------------|
| `TEACHER` | Default role. Creates quizzes, starts sessions, views own statistics |
| `ADMIN` | Everything a teacher can do + admin panel with user list and global statistics |

---

## Privacy and GDPR

SAVINT is designed with data minimization in mind:

- **Student data**: only nickname, optional email, and game responses are stored. No accounts are created for students.
- **Automatic deletion**: finished sessions and all associated answers are automatically deleted after a configurable retention period (default: **365 days**). This ensures compliance with GDPR data retention principles.
- **Manual deletion**: teachers can delete any of their own sessions at any time from the dashboard. Admins can delete any session.
- **Configuration**: set `SESSION_RETENTION_DAYS` in `.env` to customize the retention period (e.g. `180` for 6 months).

---

## Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a project and configure the OAuth consent screen
3. Create **OAuth 2.0 Client ID** credentials
   - Redirect URI (dev): `http://localhost:3000/api/auth/callback/google`
   - Redirect URI (prod with subpath): `https://yourdomain.com/savint/api/auth/callback/google`
4. Copy Client ID and Client Secret to your `.env` file

---

## License

SAVINT is released under the **AGPL-3.0** license. Free for school and educational use.

---

## A Note on Human-AI Collaboration

This project was built through a collaboration between **Cristian Virgili** and **Claude Code** (by Anthropic). From architecture to implementation, from bug fixing to UX design, every feature was developed through a continuous dialogue between human vision and AI capability.

SAVINT is a concrete example of what becomes possible when a teacher with a clear idea and an AI assistant work together: a complete, production-ready platform built in a fraction of the time it would have traditionally required, without compromising on quality.

I believe this kind of collaboration represents the future of software development — not AI replacing humans, but humans and AI building together what neither could achieve alone.

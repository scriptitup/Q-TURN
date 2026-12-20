# Fee Queue Manager

A queue management web app for college fee payment. Students join a queue from a shared link, get a queue number, and are offered a fee-counter time slot in order. They approve or decline the offer, and the queue updates automatically.

Built for **HackDay TIU** (MLH Hack Day, Techno India University, 20 December 2026).

- **Live link:** `<add after deploy>`
- **Repo:** `<add GitHub URL>`
- **Team:** `<add names>`

---

## Problem

**User:** students and the fee office of a college.

On fee days, students crowd the fee counter and wait in a physical line without knowing when their turn will come. The fee office has no simple way to call students in order or to handle people who don't turn up.

## Solution

1. The college shares one link for the fee queue.
2. A student signs in, joins, and gets a queue number in order of joining (1, 2, 3...).
3. On the fee day, the system notifies person 1 with their time slot.
4. Person 1 can:
   - **Approve:** a 10-minute slot is booked for them.
   - **Decline:** the offer moves to person 2, and so on down the queue.
5. If a student does not respond before the offer expires, the offer moves to the next person.
6. An FAQ assistant answers students' fee-process questions using only text written by the fee office.

## Features

**Student**
- Sign in, join the queue, see queue number and status
- Receive an offer notification, then approve or decline
- Ask the FAQ assistant about the fee process

**Admin (fee office)**
- Create and manage a queue
- View the queue list and offer status
- Write and edit the FAQ text the assistant answers from
- Start offers (a demo trigger is included so the "next day" step can be shown live)

**AI use:** the assistant answers only from the admin's FAQ text. If the answer is not in that text, it says it does not know and directs the student to the fee office. AI is not used for queue logic, offers, or bookings; these are plain code.

## Tech stack

| Layer | Tool |
|---|---|
| Frontend | HTML, CSS, JavaScript (no framework), hosted on Vercel |
| Backend API | Cloudflare Workers |
| Database | Cloudflare D1 |
| Scheduler | Cloudflare Cron Triggers (offer expiry and next-person handling) |
| Authentication | Supabase Auth |
| Notifications | Web Push (service worker, VAPID keys) |
| AI | Cloudflare Workers AI (FAQ assistant) |

### Libraries, APIs and tools used
`<list every library, framework and API here, for example the web-push library, the Supabase JS client, and any router used>`

### AI coding tools used
`<list any AI coding tools used, as required by the event rules>`

## How it works

```
Student browser (Vercel, HTML/CSS/JS)
   |  Supabase sign-in -> access token
   v
Cloudflare Worker (API)  --verifies token-->  allowed request
   |-- D1: queue entries, offers, slots, push subscriptions
   |-- Workers AI: FAQ assistant (answers from admin text only)
   |-- Web Push: sends offer notifications
   ^
Cron Trigger: checks for expired offers and moves to the next person
```

- Approve and decline are handled immediately when the student taps the button.
- Each offer's expiry time is stored in D1. The cron job compares it with the current time, so exact cron timing is not relied on.

## Queue states

`joined` -> `offered` -> `booked` (approved)
`offered` -> `declined` or `expired` -> next student is offered

## Project structure

`<fill in after the repo is created>`

## Setup

```
<fill in: how to run the frontend and the Worker locally, how to create the D1 database and tables, and how to set secrets>
```

Required secrets and environment variables (names only; never commit values):
`<fill in, for example the Supabase keys and VAPID keys>`

## Demo flow

1. Open the live link and sign in as a student.
2. Join the queue and allow notifications.
3. As admin, use the demo trigger to start offers.
4. Receive the offer, then approve or decline.
5. Watch the queue update and the next student get the offer.
6. Ask the FAQ assistant a fee-process question.

## Known limitations

`<fill in honestly after testing, for example: push on iPhone requires adding the page to the home screen; free-plan daily limits on Cloudflare; cron timing is approximate>`

## Built at

HackDay TIU, 12:00 to 4:00 PM, 20 December 2026. All project work was done during the event window.

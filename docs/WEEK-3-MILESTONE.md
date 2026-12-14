# Week 3 milestone verification

## Contracts and decisions

**Local date.** PostgreSQL reads `public.users.timezone`, accepting UTC or named IANA zones such as `America/Chicago`. Blank, missing and unrecognized values fall back to UTC. Each request converts the current instant to the profile's calendar date. Rollover happens on the next request, with no cron job or deletion. Chicago's 23-hour spring day, New York's 25-hour fall day and Tokyo midnight were tested. Changing zones can expose a different calendar day's assignments immediately. Returning to a previous date reuses its rows and rewards. Limits apply per local date, with no rolling 24-hour cap.

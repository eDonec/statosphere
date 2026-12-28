---
title: Schedules
order: 3
summary: Run a flow at set times.
---


A schedule is a cron expression of five fields, in UTC.

## Pick one

<widget name="schedule" cron="0 6 * * 1" />

Copy the expression into the flow:

```yaml
schedule: "0 6 * * 1"
```

## The fields

| Field | Values | Example |
| --- | --- | --- |
| Minute | 0 to 59 | `*/15` |
| Hour | 0 to 23 | `6` |
| Day of the month | 1 to 31 | `1,15` |
| Month | 1 to 12 | `*` |
| Day of the week | 0 (Sunday) to 6 | `1-5` |

## When a run takes too long

A run that is still going when the next one is due is not started twice. Weir skips the next one and says so in the log.

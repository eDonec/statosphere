---
title: Retries
order: 1
summary: How often Weir tries again, and how long it waits.
---


When a target refuses a record, Weir tries again. After the last retry the record is a [[dead letter]].

## How long it waits

The wait doubles with each try, up to a limit:

$$
wait = min(limit, base * 2^n)
$$

The whole time spent waiting for n tries is a sum:

$$
total = sum(k = 0, n - 1, base * 2^k)
$$

With a base of one second, five tries take 31 seconds.

## Set it

```yaml
retry:
  limit: 5
  base: 1s
  max: 60s
```

## Records that failed

```sh
weir letters orders
weir letters orders --retry
```

`<script>alert("Weir")</script>` in a record is text like any other: Weir never runs what it moves.

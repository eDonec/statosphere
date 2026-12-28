---
title: Upgrade from version 1
order: 4
summary: What to change in flows of version 1.
---


## Breaking changes

- `input` is now `source`, and `output` is `target`.
- A flow has one [[checkpoint]] for all of its targets.
- `retries: 5` is now `retry.limit`.

## Let Weir do it

```sh
weir upgrade flows/
```

```json title="weir.lock.json"
{ "version": 2, "flows": ["orders"], "strict": true }
```

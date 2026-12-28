---
title: Storage
order: 3
summary: How much space checkpoints and dead letters take.
---


Weir keeps what it has moved for as long as `keep` says.

## Work it out

<widget name="size" />

## Clean up

```sh
weir clean --older-than 30d
```

---
title: Weir
order: 1
summary: What Weir does, and where to start.
---


Weir moves data from one system to another and keeps going when one of them fails. You describe a [[flow]] in a file, and Weir runs it once, on a schedule, or for ever.

## Where to start

Install it as [Install](guide/install.md) says, then write [your first flow](guide/first-flow.md). Coming from version 1? Read [what changed](guide/upgrade.md#breaking-changes).

::: note
Weir runs on one machine. For several, see [Workers](operate/workers.md).
:::

## What it does not do

Weir changes the shape of records, not their meaning. Joins and sums belong in your database.

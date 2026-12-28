---
title: Your first flow
order: 2
summary: Copy a table to a file, and see what happens when it fails.
---


A [[flow]] has a source, any number of steps, and a target.

## Write it

```yaml title="flows/orders.yaml"
# Every order of the last day
name: orders
source:
  kind: postgres
  url: ${DATABASE_URL}
  query: "select * from orders where created > :checkpoint"
target:
  kind: file
  path: out/orders.json
retry:
  limit: 5
```

## Run it

```sh
weir run flows/orders.yaml
```

Weir writes a [[checkpoint]] after each batch. Stop it with Ctrl+C and start it again: it goes on where it was.

## Add a step

A step is a function that takes a record and gives back one, several or none:

```ts title="steps/euros.ts"
import type { Step } from "weir";

// Amounts are stored in cents.
export const euros: Step<{ cents: number }> = (order) => {
  if (order.cents < 0) return [];
  return [{ ...order, amount: `${order.cents / 100} EUR` }];
};
```

::: danger
A step runs again for the same record after a failure. Never send an email from one.
:::

What it does when a target is down is described in [Retries](../operate/retries.md#how-long-it-waits).

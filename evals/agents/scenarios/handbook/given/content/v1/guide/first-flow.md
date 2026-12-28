---
title: Your first flow
order: 2
summary: A flow with an input and an output.
---


## Write it

```yaml title="flows/orders.yaml"
name: orders
input: { kind: postgres }
output: { kind: file, path: out/orders.json }
retries: 5
```

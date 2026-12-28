---
title: Workers
order: 2
summary: Run steps on more than one core.
---


One worker reads and writes, the others run steps.

## How many

As a rule, as many as this:

$$
workers = (records * time) / 1000
$$

where `time` is what one record takes in milliseconds. More than the cores of the machine brings nothing.

## Slow targets

A slow target causes [[backpressure]]. Weir then reads less, and memory stays the same.

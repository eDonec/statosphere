# Glossary

## flow

A named list of steps that moves data from one source to one or more targets.

## checkpoint

The place in a source up to which everything has been written. After a failure a flow goes on from there.

## backpressure

What happens when a target is slower than its source: Weir reads less instead of keeping the rest in memory.

## dead letter

A record that could not be written after every retry. Weir keeps it in a file, with the reason.

---
title: Install
order: 1
summary: Install Weir on Linux, macOS or Windows.
---


Weir is one program without dependencies. It needs Node 22 for flows that hold code.

## With a package manager

```sh tab="npm"
# Adds Weir to this project
npm install --save-dev weir
```

```sh tab="pnpm"
pnpm add --save-dev weir
```

```sh tab="yarn"
yarn add --dev weir
```

Then run it:

```sh tab="npm"
npx weir --version
```

```sh tab="pnpm"
pnpm exec weir --version
```

```sh tab="yarn"
yarn weir --version
```

## Linux

Put the program in a folder of your `PATH`:

```sh
curl -fsSL https://weir.example/install.sh | sh
weir --version # 2.3.0
```

::: warning
The script needs `tar`. On Alpine, add it with `apk add tar` first.
:::

## Windows

Download the archive, unpack it, and add its folder to `Path`. Weir keeps its state in `%APPDATA%\Weir`.

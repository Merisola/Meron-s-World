# Meron's World

My personal portfolio — a small 3D world you can walk through, with a plain
version of the same story underneath.

![Meron's World preview](docs/preview.png)

## About

I'm Meron, a technical project manager in Addis Ababa. I connect teams in
Addis, Stockholm, and Rome: translating language, priorities, and technical
risk into shipped software. I started in biomedical engineering and learned to
build along the way.

I'm open to senior PM roles at international product companies.

## What's inside

- **A 3D portfolio** with five stations — about, work, skills, proof, and
  contact. Walk between them, or jump straight to a section.
- **A plain portfolio** for anyone who prefers reading, a smaller screen,
  reduced motion, or a slower connection.
- **Selected work**, including Birrwise (a budgeting app built around an
  Ethiopian pay cycle) and the Aspio delivery bridge.
- **A contact form** that reaches my inbox.

## Built with

- [Vite](https://vite.dev/) + TypeScript
- [Tailwind CSS](https://tailwindcss.com/)
- [Three.js](https://threejs.org/) for the 3D world
- [GSAP](https://gsap.com/) for motion
- [Playwright](https://playwright.dev/) for tests

The production build is one self-contained `dist/index.html`, with the CSS and
JavaScript inlined. There is no server to run and no asset folder to keep
together: the portfolio is a single file.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints.

## Build

```bash
npm run build
```

The finished portfolio is written to `dist/index.html`. Open it directly, or
host that one file anywhere that serves static files.

## Test

```bash
npm run test:e2e
```

## Content

All copy, projects, skills, proof, and contact details live in
`src/content.json`. Edit that file and rebuild.

## Contact

- Email: [meronsolomondana@gmail.com](mailto:meronsolomondana@gmail.com)

# Lexeme Website

Lexeme Website is the portal for Lexeme documentation, code examples, release notes, and downloads. It also lets users request Early Access and gives maintainers a dashboard for managing content, accounts, and builds.

## Explore the site

| Section | What you can do |
| --- | --- |
| `/` | Explore the landing page and its animated code terminal. |
| `/docs`, `/examples` | Search the documentation and browse syntax-highlighted examples. |
| `/changelog`, `/download` | Read release notes and find builds available to your account. |
| `/register`, `/login`, `/profile` | Create an account, verify your email, recover access, and manage your profile. |
| `/early-access` | Submit a request and track its status. |
| `/admin` | Review requests, manage users and releases, edit content, and inspect the audit log. |

## Run the website locally

Use Node.js 24 and npm. Fully configured accounts, documentation, and releases require PostgreSQL with the `lexeme` schema. Email verification and password recovery require an SMTP service or a local test inbox.

```powershell
cd web
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). See the [operations guide](OPERATIONS.md) for database migrations, email settings, the first administrator, and private storage for release files. The [environment template](web/.env.example) lists the available settings.

## Project structure

- [`web/`](web/) contains the Next.js application, page layouts, server actions, and download endpoint.
- [`database/`](database/) contains the PostgreSQL schema, migrations, and starter documentation data.
- The [Lexeme interpreter](https://github.com/egshH/Lexeme) is maintained in its own repository.

## Checks

From `web/`, run:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

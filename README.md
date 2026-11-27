# ProjectHub

#### A responsive project management web app inspired by Jira.

- **Client**: TypeScript, React, React Query, Mantine
- **Server**: TypeScript, Node, Express, MongoDB/Mongoose

## Demo

### [Live Demo](https://project--hub.vercel.app) 

- Click "Quick Demo" to skip login

![overview-dashboard](https://user-images.githubusercontent.com/91587325/221419343-1d11b7ae-88ac-463b-aef4-e9dcb128fb0b.png)
![project-dashboard](https://user-images.githubusercontent.com/91587325/221419423-bcc44726-8c12-45b5-a82b-7ee330cdfb6e.png)
![issue](https://user-images.githubusercontent.com/91587325/221420568-61bee96a-c47a-40a2-bb3d-dc77bb8d0464.gif)

## Features

- Project
  - Create/edit/delete an issue within a project (Task, Story, or Bug)
  - Drag and drop an issue within a column or between two columns to change its status
  - Filter issues by title or assigned user(s)
  - Search for issues across all projects
- User Account
  - Register, login and logout
  - Edit user profile
- Project Management
  - Create/edit/delete a project
- Admin Settings
  - Edit a member's role (Admin, Project Manager, or Member)
  
## What I learned

- Using React Query for data fetching and its features:
  - Infinite queries
  - Optimistic updates
  - Query invalidation from mutations
  - Updates from mutation responses
- Using a component library, Mantine to speed up development
- Add drag and drop using `react-beautiful-dnd`
- Create charts using Chart.js
- Basic user authentication with Passport.js and JWT
- Basic form validation with Zod
- Working with MongoDB & Mongoose

## Further Improvements

- Allow users to create/edit/delete a column
- Add drag and drop for columns
- Make all tables sortable
- Add end-to-end and integration tests

## Run Locally

- Clone repo

```bash
  git clone https://github.com/zachloh/project-management-app.git
```

- Client
  - env variable: REACT_APP_API_URL
  - ```
      cd project-management-app/client
      npm install
      npm start
    ```
- Server
  - env variables: PORT, MONGO_URI, ORIGIN, ACCESS_TOKEN_SECRET, TOKEN_EXPIRE_TIME, DEMO_PASSWORD
  - ```
      cd project-management-app/server
      npm install
      npm run dev
    ```

## Feature extensions

This fork adds the following on top of the original app:

- **Board:** custom columns (create, rename, safe delete), drag-and-drop column reordering, board and list views, due dates on cards.
- **Sortable tables:** issue tables sort by title, status (board order), priority, due date, created date and assignee; project and member tables are sortable and searchable.
- **Issue comments:** threaded comments in the issue details, with edit/delete permissions.
- **Notifications:** bell with unread count, dropdown and a full history page for assignments, status changes and comments.
- **Attachments:** upload, download and remove files on an issue (allowlisted types, size limit, server-side validation). Files are stored through a storage-provider abstraction (local disk by default; a cloud object store can be added as another provider).
- **Export / Jira import:** export a project's issues as CSV or JSON; import a Jira CSV export with field and status mapping, preview and validation.
- **Login hardening and password reset:** login rate limiting and a secure email-based password reset. Locally, emails are written to `server/.dev-mail/` (open the `.html` file to follow the link).
- **Team accounts:** admins invite people by name, email and role, optionally straight into projects, from Admin Settings. Invitees get a single-use, expiring link (`/invite`) and set their own password. No account exists until they accept. Admins can see each invitation's status (Pending, Expired, Accepted, Revoked) and can resend or revoke it. People who already registered can be added with "Add existing account". Notifications are in-app only. In development, the invite link is also shown to the admin; it is never returned in production.

See `server/.env.example` for all server settings. New optional client setting: `REACT_APP_MAX_UPLOAD_SIZE_MB` (should match the server's `MAX_UPLOAD_SIZE_MB`).

## Tests and CI

Tests never use your real database: the API integration and end-to-end tests start a temporary local `mongod` (MongoDB must be installed locally) or use `TEST_MONGO_URI` / `E2E_MONGO_URI`, which must point at a local database whose name contains `test`.

```bash
cd client && npm test                           # React component and unit tests
cd server && npm run test:unit                  # server unit tests
cd server && npm run test:integration           # API integration tests (temporary MongoDB)
cd server && npm run build && cd ../e2e && npm install && npx playwright install chromium && npm test   # end-to-end tests
```

GitHub Actions (`.github/workflows/ci.yml`) runs linting, type checks, all tests (with a MongoDB service container) and production builds on every push and pull request.

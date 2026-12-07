# ProjectHub – Project Management Application

ProjectHub is a web-based project management application designed to help teams organise projects, manage issues, track progress and collaborate in one place.

The application provides a Kanban-style board, project and member management, issue tracking, notifications and collaboration features. It extends an existing open-source project management application with additional functionality to improve team organisation and the overall user experience.

## Features

### 1. Project Management

- Create, edit and delete projects.
- Organise projects by category.
- Manage project members.
- View project progress and dashboards.

### 2. Issue Management

- Create, edit and delete tasks, stories and bugs.
- Assign issues to team members.
- Set issue priorities and due dates.
- Update issue status.
- Drag and drop issues between board columns.
- Search and filter issues across projects.

### 3. Custom Board Columns

- Create new board columns.
- Rename existing columns.
- Delete columns with safe issue relocation.
- Save board configuration in MongoDB.

### 4. Column Reordering

- Drag and drop columns horizontally.
- Save the preferred column order.
- Restore the saved order when reopening a project.

### 5. Sortable Tables

- Sort issues by priority, due date, status and other available fields.
- Sort project and member tables.
- Support ascending and descending sorting.
- Combine issue searching with sorting.

### 6. Team Collaboration

- Invite team members through email invitations.
- Allow invited members to activate their accounts.
- Manage member roles and permissions.
- Add comments to issues for team discussions.

### 7. Notifications

- Receive in-app notifications when assigned an issue.
- Receive notifications about issue comments.
- Get notified about relevant status changes.

### 8. File Attachments

- Upload attachments to issues.
- Validate file types and file sizes.
- Access files associated with an issue.

### 9. Import and Export

- Export issues in CSV and JSON formats.
- Import issues from Jira exports.

### 10. Authentication and Security

- User registration and login.
- User profile management.
- JWT-based authentication.
- Login attempt rate limiting.
- Password reset functionality.
- Role-based access for administrators, project managers and members.

### 11. Testing and Continuous Integration

- Automated client-side unit tests.
- API testing and integration checks.
- Automated build and test workflow through GitHub Actions.

## Technology Stack

| Area             | Technologies                    |
| ---------------- | ------------------------------- |
| Frontend         | React, TypeScript               |
| UI               | Mantine UI                      |
| State management | React Query                     |
| Drag and drop    | react-beautiful-dnd             |
| Backend          | Node.js, Express.js, TypeScript |
| Database         | MongoDB, Mongoose               |
| Authentication   | Passport.js, JWT                |
| Validation       | Zod                             |
| Testing          | Jest, React Testing Library     |
| CI/CD            | GitHub Actions                  |
| Version control  | Git, GitHub                     |

## Application Structure

```text
projecthub/
├── client/
│   ├── public/
│   └── src/
│       ├── api/
│       ├── features/
│       ├── components/
│       └── ...
│
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── middleware/
│   │   └── ...
│   ├── package.json
│   └── .env.example
│
├── README.md
└── .gitignore
```

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB Atlas account or a local MongoDB installation
- Git

### 1. Clone the repository

```bash
git clone https://github.com/dhruvdev-799/projecthub.git
cd projecthub
```

### 2. Install frontend dependencies

```bash
cd client
npm install
```

### 3. Install backend dependencies

Open another terminal:

```bash
cd server
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `server` directory using `.env.example` as a reference.

Configure the required MongoDB connection string, application port, frontend origin and authentication secrets.

Do not commit your actual `.env` file.

### 5. Start the backend

```bash
cd server
npm start
```

### 6. Start the frontend

In another terminal:

```bash
cd client
npm start
```

The frontend normally runs at:

```text
http://localhost:3000
```

The backend normally runs at:

```text
http://localhost:5001
```

Check the environment configuration if different ports are required.

## Screenshots

### Login

![Login](docs/screenshots/login.png)

### Overview Dashboard

![Dashboard](docs/screenshots/overview-dashboard.png)

### Kanban Board

![Kanban Board](docs/screenshots/kanban-board.png)

### Issue Details and Comments

![Issue Details](docs/screenshots/issue-details.png)

### Project Dashboard

![Project Dashboard](docs/screenshots/project-dashboard.png)

### Admin Settings

![Admin Settings](docs/screenshots/admin-settings.png)

### Notifications

![Notifications](docs/screenshots/notifications.png)

### Jira Import

![Jira Import](docs/screenshots/jira-import.png)

### Project Management

![Project Management](docs/screenshots/project-management.png)

## Database

ProjectHub uses MongoDB with Mongoose for storing application data, including:

- Users and team members
- Projects and board columns
- Issues and their statuses
- Issue comments
- Notifications
- File attachment information
- Team invitations

## Development

The application is developed using a client-server architecture. The React frontend communicates with the Express backend through API endpoints, while MongoDB stores the application data.

Changes are managed using Git, allowing team members to contribute through a shared GitHub repository.

## Original Project

This application was extended from the following open-source repository:

https://github.com/zachloh/project-management-app

The original project is credited as the starting point. Additional functionality and improvements have been developed as part of the ProjectHub project.

## Repository

https://github.com/dhruvdev-799/projecthub

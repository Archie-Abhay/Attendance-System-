# College Attendance Management System

A lightweight, efficient web application to replace physical attendance registers.

## Technology Stack
- **Frontend**: HTML, Tailwind CSS, Vanilla JS
- **Backend**: Node.js, Express.js
- **Database**: MySQL

## Prerequisites
- Node.js installed
- MySQL Server running

## Setup Instructions

1. **Install Dependencies**
   Navigate to the project folder and run:
   ```bash
   npm install
   ```

2. **Configure Database**
   Ensure your MySQL server is running. Create a `.env` file (one is provided) and modify `DB_USER` and `DB_PASSWORD` if necessary. Default is `root` with no password.

3. **Seed Database**
   Run the seed script to create the database, tables, and test users automatically:
   ```bash
   node seed.js
   ```

4. **Start Server**
   ```bash
   node server.js
   ```
   The application will be running at `http://localhost:3000`.

## Test Accounts
- **Student**: `alice@college.edu` | Password: `student123`
- **Faculty**: `charlie@college.edu` | Password: `faculty123`
- **HOD**: `dave@college.edu` | Password: `hod123`

## Features Implemented
- **MVC Architecture**: Code split into `controllers`, `config`, `middleware`, and `public` routes.
- **Mobile-first Faculty View**: The faculty dashboard has a "Mark All Present" toggle and large tappable checkbox elements.
- **Role-based Authentication**: JWT tokens are used to secure endpoints based on user roles (`student`, `faculty`, `hod`).
- **RESTful Endpoints**: Dedicated routes for dashboards, submitting attendance, and fetching class/student data.
- **24-hour Rule**: Faculty cannot submit or edit attendance older than 24 hours.
- **Parameterized Queries**: All database queries are protected against SQL injection using parameterized `mysql2` execute/query functions.

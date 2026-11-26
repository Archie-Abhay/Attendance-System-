# CampusX — Next-Generation Academic Governance & Attendance ERP

CampusX is a high-performance, enterprise-grade Academic Management System engineered to replace legacy paper attendance registers, fragmented marksheets, and disconnected institutional workflows with unified, real-time academic governance.

Built with an executive design system, strict role-based access control (RBAC), and automated compliance backups, CampusX delivers sub-50ms operational workflows for Students, Faculty, and Department Leadership (HOD).

---

## Key Highlights

- **Executive Design Standards**: Adheres strictly to a curated 4-color palette (`#000000`, `#1F150C`, `#412D15`, `#E1DCC9`), zero UI bloat, zero emojis, and seamless Dark/Light theme switching.
- **Role-Based Portals**: Dedicated, isolated workspaces for Students, Faculty, and Head of Department (HOD).
- **Academic Gate & Multi-Department Routing**: Institutional authentication gate (`RECB`) routing into departmental hubs (Information Technology active; Civil and Electrical preview ready).
- **Automated Parent Alert Engine**: Instant identification of attendance defaulters (< 75%) with one-click multi-channel dispatch generation.
- **Enterprise Disaster Recovery**: Built-in 1-click JSON backup export and automated startup snapshots stored under `/backups`.
- **Zero-Config Cloud Readiness**: Compatible with standard cloud MySQL databases (Railway, Render, Aiven, Supabase) via single `DATABASE_URL` or discrete parameters.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Presentation Layer (Tailwind & Vanilla JS)"]
        Landing["Institutional Gateway (/landing)"]
        Dept["Department Selector (/departments)"]
        Login["Unified Secure Login (/login)"]
        StudentPortal["Student Portal (/student)"]
        FacultyPortal["Faculty Portal (/faculty)"]
        HODPortal["HOD Command Center (/hod)"]
        ParentAlert["Parent Alert Engine (/parent-alert)"]
    end

    subgraph Server ["Application Server (Node.js & Express 5)"]
        AuthMiddleware["JWT RBAC Middleware"]
        AuthCtrl["Auth Controller"]
        StudentCtrl["Student Controller"]
        FacultyCtrl["Faculty Controller"]
        HODCtrl["HOD Controller"]
        AssignCtrl["Assignment Controller"]
        BackupCtrl["Backup & Recovery Engine"]
    end

    subgraph Database ["Persistence Layer (MySQL 8.0)"]
        DB[(CampusX Relational DB)]
    end

    Landing --> Dept --> Login
    Login --> AuthMiddleware
    AuthMiddleware --> StudentPortal & FacultyPortal & HODPortal & ParentAlert
    StudentPortal --> StudentCtrl
    FacultyPortal --> FacultyCtrl & AssignCtrl
    HODPortal --> HODCtrl & BackupCtrl
    StudentCtrl & FacultyCtrl & HODCtrl & AssignCtrl & BackupCtrl --> DB
```

---

## Core Features by Role

### 1. Institutional Gateway & Department Router
- Secure Institute Authentication code (`RECB` / `12345`).
- Academic branch selection: Information Technology (Live), Civil Engineering, and Electrical Engineering.

### 2. Student Portal
- **Attendance Overview**: Module cards with subtle elevation hover states displaying cumulative attendance, attended vs. held classes, and color-coded threshold status.
- **Class Register View**: Complete subject-wise historical daily attendance register.
- **Internal Marks Ledger**: Detailed breakdown of Class Test 1 (CT-1), Class Test 2 (CT-2), and Teacher Assessment (TA).
- **Assignment Hub**: View active assignments, submission deadlines, instructions, and file attachments.

### 3. Faculty Portal
- **Fast Attendance Marking**: Batch attendance logger with a one-click "Mark All Present" toggle and 24-hour retrospective locking.
- **Comprehensive Subject Register**: Dynamic matrix displaying student-by-date attendance columns, total attendance ratios, and real-time class averages.
- **Continuous Internal Evaluation (CIE)**: Dynamic grading interface supporting custom maximum scores for CT-1, CT-2, and TA.
- **Assignment Management**: Post assignments with deadlines and attachments; track student submission statuses (Pending / Submitted / Late).

### 4. HOD Command Center
- **Institutional Governance Analytics**: Aggregated class metrics, faculty assignment statuses, and department-wide average attendance.
- **Parent Alert Generator**: Automatically detects students falling below 75% statutory requirement; generates official draft SMS/WhatsApp alerts for parents.
- **1-Click System Backup**: Instant cryptographic-grade JSON export of all operational tables for compliance and archival.

---

## Test & Demo Credentials

Use these pre-configured credentials to evaluate the platform:

| Role | Email / ID | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Institute Gateway** | `RECB` | `12345` | Rajkiya Engineering College Bijnor Gate |
| **HOD** | `dave@college.edu` | `hod123` | Full department-wide analytics & backup access |
| **Faculty** | `charlie@college.edu` | `faculty123` | Class register, marks, and assignment distribution |
| **Faculty (Alternate)** | `vivek.jaiswal@college.edu` | `faculty123` | Faculty assignment testing |
| **Student** | `alice@college.edu` | `student123` | Roll No: `2407350130001` |
| **Student (Roll No)** | `2407350130010` | `student123` | Standard student account |

---

## Tech Stack

- **Runtime**: Node.js (v18.0.0 or higher)
- **Framework**: Express 5.x
- **Database**: MySQL 8.x (using connection pool with `mysql2/promise`)
- **Security**: JWT (`jsonwebtoken`), Password encryption with `bcrypt` (10 salt rounds)
- **Frontend**: HTML5, Vanilla JavaScript (Zero front-end framework bloat), Tailwind CSS
- **Styling**: Strict custom theme tokens with automated theme toggling (`public/js/theme.js`)

---

## Local Development Setup

### 1. Clone Repository
```bash
git clone https://github.com/Archie-Abhay/Attendance-System-.git
cd Attendance-System-
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env` file in the root directory (refer to `.env.example`):
```env
PORT=3000
JWT_SECRET=your_jwt_secret_key_here
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=attendance_db
DB_SSL=false
```

### 4. Initialize & Seed Database
Run the automated initialization script to create tables and seed 75 verified accounts, 6 courses, and 402 enrollments:
```bash
npm run seed
```

### 5. Start Application
```bash
npm start
```
Access the application at `http://localhost:3000`.

---

## Cloud Deployment Guide (Fast & Free)

Deploy CampusX online within 5 minutes for a live demonstration.

### Recommended Stack: Render (Web Service) + Aiven or Railway (Free MySQL)

#### Step 1: Create Free MySQL Database
You can use **Aiven for MySQL** (Free 5GB tier) or **Railway** (MySQL Addon):
1. Sign up at [Aiven.io](https://aiven.io) or [Railway.app](https://railway.app).
2. Create a free **MySQL** service.
3. Copy the **Service URI** (e.g., `mysql://avnadmin:xxxx@mysql-xyz.aivencloud.com:12345/defaultdb?ssl-mode=REQUIRED`) or host/user/password/port credentials.

#### Step 2: Zero-Config Auto-Seeding (or Manual Import)
CampusX has built-in zero-config database initialization. The moment your web service boots up on Render or Railway, it checks the database and automatically provisions all tables and populates all 75 accounts, 6 subjects, 402 enrollments, attendance records, and assignments!

Alternatively, you can manually seed with either:
```bash
# Option A: Seed via Node CLI
DATABASE_URL="your-cloud-mysql-connection-url" npm run seed

# Option B: Direct SQL import into your cloud database
mysql -u <user> -p<password> -h <host> -P <port> <database_name> < database_dump.sql
```

#### Step 3: Deploy Web Service to Render
1. Push your latest code to your GitHub repository.
2. Sign in to [Render.com](https://render.com) and click **New +** -> **Web Service**.
3. Connect your GitHub repository (`Attendance-System-`).
4. Set the following build and start commands:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. In the **Environment Variables** section, add:
   - `DATABASE_URL` = `your-cloud-mysql-connection-url`
   - `JWT_SECRET` = `campusx_secure_secret_production_2026`
   - `DB_SSL` = `true`
6. Click **Deploy Web Service**. Within 2 minutes, Render will provide a live URL (e.g., `https://campusx.onrender.com`).

---

## Directory Structure

```text
├── config/
│   └── db.js                 # Database connection pool (supports URI & SSL)
├── controllers/
│   ├── authController.js       # Login and password management
│   ├── studentController.js    # Student dashboard, register, marks
│   ├── facultyController.js    # Attendance marking, register, CIE marks
│   ├── hodController.js        # Governance analytics and reports
│   ├── assignmentController.js # Assignments and submission tracking
│   └── backupController.js     # Enterprise JSON backup & restore
├── middleware/
│   └── auth.js                 # Role-based JWT validation
├── public/
│   ├── css/style.css           # 4-color palette CSS design tokens
│   ├── js/
│   │   ├── theme.js            # Dark/Light mode engine
│   │   ├── login.js            # Auth handling
│   │   ├── student.js          # Student portal logic
│   │   ├── faculty.js          # Faculty portal & register matrix
│   │   ├── hod.js              # Governance & backup triggers
│   │   └── utils.js            # Shared UI helpers
│   ├── landing.html            # Public landing & institute gateway
│   ├── departments.html        # Department selection hub
│   ├── coming-soon.html        # Civil & Electrical branch preview
│   ├── index.html              # Role authentication page
│   ├── student.html            # Student dashboard
│   ├── faculty.html            # Faculty dashboard & register
│   ├── hod.html                # HOD Command Center
│   └── parent-alert.html       # Automated Parent Alert dispatch
├── scripts/
│   ├── init_db.js              # Automated schema & seed runner
│   └── seed_data.json          # Pre-packaged baseline data (75 users, 6 subjects)
├── backups/                    # Automated compliance snapshot storage
├── schema.sql                  # Canonical MySQL schema
├── server.js                   # Application entry point
├── package.json                # Project dependencies and lifecycle scripts
└── README.md                   # System documentation
```

---

## License

This project is licensed under the ISC License. Designed for higher education institutions seeking digital academic transformation.

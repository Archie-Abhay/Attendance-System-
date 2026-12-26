-- Database creation
CREATE DATABASE IF NOT EXISTS attendance_db;
USE attendance_db;

-- 1. Users Table (Handles all roles: students, faculty, hod)
CREATE TABLE IF NOT EXISTS Users (
    user_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student', 'faculty', 'hod') NOT NULL,
    roll_number VARCHAR(50) UNIQUE,
    department VARCHAR(50),
    class VARCHAR(50),
    semester VARCHAR(50),
    academic_year TINYINT NULL,
    must_change_password TINYINT(1) NOT NULL DEFAULT 0,
    token_version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_users_role_dept_roll (role, department, roll_number),
    INDEX idx_users_role_dept_year_roll (role, department, academic_year, roll_number),
    INDEX idx_users_roll (roll_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Subjects Table
CREATE TABLE IF NOT EXISTS Subjects (
    subject_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(50) NOT NULL UNIQUE,
    subject_name VARCHAR(255) NOT NULL,
    faculty_id BIGINT,
    department VARCHAR(50) NOT NULL DEFAULT 'IT',
    academic_year TINYINT NOT NULL DEFAULT 1,
    semester VARCHAR(20) DEFAULT NULL,
    max_ct1 DECIMAL(5,2) DEFAULT 30.00,
    max_ct2 DECIMAL(5,2) DEFAULT 30.00,
    max_ta DECIMAL(5,2) DEFAULT 10.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_subjects_dept (department),
    INDEX idx_subjects_dept_year (department, academic_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Faculty Subjects Mapping Table
CREATE TABLE IF NOT EXISTS faculty_subjects (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    faculty_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
    UNIQUE KEY uq_faculty_subject (faculty_id, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Student Enrollments Table
CREATE TABLE IF NOT EXISTS Enrollments (
    enrollment_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
    UNIQUE KEY uq_student_subject (student_id, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Attendance Records Table
CREATE TABLE IF NOT EXISTS Attendance_Records (
    record_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    date DATE NOT NULL,
    status ENUM('Present', 'Absent') NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
    UNIQUE KEY uq_attendance (student_id, subject_id, date),
    INDEX idx_att_subject_date_student (subject_id, date, student_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Internal Marks Table (CT1, CT2, TA)
CREATE TABLE IF NOT EXISTS Marks (
    mark_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    ct1 DECIMAL(5,2) DEFAULT NULL,
    ct2 DECIMAL(5,2) DEFAULT NULL,
    ta DECIMAL(5,2) DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
    UNIQUE KEY uq_student_subject_marks (student_id, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Assignments Table
CREATE TABLE IF NOT EXISTS Assignments (
    assignment_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    subject_id BIGINT NOT NULL,
    faculty_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    due_date DATETIME NOT NULL,
    file_url VARCHAR(500) DEFAULT NULL,
    file_name VARCHAR(255) DEFAULT NULL,
    status ENUM('active', 'closed') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (subject_id) REFERENCES Subjects(subject_id) ON DELETE CASCADE,
    FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    INDEX idx_asgn_status_due (status, due_date),
    INDEX idx_asgn_faculty_created (faculty_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. Assignment Submissions Tracking Table
CREATE TABLE IF NOT EXISTS Assignment_Submissions (
    submission_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assignment_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    status ENUM('Pending', 'Submitted', 'Late') DEFAULT 'Pending',
    submission_date DATETIME DEFAULT NULL,
    remarks VARCHAR(255) DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (assignment_id) REFERENCES Assignments(assignment_id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    UNIQUE KEY uq_assignment_student (assignment_id, student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. Student Personal Profiles Table
CREATE TABLE IF NOT EXISTS Student_Profiles (
    student_id BIGINT PRIMARY KEY,
    phone VARCHAR(20) DEFAULT NULL,
    parent_name VARCHAR(255) DEFAULT NULL,
    parent_phone VARCHAR(20) DEFAULT NULL,
    address VARCHAR(500) DEFAULT NULL,
    date_of_birth DATE DEFAULT NULL,
    blood_group VARCHAR(10) DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES Users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. Consent-Based Password Reset Requests Table
CREATE TABLE IF NOT EXISTS Password_Reset_Requests (
    request_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    department VARCHAR(50) NOT NULL DEFAULT 'IT',
    delivery_email VARCHAR(255) DEFAULT NULL,
    status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL DEFAULT NULL,
    resolved_by BIGINT NULL DEFAULT NULL,
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (resolved_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_pwd_req_dept_status (department, status, requested_at),
    INDEX idx_pwd_req_user_status (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. Student Recycle Bin Table (Soft-archive snapshots for accidental deletion recovery)
CREATE TABLE IF NOT EXISTS Deleted_Students_Bin (
    bin_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    original_student_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    roll_number VARCHAR(50) DEFAULT NULL,
    department VARCHAR(50) NOT NULL DEFAULT 'IT',
    academic_year TINYINT DEFAULT NULL,
    snapshot_json LONGTEXT NOT NULL,
    deleted_by BIGINT NULL DEFAULT NULL,
    deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (deleted_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_bin_dept_deleted (department, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. Bulk Entity Archive & Recovery Vault (Year / Faculty / Subject)
CREATE TABLE IF NOT EXISTS Deleted_Entities_Bin (
    bin_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    scope_type ENUM('year', 'faculty', 'subject') NOT NULL,
    scope_key VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    department VARCHAR(50) NOT NULL DEFAULT 'IT',
    summary_json TEXT NOT NULL,
    snapshot_json LONGTEXT NOT NULL,
    deleted_by BIGINT NULL DEFAULT NULL,
    deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (deleted_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_entity_bin_dept (department, scope_type, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

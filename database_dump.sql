-- CampusX Complete Database Dump
-- Generated for Instant Cloud Deployment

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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Subjects Table
CREATE TABLE IF NOT EXISTS Subjects (
    subject_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(50) NOT NULL UNIQUE,
    subject_name VARCHAR(255) NOT NULL,
    faculty_id BIGINT,
    max_ct1 DECIMAL(5,2) DEFAULT 30.00,
    max_ct2 DECIMAL(5,2) DEFAULT 30.00,
    max_ta DECIMAL(5,2) DEFAULT 10.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE SET NULL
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
    UNIQUE KEY uq_attendance (student_id, subject_id, date)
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
    FOREIGN KEY (faculty_id) REFERENCES Users(user_id) ON DELETE CASCADE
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


-- 1. Users
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (2, 'Charlie Faculty', 'charlie@college.edu', '$2b$10$7TMWUZ1Ji8hhJ7j3UzCRpOVfW2HQqBHZOuDGr2qpONdNur4Ar/uSW', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (3, 'Dave HOD', 'dave@college.edu', '$2b$10$m.XPBgJiuNJ/TtGx1lFHU.AXcoTXsvJQtzD8vn5vpUY1cvTlSksNS', 'hod', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (4, 'Ishan Bhardwaj (Faculty)', 'ishan.faculty@college.edu', '$2b$10$7TMWUZ1Ji8hhJ7j3UzCRpOVfW2HQqBHZOuDGr2qpONdNur4Ar/uSW', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (5, 'Ishan Bhardwaj (HOD)', 'ishan.bhardwaj@college.edu', '$2b$10$ggAnSqoHliMTVrCX8gAhl.vEmWo.z60Y9IT3TqCRx3YN1Vt41eEKe', 'hod', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (6, 'Vivek Jaiswal', 'vivek.jaiswal@college.edu', '$2b$10$VVoAfqe24GGAOldR1KiKHu9K99kXczheWP8UJbNq4T4CKQMaWuIjq', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (7, 'Nakul Chahal', 'nakul.chahal@college.edu', '$2b$10$VVoAfqe24GGAOldR1KiKHu9K99kXczheWP8UJbNq4T4CKQMaWuIjq', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (8, 'Pushp Maheshwari', 'pushp.maheshwari@college.edu', '$2b$10$VVoAfqe24GGAOldR1KiKHu9K99kXczheWP8UJbNq4T4CKQMaWuIjq', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (9, 'S. Sahzad', 's.sahzad@college.edu', '$2b$10$VVoAfqe24GGAOldR1KiKHu9K99kXczheWP8UJbNq4T4CKQMaWuIjq', 'faculty', NULL, NULL, NULL, NULL) ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (10, 'ABHAY KUMAR RATNAKAR', '2407350130001@college.edu', '$2b$10$IVd7FTRbPOzlBifs3qpTQOYTs1xte7hx6lzki5hMq1yGT2081fkOS', 'student', '2407350130001', 'IT', 'IT-3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (11, 'ABHAY SHUKLA', '2407350130002@college.edu', '$2b$10$uWNeotBJyIl7P89.XqTEYeccgPFDFK3ryn9c0sg5sZRN5fwhSlgqm', 'student', '2407350130002', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (12, 'ABHISHEK CHAURASIA', '2407350130003@college.edu', '$2b$10$IVd7FTRbPOzlBifs3qpTQOYTs1xte7hx6lzki5hMq1yGT2081fkOS', 'student', '2407350130003', 'IT', 'IT', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (13, 'ABHISHEK KUMAR', '2407350130004@college.edu', '$2b$10$IVd7FTRbPOzlBifs3qpTQOYTs1xte7hx6lzki5hMq1yGT2081fkOS', 'student', '2407350130004', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (14, 'ABHISHEK KUMAR', '2407350130005@college.edu', '$2b$10$IVd7FTRbPOzlBifs3qpTQOYTs1xte7hx6lzki5hMq1yGT2081fkOS', 'student', '2407350130005', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (15, 'ABHISHEK SAGAR', '2407350130006@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130006', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (16, 'ADARSH KUMAR', '2407350130007@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130007', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (17, 'ADARSH MISHRA', '2407350130008@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130008', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (18, 'ADARSH SINGH', '2407350130009@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130009', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (19, 'ADITYA', '2407350130010@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130010', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (20, 'ADITYA PANDEY', '2407350130011@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130011', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (21, 'AKARSH AGNIHOTRI', '2407350130012@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130012', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (22, 'AKASH PANKAJ', '2407350130013@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130013', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (23, 'AKHILENDRA TRIPATHI', '2407350130014@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130014', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (24, 'AMARTYA SEN', '2407350130015@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130015', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (25, 'ANKIT KUMAR', '2407350130016@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130016', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (26, 'ANMOL BHARTI', '2407350130017@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130017', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (27, 'ANSHIKA SINGH', '2407350130018@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130018', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (28, 'ANSHUL KUMAR', '2407350130019@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130019', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (29, 'ANUJ KUMAR SINGH', '2407350130020@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130020', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (30, 'ARNAV SINHA', '2407350130021@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130021', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (31, 'ARUN KUMAR SINGH', '2407350130022@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130022', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (32, 'ARVIND KUMAR', '2407350130023@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130023', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (33, 'AVIN UMAR', '2407350130024@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130024', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (34, 'AYUSH KUMAR PATEL', '2407350130025@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130025', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (35, 'AYUSH SINGH', '2407350130026@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130026', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (36, 'AYUSHI', '2407350130027@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130027', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (37, 'BHUVESH', '2407350130028@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130028', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (38, 'DEEPAK KUMAR', '2407350130029@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130029', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (39, 'DHANANJAY VERMA', '2407350130030@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130030', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (40, 'GOVIND KUMAR', '2407350130032@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130032', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (41, 'GYANMANI', '2407350130033@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130033', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (42, 'HARIVANSH', '2407350130034@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130034', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (43, 'HARSH GAUTAM', '2407350130035@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130035', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (44, 'HIMANSHU', '2407350130036@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130036', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (45, 'HIMANSHU KUMAR', '2407350130037@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130037', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (46, 'HIMANSHU SINGH', '2407350130038@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130038', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (47, 'KAPIL RAJPOOT', '2407350130039@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130039', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (48, 'KHUSHI SINGH', '2407350130040@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130040', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (49, 'KRISHAN SINGH (J&K)', '2407350130041@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130041', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (50, 'MAYANK KUMAR', '2407350130042@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130042', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (51, 'NIKHIL', '2407350130043@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130043', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (52, 'NIRBHAY PRATAP', '2407350130044@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130044', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (53, 'NITESH YADAV', '2407350130045@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130045', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (54, 'NITIN PUNDIR', '2407350130046@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130046', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (55, 'NIVEDITA YADAV', '2407350130047@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130047', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (56, 'NUTAN SINGH', '2407350130048@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130048', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (57, 'OM RAJ KUMAR PASWAN', '2407350130049@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130049', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (58, 'PRACHI SINGH', '2407350130050@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130050', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (59, 'PRAGYA ARYA', '2407350130051@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130051', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (60, 'PRINCE KUMAR DUBEY', '2407350130052@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130052', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (61, 'RACHIT KUMAR', '2407350130053@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130053', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (62, 'RAHUL SINGH', '2407350130054@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130054', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (63, 'RAJAN BABU', '2407350130055@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130055', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (64, 'SANJANA RAJPUT', '2407350130057@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130057', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (65, 'SATYAM MISHRA', '2407350130058@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130058', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (66, 'SHIVAM', '2407350130059@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130059', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (67, 'SIMRAN SHARMA', '2407350130061@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130061', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (68, 'SONU PAL', '2407350130062@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130062', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (69, 'SUJAN GHORUI', '2407350130063@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130063', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (70, 'SUPRIYA MAURYA', '2407350130064@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130064', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (71, 'SURYANSH YADAV', '2407350130065@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130065', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (72, 'TEEKAM SINGH', '2407350130066@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130066', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (73, 'VARNIKA CHAUDHARY', '2407350130067@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130067', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (74, 'VIBHAV SIDDHANT', '2407350130068@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130068', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (75, 'VILAKSHAN', '2407350130069@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130069', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO Users (user_id, name, email, password_hash, role, roll_number, department, class, semester) VALUES (76, 'VIPIN KATARIYA', '2407350130070@college.edu', '$2b$10$bGwSax/7m21VaOrUpHk2VejRY3HG.DwPXXY.2TUkn/COcNa9xuDQi', 'student', '2407350130070', 'IT', 'IT -3', '5th Sem') ON DUPLICATE KEY UPDATE name=VALUES(name);

-- 2. Subjects
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (1, 'BCS501', 'Database Management System', 6, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (2, 'BCS056', 'Application of Soft Computing', 4, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (3, 'BCS502', 'Web Technology', 7, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (4, 'BCS503', 'Design and Analysis of Algorithm', 8, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (5, 'BIT052', 'Compiler Design', 6, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);
INSERT INTO Subjects (subject_id, course_code, subject_name, faculty_id, max_ct1, max_ct2, max_ta) VALUES (6, 'BNC501', 'Constitution of India', 9, '30.00', '30.00', '10.00') ON DUPLICATE KEY UPDATE subject_name=VALUES(subject_name);

-- 3. Faculty Subjects Mapping
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (2, 4, 2);
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (3, 6, 1);
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (4, 6, 5);
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (5, 7, 3);
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (6, 8, 4);
INSERT IGNORE INTO faculty_subjects (id, faculty_id, subject_id) VALUES (7, 9, 6);

-- 4. Enrollments
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (3, 10, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (4, 10, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (5, 10, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (6, 10, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (7, 10, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (8, 10, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (9, 11, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (10, 11, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (11, 11, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (12, 11, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (13, 11, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (14, 11, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (15, 12, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (16, 12, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (17, 12, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (18, 12, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (19, 12, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (20, 12, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (21, 13, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (22, 13, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (23, 13, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (24, 13, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (25, 13, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (26, 13, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (27, 14, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (28, 14, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (29, 14, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (30, 14, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (31, 14, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (32, 14, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (33, 15, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (34, 15, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (35, 15, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (36, 15, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (37, 15, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (38, 15, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (39, 16, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (40, 16, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (41, 16, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (42, 16, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (43, 16, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (44, 16, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (45, 17, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (46, 17, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (47, 17, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (48, 17, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (49, 17, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (50, 17, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (51, 18, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (52, 18, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (53, 18, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (54, 18, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (55, 18, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (56, 18, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (57, 19, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (58, 19, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (59, 19, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (60, 19, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (61, 19, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (62, 19, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (63, 20, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (64, 20, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (65, 20, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (66, 20, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (67, 20, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (68, 20, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (69, 21, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (70, 21, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (71, 21, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (72, 21, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (73, 21, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (74, 21, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (75, 22, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (76, 22, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (77, 22, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (78, 22, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (79, 22, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (80, 22, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (81, 23, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (82, 23, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (83, 23, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (84, 23, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (85, 23, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (86, 23, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (87, 24, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (88, 24, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (89, 24, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (90, 24, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (91, 24, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (92, 24, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (93, 25, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (94, 25, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (95, 25, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (96, 25, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (97, 25, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (98, 25, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (99, 26, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (100, 26, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (101, 26, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (102, 26, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (103, 26, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (104, 26, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (105, 27, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (106, 27, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (107, 27, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (108, 27, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (109, 27, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (110, 27, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (111, 28, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (112, 28, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (113, 28, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (114, 28, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (115, 28, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (116, 28, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (117, 29, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (118, 29, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (119, 29, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (120, 29, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (121, 29, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (122, 29, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (123, 30, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (124, 30, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (125, 30, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (126, 30, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (127, 30, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (128, 30, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (129, 31, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (130, 31, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (131, 31, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (132, 31, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (133, 31, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (134, 31, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (135, 32, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (136, 32, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (137, 32, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (138, 32, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (139, 32, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (140, 32, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (141, 33, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (142, 33, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (143, 33, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (144, 33, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (145, 33, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (146, 33, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (147, 34, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (148, 34, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (149, 34, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (150, 34, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (151, 34, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (152, 34, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (153, 35, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (154, 35, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (155, 35, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (156, 35, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (157, 35, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (158, 35, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (159, 36, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (160, 36, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (161, 36, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (162, 36, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (163, 36, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (164, 36, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (165, 37, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (166, 37, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (167, 37, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (168, 37, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (169, 37, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (170, 37, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (171, 38, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (172, 38, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (173, 38, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (174, 38, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (175, 38, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (176, 38, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (177, 39, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (178, 39, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (179, 39, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (180, 39, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (181, 39, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (182, 39, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (183, 40, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (184, 40, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (185, 40, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (186, 40, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (187, 40, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (188, 40, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (189, 41, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (190, 41, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (191, 41, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (192, 41, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (193, 41, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (194, 41, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (195, 42, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (196, 42, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (197, 42, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (198, 42, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (199, 42, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (200, 42, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (201, 43, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (202, 43, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (203, 43, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (204, 43, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (205, 43, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (206, 43, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (207, 44, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (208, 44, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (209, 44, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (210, 44, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (211, 44, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (212, 44, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (213, 45, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (214, 45, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (215, 45, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (216, 45, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (217, 45, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (218, 45, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (219, 46, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (220, 46, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (221, 46, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (222, 46, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (223, 46, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (224, 46, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (225, 47, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (226, 47, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (227, 47, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (228, 47, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (229, 47, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (230, 47, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (231, 48, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (232, 48, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (233, 48, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (234, 48, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (235, 48, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (236, 48, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (237, 49, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (238, 49, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (239, 49, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (240, 49, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (241, 49, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (242, 49, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (243, 50, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (244, 50, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (245, 50, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (246, 50, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (247, 50, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (248, 50, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (249, 51, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (250, 51, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (251, 51, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (252, 51, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (253, 51, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (254, 51, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (255, 52, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (256, 52, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (257, 52, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (258, 52, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (259, 52, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (260, 52, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (261, 53, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (262, 53, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (263, 53, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (264, 53, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (265, 53, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (266, 53, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (267, 54, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (268, 54, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (269, 54, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (270, 54, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (271, 54, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (272, 54, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (273, 55, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (274, 55, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (275, 55, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (276, 55, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (277, 55, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (278, 55, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (279, 56, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (280, 56, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (281, 56, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (282, 56, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (283, 56, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (284, 56, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (285, 57, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (286, 57, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (287, 57, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (288, 57, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (289, 57, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (290, 57, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (291, 58, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (292, 58, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (293, 58, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (294, 58, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (295, 58, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (296, 58, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (297, 59, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (298, 59, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (299, 59, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (300, 59, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (301, 59, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (302, 59, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (303, 60, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (304, 60, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (305, 60, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (306, 60, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (307, 60, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (308, 60, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (309, 61, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (310, 61, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (311, 61, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (312, 61, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (313, 61, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (314, 61, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (315, 62, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (316, 62, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (317, 62, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (318, 62, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (319, 62, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (320, 62, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (321, 63, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (322, 63, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (323, 63, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (324, 63, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (325, 63, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (326, 63, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (327, 64, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (328, 64, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (329, 64, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (330, 64, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (331, 64, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (332, 64, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (333, 65, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (334, 65, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (335, 65, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (336, 65, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (337, 65, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (338, 65, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (339, 66, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (340, 66, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (341, 66, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (342, 66, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (343, 66, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (344, 66, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (345, 67, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (346, 67, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (347, 67, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (348, 67, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (349, 67, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (350, 67, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (351, 68, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (352, 68, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (353, 68, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (354, 68, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (355, 68, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (356, 68, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (357, 69, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (358, 69, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (359, 69, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (360, 69, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (361, 69, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (362, 69, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (363, 70, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (364, 70, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (365, 70, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (366, 70, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (367, 70, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (368, 70, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (369, 71, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (370, 71, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (371, 71, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (372, 71, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (373, 71, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (374, 71, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (375, 72, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (376, 72, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (377, 72, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (378, 72, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (379, 72, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (380, 72, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (381, 73, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (382, 73, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (383, 73, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (384, 73, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (385, 73, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (386, 73, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (387, 74, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (388, 74, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (389, 74, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (390, 74, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (391, 74, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (392, 74, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (393, 75, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (394, 75, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (395, 75, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (396, 75, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (397, 75, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (398, 75, 6);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (399, 76, 1);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (400, 76, 2);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (401, 76, 5);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (402, 76, 3);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (403, 76, 4);
INSERT IGNORE INTO Enrollments (enrollment_id, student_id, subject_id) VALUES (404, 76, 6);

-- 5. Attendance Records
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (1, 10, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (2, 11, 1, '2026-11-26', 'Absent');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (3, 12, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (4, 13, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (5, 14, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (6, 15, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (7, 16, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (8, 17, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (9, 18, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (10, 19, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (11, 20, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (12, 21, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (13, 22, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (14, 23, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (15, 24, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (16, 25, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (17, 26, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (18, 27, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (19, 28, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (20, 29, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (21, 30, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (22, 31, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (23, 32, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (24, 33, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (25, 34, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (26, 35, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (27, 36, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (28, 37, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (29, 38, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (30, 39, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (31, 40, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (32, 41, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (33, 42, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (34, 43, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (35, 44, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (36, 45, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (37, 46, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (38, 47, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (39, 48, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (40, 49, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (41, 50, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (42, 51, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (43, 52, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (44, 53, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (45, 54, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (46, 55, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (47, 56, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (48, 57, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (49, 58, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (50, 59, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (51, 60, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (52, 61, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (53, 62, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (54, 63, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (55, 64, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (56, 65, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (57, 66, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (58, 67, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (59, 68, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (60, 69, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (61, 70, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (62, 71, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (63, 72, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (64, 73, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (65, 74, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (66, 75, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (67, 76, 1, '2026-11-26', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (68, 10, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (69, 11, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (70, 12, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (71, 13, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (72, 14, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (73, 15, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (74, 16, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (75, 17, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (76, 18, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (77, 19, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (78, 20, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (79, 21, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (80, 22, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (81, 23, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (82, 24, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (83, 25, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (84, 26, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (85, 27, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (86, 28, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (87, 29, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (88, 30, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (89, 31, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (90, 32, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (91, 33, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (92, 34, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (93, 35, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (94, 36, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (95, 37, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (96, 38, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (97, 39, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (98, 40, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (99, 41, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (100, 42, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (101, 43, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (102, 44, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (103, 45, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (104, 46, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (105, 47, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (106, 48, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (107, 49, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (108, 50, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (109, 51, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (110, 52, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (111, 53, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (112, 54, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (113, 55, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (114, 56, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (115, 57, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (116, 58, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (117, 59, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (118, 60, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (119, 61, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (120, 62, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (121, 63, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (122, 64, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (123, 65, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (124, 66, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (125, 67, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (126, 68, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (127, 69, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (128, 70, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (129, 71, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (130, 72, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (131, 73, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (132, 74, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (133, 75, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (134, 76, 1, '2026-11-25', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (135, 10, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (136, 11, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (137, 12, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (138, 13, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (139, 14, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (140, 15, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (141, 16, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (142, 17, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (143, 18, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (144, 19, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (145, 20, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (146, 21, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (147, 22, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (148, 23, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (149, 24, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (150, 25, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (151, 26, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (152, 27, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (153, 28, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (154, 29, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (155, 30, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (156, 31, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (157, 32, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (158, 33, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (159, 34, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (160, 35, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (161, 36, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (162, 37, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (163, 38, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (164, 39, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (165, 40, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (166, 41, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (167, 42, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (168, 43, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (169, 44, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (170, 45, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (171, 46, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (172, 47, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (173, 48, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (174, 49, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (175, 50, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (176, 51, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (177, 52, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (178, 53, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (179, 54, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (180, 55, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (181, 56, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (182, 57, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (183, 58, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (184, 59, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (185, 60, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (186, 61, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (187, 62, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (188, 63, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (189, 64, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (190, 65, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (191, 66, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (192, 67, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (193, 68, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (194, 69, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (195, 70, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (196, 71, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (197, 72, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (198, 73, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (199, 74, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (200, 75, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (201, 76, 1, '2026-11-24', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (202, 10, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (203, 11, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (204, 12, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (205, 13, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (206, 14, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (207, 15, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (208, 16, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (209, 17, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (210, 18, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (211, 19, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (212, 20, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (213, 21, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (214, 22, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (215, 23, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (216, 24, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (217, 25, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (218, 26, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (219, 27, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (220, 28, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (221, 29, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (222, 30, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (223, 31, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (224, 32, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (225, 33, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (226, 34, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (227, 35, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (228, 36, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (229, 37, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (230, 38, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (231, 39, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (232, 40, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (233, 41, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (234, 42, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (235, 43, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (236, 44, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (237, 45, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (238, 46, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (239, 47, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (240, 48, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (241, 49, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (242, 50, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (243, 51, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (244, 52, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (245, 53, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (246, 54, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (247, 55, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (248, 56, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (249, 57, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (250, 58, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (251, 59, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (252, 60, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (253, 61, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (254, 62, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (255, 63, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (256, 64, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (257, 65, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (258, 66, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (259, 67, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (260, 68, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (261, 69, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (262, 70, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (263, 71, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (264, 72, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (265, 73, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (266, 74, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (267, 75, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (268, 76, 1, '2026-11-27', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (269, 10, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (270, 11, 1, '2026-11-22', 'Absent');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (271, 12, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (272, 13, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (273, 14, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (274, 15, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (275, 16, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (276, 17, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (277, 18, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (278, 19, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (279, 20, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (280, 21, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (281, 22, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (282, 23, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (283, 24, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (284, 25, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (285, 26, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (286, 27, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (287, 28, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (288, 29, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (289, 30, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (290, 31, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (291, 32, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (292, 33, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (293, 34, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (294, 35, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (295, 36, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (296, 37, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (297, 38, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (298, 39, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (299, 40, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (300, 41, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (301, 42, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (302, 43, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (303, 44, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (304, 45, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (305, 46, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (306, 47, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (307, 48, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (308, 49, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (309, 50, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (310, 51, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (311, 52, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (312, 53, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (313, 54, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (314, 55, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (315, 56, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (316, 57, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (317, 58, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (318, 59, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (319, 60, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (320, 61, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (321, 62, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (322, 63, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (323, 64, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (324, 65, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (325, 66, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (326, 67, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (327, 68, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (328, 69, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (329, 70, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (330, 71, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (331, 72, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (332, 73, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (333, 74, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (334, 75, 1, '2026-11-22', 'Present');
INSERT IGNORE INTO Attendance_Records (record_id, student_id, subject_id, date, status) VALUES (335, 76, 1, '2026-11-22', 'Present');

-- 6. Assignments
INSERT INTO Assignments (assignment_id, subject_id, faculty_id, title, description, due_date, file_url, file_name, status) VALUES (1, 1, 6, 'abc', '', '2026-12-03 18:29:00', '/uploads/assignments/assignment_1795716551922_812.pdf', 'Defaulter_Notice_BCS501.pdf', 'active') ON DUPLICATE KEY UPDATE title=VALUES(title);

-- 7. Assignment Submissions
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (1, 1, 10, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (2, 1, 11, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (3, 1, 12, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (4, 1, 13, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (5, 1, 14, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (6, 1, 15, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (7, 1, 16, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (8, 1, 17, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (9, 1, 18, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (10, 1, 19, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (11, 1, 20, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (12, 1, 21, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (13, 1, 22, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (14, 1, 23, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (15, 1, 24, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (16, 1, 25, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (17, 1, 26, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (18, 1, 27, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (19, 1, 28, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (20, 1, 29, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (21, 1, 30, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (22, 1, 31, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (23, 1, 32, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (24, 1, 33, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (25, 1, 34, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (26, 1, 35, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (27, 1, 36, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (28, 1, 37, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (29, 1, 38, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (30, 1, 39, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (31, 1, 40, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (32, 1, 41, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (33, 1, 42, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (34, 1, 43, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (35, 1, 44, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (36, 1, 45, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (37, 1, 46, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (38, 1, 47, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (39, 1, 48, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (40, 1, 49, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (41, 1, 50, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (42, 1, 51, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (43, 1, 52, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (44, 1, 53, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (45, 1, 54, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (46, 1, 55, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (47, 1, 56, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (48, 1, 57, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (49, 1, 58, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (50, 1, 59, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (51, 1, 60, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (52, 1, 61, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (53, 1, 62, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (54, 1, 63, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (55, 1, 64, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (56, 1, 65, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (57, 1, 66, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (58, 1, 67, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (59, 1, 68, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (60, 1, 69, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (61, 1, 70, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (62, 1, 71, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (63, 1, 72, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (64, 1, 73, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (65, 1, 74, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (66, 1, 75, 'Pending');
INSERT IGNORE INTO Assignment_Submissions (submission_id, assignment_id, student_id, status) VALUES (67, 1, 76, 'Pending');


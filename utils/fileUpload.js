const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_TYPES = {
    '.pdf': {
        mime: 'application/pdf',
        verify: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-'
    },
    '.png': {
        mime: 'image/png',
        verify: (buf) =>
            buf.length >= 8 &&
            buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
            buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    },
    '.jpg': {
        mime: 'image/jpeg',
        verify: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    },
    '.jpeg': {
        mime: 'image/jpeg',
        verify: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    },
    '.docx': {
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        verify: (buf) =>
            buf.length >= 4 &&
            buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
    }
};

const uploadDir = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(__dirname, '..', 'uploads', 'assignments');

const legacyUploadDir = path.join(__dirname, '..', 'public', 'uploads', 'assignments');

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

function sanitizeDisplayFileName(rawName) {
    const base = path.basename(String(rawName || 'assignment.pdf'));
    return base.replace(/[^\w.\- ()]/g, '_').slice(0, 255) || 'assignment.pdf';
}

async function saveBase64AssignmentFile(fileName, fileData) {
    const ext = path.extname(String(fileName || '')).toLowerCase();
    const typeConfig = ALLOWED_TYPES[ext];
    if (!typeConfig) {
        const err = new Error('Invalid file type. Allowed formats: PDF, PNG, JPG, JPEG, DOCX.');
        err.statusCode = 400;
        throw err;
    }

    const base64Clean = String(fileData).includes(';base64,')
        ? String(fileData).split(';base64,')[1]
        : String(fileData);

    if (!base64Clean || !/^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
        const err = new Error('Invalid base64 file payload.');
        err.statusCode = 400;
        throw err;
    }

    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0) {
        const err = new Error('Uploaded file is empty.');
        err.statusCode = 400;
        throw err;
    }
    if (buffer.length > MAX_FILE_SIZE_BYTES) {
        const err = new Error('File exceeds maximum allowed size of 5 MB.');
        err.statusCode = 400;
        throw err;
    }
    if (!typeConfig.verify(buffer)) {
        const err = new Error(`File content does not match the ${ext} file signature.`);
        err.statusCode = 400;
        throw err;
    }

    const safeName = `assignment_${Date.now()}_${crypto.randomUUID()}${ext}`;
    const targetPath = path.join(uploadDir, safeName);
    await fs.promises.writeFile(targetPath, buffer);

    return {
        fileUrl: `/uploads/assignments/${safeName}`,
        savedFileName: sanitizeDisplayFileName(fileName)
    };
}

function resolveSafeDownload(filename) {
    if (!filename || !/^[A-Za-z0-9._-]+$/.test(filename)) {
        return null;
    }
    const ext = path.extname(filename).toLowerCase();
    const typeConfig = ALLOWED_TYPES[ext];
    if (!typeConfig) {
        return null;
    }

    for (const dir of [uploadDir, legacyUploadDir]) {
        const candidate = path.resolve(dir, filename);
        if (candidate.startsWith(path.resolve(dir) + path.sep) && fs.existsSync(candidate)) {
            return { filePath: candidate, mime: typeConfig.mime, filename };
        }
    }
    return null;
}

module.exports = {
    uploadDir,
    saveBase64AssignmentFile,
    resolveSafeDownload
};

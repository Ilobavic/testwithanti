import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { authenticate, requireWorkspaceMember } from '../middleware/auth.js';
import { ROLE_HIERARCHY } from '../../../shared/constants.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(authenticate, requireWorkspaceMember);

if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg',
  '.pdf', '.txt', '.md', '.csv', '.json', '.xml',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip',
]);

const ALLOWED_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf', 'text/plain', 'text/markdown', 'text/csv', 'application/json',
  'application/xml', 'text/xml',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip', 'application/x-zip-compressed',
  'application/octet-stream', // fallback when browser omits specific mime for valid extension
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.maxFileSizeBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      const err = new Error(
        `Unsupported file type (${ext || file.mimetype}). Allowed: images, PDF, text/CSV/JSON, Office docs, ZIP.`
      );
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

router.get('/', async (req, res, next) => {
  try {
    const { projectId, search = '' } = req.query;
    const where = { workspaceId: req.workspaceId };
    if (projectId && projectId !== 'ALL') {
      where.projectId = projectId === 'GENERAL' ? null : projectId;
    }
    if (search.trim()) {
      where.originalName = { contains: search.trim() };
    }

    const files = await prisma.uploadedFile.findMany({
      where,
      include: {
        project: { select: { id: true, name: true, color: true } },
        uploader: { select: { id: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ files });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a file to upload' });
    }

    const projectId = req.body.projectId && req.body.projectId !== 'GENERAL' ? req.body.projectId : null;
    if (projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: projectId, workspaceId: req.workspaceId },
      });
      if (!proj) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'Invalid project for workspace' });
      }
    }

    const safeOriginalName = path.basename(req.file.originalname).slice(0, 200);

    const record = await prisma.uploadedFile.create({
      data: {
        workspaceId: req.workspaceId,
        projectId,
        uploaderId: req.user.id,
        originalName: safeOriginalName,
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        size: req.file.size,
      },
      include: {
        project: { select: { id: true, name: true, color: true } },
        uploader: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId,
      action: 'UPLOADED_FILE',
      entityType: 'FILE',
      entityId: record.id,
      details: `Uploaded "${record.originalName}"`,
    });

    res.status(201).json({ file: record });
  } catch (err) {
    if (req.file?.path) fs.unlink(req.file.path, () => {});
    next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const fileRecord = await prisma.uploadedFile.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!fileRecord) return res.status(404).json({ error: 'File not found' });

    const resolvedPath = path.resolve(env.uploadDir, fileRecord.storedName);
    if (!resolvedPath.startsWith(path.resolve(env.uploadDir))) {
      return res.status(403).json({ error: 'Invalid file path' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'File content not found on disk' });
    }

    res.download(resolvedPath, fileRecord.originalName);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const fileRecord = await prisma.uploadedFile.findFirst({
      where: { id: req.params.id, workspaceId: req.workspaceId },
    });
    if (!fileRecord) return res.status(404).json({ error: 'File not found' });

    const isManager = (ROLE_HIERARCHY[req.workspaceRole] || 0) >= ROLE_HIERARCHY.MANAGER;
    if (!isManager && fileRecord.uploaderId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete files you uploaded' });
    }

    await prisma.uploadedFile.delete({ where: { id: fileRecord.id } });
    const resolvedPath = path.resolve(env.uploadDir, fileRecord.storedName);
    if (resolvedPath.startsWith(path.resolve(env.uploadDir)) && fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }

    await logActivity({
      workspaceId: req.workspaceId,
      userId: req.user.id,
      projectId: fileRecord.projectId,
      action: 'DELETED_FILE',
      entityType: 'FILE',
      entityId: fileRecord.id,
      details: `Deleted "${fileRecord.originalName}"`,
    });

    res.json({ message: 'File deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;

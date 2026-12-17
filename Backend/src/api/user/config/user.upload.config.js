import multer from 'multer';
import { BadRequestError } from '../../../utils/errors/index.js';

// Store cropped avatar uploads in memory so they can be persisted as base64 in the database
const storage = multer.memoryStorage();

function imageFileFilter(_req, file, cb) {
  const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!allowed.includes(file.mimetype)) {
    return cb(new BadRequestError('Only JPEG, PNG, GIF, or WebP images are accepted.'));
  }
  cb(null, true);
}

export const uploadAvatar = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

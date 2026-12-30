import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/config.js';
import { isDbConnected } from '../config/database.js';
import User from '../models/User.js';

const GUEST_COOKIE = 'pw_guest';
const GUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

async function getOrCreateGuestUser(guestId) {
  const email = `guest.${guestId}@guest.pricewatch.local`;
  try {
    return await User.findOneAndUpdate(
      { guestId },
      {
        $setOnInsert: {
          name: 'Guest',
          email,
          passwordHash: crypto.randomBytes(24).toString('hex'),
          role: 'user',
          isActive: true,
          isGuest: true,
          guestId,
        },
      },
      { upsert: true, new: true }
    ).select('-passwordHash');
  } catch (err) {
    if (err.code === 11000) {
      return User.findOne({ guestId }).select('-passwordHash');
    }
    throw err;
  }
}

export async function authenticateOrGuest(req, res, next) {
  try {
    let token = req.cookies?.token;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (token && isDbConnected()) {
      try {
        const decoded = jwt.verify(token, config.jwtSecret);
        const user = await User.findById(decoded.id).select('-passwordHash');
        if (user && user.isActive) {
          req.user = user;
          return next();
        }
      } catch {
        // Fall through to guest workspace if token is expired or invalid
      }
    }

    const headerGuest = req.headers['x-guest-id'];
    const cookieGuest = req.cookies?.[GUEST_COOKIE];
    let guestId = GUEST_ID_REGEX.test(headerGuest || '')
      ? headerGuest
      : GUEST_ID_REGEX.test(cookieGuest || '')
        ? cookieGuest
        : crypto.randomUUID();

    if (cookieGuest !== guestId) {
      res.cookie(GUEST_COOKIE, guestId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
    }

    if (!isDbConnected()) {
      req.user = {
        _id: `guest_${guestId}`,
        name: 'Guest',
        role: 'user',
        isActive: true,
        isGuest: true,
        guestId,
      };
      return next();
    }

    const guestUser = await getOrCreateGuestUser(guestId);
    req.user = guestUser;
    next();
  } catch (err) {
    next(err);
  }
}

export async function authenticate(req, res, next) {
  try {
    // Check for token in cookie first, then Authorization header
    let token = req.cookies?.token;

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const decoded = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(decoded.id).select('-passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User account not found or inactive.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.',
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token.',
      });
    }
    next(err);
  }
}

export function requireAdmin(req, res, next) {
  if (config.isProduction && !process.env.ADMIN_SECRET) {
    return res.status(403).json({
      success: false,
      message: 'Admin access is disabled until ADMIN_SECRET is configured in environment variables.',
    });
  }

  const adminSecret = req.headers['x-admin-secret'];
  const expected = config.adminSecret || '';
  if (typeof adminSecret !== 'string' || !expected) {
    return res.status(403).json({
      success: false,
      message: 'Admin access required.',
    });
  }

  const a = Buffer.from(adminSecret);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({
      success: false,
      message: 'Admin access required.',
    });
  }

  next();
}

export function optionalAuth(req, res, next) {
  const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    User.findById(decoded.id)
      .select('-passwordHash')
      .then((user) => {
        if (user && user.isActive) req.user = user;
        next();
      })
      .catch(() => next());
  } catch {
    next();
  }
}

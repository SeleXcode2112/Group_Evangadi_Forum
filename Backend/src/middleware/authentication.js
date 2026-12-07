/**
 * Authentication middleware that verifies JSON Web Tokens on protected routes.
 *
 * Checks the Authorization header for a Bearer token, verifies its signature and expiration
 * using JWT_SECRET, and attaches the decoded user claims ({ id, firstName, lastName })
 * to req.user so downstream handlers can access the authenticated user's identity.
 *
 * After verifying the token, the user's current role and suspension status are
 * loaded from the database (not from the token) so that a role change or a
 * suspension made by an admin takes effect on the very next request.
 */

import jwt from "jsonwebtoken";
import { safeExecute } from "../../db/config.js";
import {
  ForbiddenError,
  UnauthenticatedError,
} from "../utils/errors/index.js";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required");
}

export const authenticateUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(new UnauthenticatedError("Authentication invalid"));
  }

  const token = authHeader.split(" ")[1];

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return next(new UnauthenticatedError("Authentication invalid"));
  }

  try {
    const rows = await safeExecute(
      "SELECT role, is_suspended FROM users WHERE user_id = ? LIMIT 1",
      [payload.id],
    );

    // Account was deleted after the token was issued
    if (rows.length === 0) {
      return next(new UnauthenticatedError("Authentication invalid"));
    }

    if (Number(rows[0].is_suspended) === 1) {
      return next(
        new ForbiddenError(
          "Your account has been suspended. Please contact the forum staff.",
        ),
      );
    }

    req.user = {
      id: payload.id,
      firstName: payload.firstName,
      lastName: payload.lastName,
      role: rows[0].role || "user",
    };
    next();
  } catch (error) {
    next(error);
  }
};

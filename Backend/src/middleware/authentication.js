/**
 * Authentication middleware that verifies JSON Web Tokens on protected routes.
 *
 * Checks the Authorization header for a Bearer token, verifies its signature and expiration
 * using JWT_SECRET, and attaches the decoded user claims ({ id, firstName, lastName })
 * to req.user so downstream handlers can access the authenticated user's identity.
 *
 * Future improvement: Add token revocation checks and role-based access control.
 */

import jwt from "jsonwebtoken";
import { UnauthenticatedError } from "../utils/errors/index.js";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required");
}

export const authenticateUser = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthenticatedError("Authentication invalid");
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: payload.id,
      firstName: payload.firstName,
      lastName: payload.lastName,
    };
    next();
  } catch (error) {
    throw new UnauthenticatedError("Authentication invalid");
  }
};

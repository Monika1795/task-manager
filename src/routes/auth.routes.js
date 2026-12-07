const express = require('express');
const {
  login,
  refresh,
  logout,
  getCurrentUser,
} = require('../controllers/auth.controller');
const {
  validateLoginBody,
  validateRefreshTokenBody,
} = require('../validators/auth.validator');
const authenticate = require('../middlewares/authenticate');

const router = express.Router();

/**
 * @openapi
 * /api/v1/auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Log in
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *           example:
 *             email: alice@example.com
 *             password: Password@123
 *     responses:
 *       200:
 *         description: OK
 */
router.post('/login', validateLoginBody, login);

/**
 * @openapi
 * /api/v1/auth/refresh:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Refresh tokens
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *           example:
 *             refreshToken: your-refresh-token
 *     responses:
 *       200:
 *         description: OK
 */
router.post('/refresh', validateRefreshTokenBody, refresh);

/**
 * @openapi
 * /api/v1/auth/logout:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Log out current device
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OK
 */
router.post('/logout', authenticate, logout);

/**
 * @openapi
 * /api/v1/auth/me:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Current user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OK
 */
router.get('/me', authenticate, getCurrentUser);

module.exports = router;

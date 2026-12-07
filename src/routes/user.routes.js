const express = require('express');
const {
  createUser,
  listUsers,
  getUserById,
  updateUser,
  deleteUser,
} = require('../controllers/user.controller');
const {
  validateListUsersQuery,
  validateUserIdParam,
  validateUpdateUserBody,
  validateCreateUserBody,
} = require('../validators/user.validator');
const authenticate = require('../middlewares/authenticate');
const router = express.Router();

/**
 * @openapi
 * /api/v1/users:
 *   get:
 *     tags:
 *       - Users
 *     summary: List users
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: is_active
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: OK
 */
router.get('/', authenticate, validateListUsersQuery, listUsers);

/**
 * @openapi
 * /api/v1/users:
 *   post:
 *     tags:
 *       - Users
 *     summary: Create user
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *           example:
 *             name: Carol Tester
 *             email: carol@example.com
 *             password: Secret@123
 *     responses:
 *       200:
 *         description: OK
 */
router.post('/', validateCreateUserBody, createUser);

/**
 * @openapi
 * /api/v1/users/{id}:
 *   get:
 *     tags:
 *       - Users
 *     summary: Get user by id
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: "1"
 *     responses:
 *       200:
 *         description: OK
 */
router.get('/:id', authenticate, validateUserIdParam, getUserById);

/**
 * @openapi
 * /api/v1/users/{id}:
 *   patch:
 *     tags:
 *       - Users
 *     summary: Update user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: "1"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *           example:
 *             name: Alice Updated
 *             email: alice.new@example.com
 *     responses:
 *       200:
 *         description: OK
 */
router.patch(
  '/:id',
  authenticate,
  validateUserIdParam,
  validateUpdateUserBody,
  updateUser
);

/**
 * @openapi
 * /api/v1/users/{id}:
 *   delete:
 *     tags:
 *       - Users
 *     summary: Deactivate user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: "1"
 *     responses:
 *       200:
 *         description: OK
 */
router.delete('/:id', authenticate, validateUserIdParam, deleteUser);

module.exports = router;

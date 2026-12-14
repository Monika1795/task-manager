const express = require('express');
const {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
} = require('../controllers/project.controller');
const {
  addMembers,
  listMembers,
  removeMember,
} = require('../controllers/projectMember.controller');
const {
  validateListProjectsQuery,
  validateProjectIdParam,
  validateCreateProjectBody,
  validateUpdateProjectBody,
} = require('../validators/project.validator');
const {
  validateProjectIdParam: validateMembersProjectIdParam,
  validateMemberUserIdParam,
  validateListMembersQuery,
  validateAddMembersBody,
} = require('../validators/projectMember.validator');
const authenticate = require('../middlewares/authenticate');

const router = express.Router();

/**
 * @openapi
 * /api/v1/projects:
 *   get:
 *     tags:
 *       - Projects
 *     summary: List projects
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
 *     responses:
 *       200:
 *         description: OK
 */
router.get('/', authenticate, validateListProjectsQuery, listProjects);

/**
 * @openapi
 * /api/v1/projects:
 *   post:
 *     tags:
 *       - Projects
 *     summary: Create project
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *           example:
 *             name: Demo Project
 *             description: Optional description
 *     responses:
 *       201:
 *         description: Created
 */
router.post('/', authenticate, validateCreateProjectBody, createProject);

/**
 * @openapi
 * /api/v1/projects/{projectId}/members:
 *   get:
 *     tags:
 *       - Project Members
 *     summary: List project members
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *           example: "1"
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
 *     responses:
 *       200:
 *         description: OK
 */
router.get(
  '/:projectId/members',
  authenticate,
  validateMembersProjectIdParam,
  validateListMembersQuery,
  listMembers
);

/**
 * @openapi
 * /api/v1/projects/{projectId}/members:
 *   post:
 *     tags:
 *       - Project Members
 *     summary: Bulk add project members
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: projectId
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
 *             userIds: ["2", "3"]
 *     responses:
 *       201:
 *         description: Created
 */
router.post(
  '/:projectId/members',
  authenticate,
  validateMembersProjectIdParam,
  validateAddMembersBody,
  addMembers
);

/**
 * @openapi
 * /api/v1/projects/{projectId}/members/{userId}:
 *   delete:
 *     tags:
 *       - Project Members
 *     summary: Remove project member
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *           example: "1"
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           example: "2"
 *     responses:
 *       200:
 *         description: OK
 */
router.delete(
  '/:projectId/members/:userId',
  authenticate,
  validateMembersProjectIdParam,
  validateMemberUserIdParam,
  removeMember
);

/**
 * @openapi
 * /api/v1/projects/{id}:
 *   get:
 *     tags:
 *       - Projects
 *     summary: Get project by id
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
router.get('/:id', authenticate, validateProjectIdParam, getProjectById);

/**
 * @openapi
 * /api/v1/projects/{id}:
 *   patch:
 *     tags:
 *       - Projects
 *     summary: Update project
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
 *             name: Updated name
 *             description: Updated description
 *     responses:
 *       200:
 *         description: OK
 */
router.patch(
  '/:id',
  authenticate,
  validateProjectIdParam,
  validateUpdateProjectBody,
  updateProject
);

/**
 * @openapi
 * /api/v1/projects/{id}:
 *   delete:
 *     tags:
 *       - Projects
 *     summary: Delete project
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
router.delete('/:id', authenticate, validateProjectIdParam, deleteProject);

module.exports = router;

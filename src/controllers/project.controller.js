const { pool } = require('../config/db');
const projectModel = require('../models/project.model');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

function isAdminUser(user) {
  return user && user.role === 'admin';
}

function buildOwnership(isOwner, isMember) {
  if (isOwner) {
    return 'OWNER';
  }

  if (isMember) {
    return 'MEMBER';
  }

  return null;
}

function buildPermissions({ isAdmin, isOwner }) {
  const canManage = isAdmin || isOwner;

  return {
    canView: true,
    canUpdate: canManage,
    canDelete: canManage,
  };
}

function toPublicProject(row, { isAdmin, isOwner, isMember }) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    owner_id: row.owner_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ownership: buildOwnership(isOwner, isMember),
    permissions: buildPermissions({ isAdmin, isOwner }),
  };
}

function canViewProject({ isAdmin, isOwner, isMember }) {
  return isAdmin || isOwner || isMember;
}

function canManageProject({ isAdmin, isOwner }) {
  return isAdmin || isOwner;
}

async function createProject(req, res, next) {
  const client = await pool.connect();

  try {
    const { name, description } = req.validated.fields;
    const ownerId = req.user.id;

    await client.query('BEGIN');

    const project = await projectModel.create(
      { name, description, ownerId },
      client
    );

    // App rule: owner is also a member
    await projectModel.addMember(project.id, ownerId, client);

    await client.query('COMMIT');

    res.location(`/api/v1/projects/${project.id}`);

    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Project created successfully',
      data: {
        project: toPublicProject(project, {
          isAdmin: isAdminUser(req.user),
          isOwner: true,
          isMember: true,
        }),
      },
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return next(
      new AppError('Failed to create project', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  } finally {
    client.release();
  }
}

async function listProjects(req, res, next) {
  try {
    const { page, limit, search } = req.validated;
    const isAdmin = isAdminUser(req.user);

    const { projects, total } = await projectModel.findAllAccessible({
      userId: req.user.id,
      isAdmin,
      page,
      limit,
      search,
    });

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Projects fetched successfully',
      data: {
        projects: projects.map((row) =>
          toPublicProject(row, {
            isAdmin,
            isOwner: row.is_owner === true,
            isMember: row.is_member === true,
          })
        ),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 0,
        },
      },
    });
  } catch (error) {
    return next(
      new AppError('Failed to fetch projects', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function getProjectById(req, res, next) {
  try {
    const { id } = req.validated;
    const isAdmin = isAdminUser(req.user);

    const project = await projectModel.findById(id);

    if (!project) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    const access = await projectModel.findAccessFlags(id, req.user.id);
    const flags = {
      isAdmin,
      isOwner: access.isOwner,
      isMember: access.isMember,
    };

    if (!canViewProject(flags)) {
      // Hide existence from unrelated users
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Project fetched successfully',
      data: {
        project: toPublicProject(project, flags),
      },
    });
  } catch (error) {
    return next(
      new AppError('Failed to fetch project', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function updateProject(req, res, next) {
  try {
    const { id, fields } = req.validated;
    const isAdmin = isAdminUser(req.user);

    const existing = await projectModel.findById(id);

    if (!existing) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    const access = await projectModel.findAccessFlags(id, req.user.id);

    if (!canViewProject({ isAdmin, ...access })) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    if (!canManageProject({ isAdmin, isOwner: access.isOwner })) {
      return next(
        new AppError(
          'You do not have permission to update this project',
          HTTP_STATUS.FORBIDDEN
        )
      );
    }

    const project = await projectModel.updateById(id, fields);

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Project updated successfully',
      data: {
        project: toPublicProject(project, {
          isAdmin,
          isOwner: access.isOwner,
          isMember: access.isMember || access.isOwner,
        }),
      },
    });
  } catch (error) {
    return next(
      new AppError('Failed to update project', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function deleteProject(req, res, next) {
  try {
    const { id } = req.validated;
    const isAdmin = isAdminUser(req.user);

    const existing = await projectModel.findById(id);

    if (!existing) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    const access = await projectModel.findAccessFlags(id, req.user.id);

    if (!canViewProject({ isAdmin, ...access })) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    if (!canManageProject({ isAdmin, isOwner: access.isOwner })) {
      return next(
        new AppError(
          'You do not have permission to delete this project',
          HTTP_STATUS.FORBIDDEN
        )
      );
    }

    await projectModel.deleteById(id);

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Project deleted successfully',
      data: null,
    });
  } catch (error) {
    return next(
      new AppError('Failed to delete project', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

module.exports = {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
};

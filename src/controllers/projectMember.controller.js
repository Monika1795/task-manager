const { pool } = require('../config/db');
const projectModel = require('../models/project.model');
const projectMemberModel = require('../models/projectMember.model');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

const PG_UNIQUE_VIOLATION = '23505';

function isAdminUser(user) {
  return user && user.role === 'admin';
}

function canViewProject({ isAdmin, isOwner, isMember }) {
  return isAdmin || isOwner || isMember;
}

function canManageProject({ isAdmin, isOwner }) {
  return isAdmin || isOwner;
}

function mapMemberRow(row) {
  return {
    id: String(row.id),
    project_id: String(row.project_id),
    user_id: String(row.user_id),
    joined_at: row.joined_at,
    is_owner: row.is_owner === true,
    user: {
      id: String(row.user_id),
      name: row.name,
      email: row.email,
      role: row.role,
      is_active: row.is_active,
      created_at: row.user_created_at,
      updated_at: row.user_updated_at,
    },
  };
}

async function loadProjectAccess(projectId, user) {
  const project = await projectModel.findById(projectId);

  if (!project) {
    return { error: new AppError('Project not found', HTTP_STATUS.NOT_FOUND) };
  }

  const access = await projectModel.findAccessFlags(projectId, user.id);

  if (!access) {
    return { error: new AppError('Project not found', HTTP_STATUS.NOT_FOUND) };
  }

  const flags = {
    isAdmin: isAdminUser(user),
    isOwner: access.isOwner,
    isMember: access.isMember,
  };

  return { project, flags };
}

async function addMembers(req, res, next) {
  const client = await pool.connect();

  try {
    const { projectId, userIds } = req.validated;
    const accessResult = await loadProjectAccess(projectId, req.user);

    if (accessResult.error) {
      return next(accessResult.error);
    }

    const { project, flags } = accessResult;

    if (!canViewProject(flags)) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    if (!canManageProject(flags)) {
      return next(
        new AppError(
          'You do not have permission to add members to this project',
          HTTP_STATUS.FORBIDDEN
        )
      );
    }

    await client.query('BEGIN');

    const activeUsers = await projectMemberModel.findActiveUsersByIds(
      userIds,
      client
    );
    const activeIds = new Set(activeUsers.map((u) => String(u.id)));
    const missingOrInactive = userIds.filter((id) => !activeIds.has(id));

    if (missingOrInactive.length > 0) {
      await client.query('ROLLBACK');
      return next(
        new AppError(
          `Cannot add members: missing or inactive user id(s): ${missingOrInactive.join(', ')}`,
          HTTP_STATUS.BAD_REQUEST
        )
      );
    }

    const existingIds = await projectMemberModel.findExistingMemberUserIds(
      projectId,
      userIds,
      client
    );

    if (existingIds.length > 0) {
      await client.query('ROLLBACK');
      return next(
        new AppError(
          `Cannot add members: already a member: ${existingIds.join(', ')}`,
          HTTP_STATUS.BAD_REQUEST
        )
      );
    }

    await projectMemberModel.insertMany(projectId, userIds, client);

    const rows = await projectMemberModel.findByProjectAndUserIds(
      projectId,
      userIds,
      project.owner_id,
      client
    );

    await client.query('COMMIT');

    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Members added successfully',
      data: {
        members: rows.map(mapMemberRow),
      },
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});

    if (error.code === PG_UNIQUE_VIOLATION) {
      return next(
        new AppError(
          'Cannot add members: one or more users are already members',
          HTTP_STATUS.BAD_REQUEST,
          { cause: error }
        )
      );
    }

    return next(
      new AppError('Failed to add members', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  } finally {
    client.release();
  }
}

async function listMembers(req, res, next) {
  try {
    const { projectId, page, limit, search } = req.validated;
    const accessResult = await loadProjectAccess(projectId, req.user);

    if (accessResult.error) {
      return next(accessResult.error);
    }

    const { project, flags } = accessResult;

    if (!canViewProject(flags)) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    const { rows, total } = await projectMemberModel.findPageByProject({
      projectId,
      ownerId: project.owner_id,
      page,
      limit,
      search,
    });

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Members fetched successfully',
      data: {
        members: rows.map(mapMemberRow),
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
      new AppError('Failed to fetch members', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function removeMember(req, res, next) {
  try {
    const { projectId, userId } = req.validated;
    const accessResult = await loadProjectAccess(projectId, req.user);

    if (accessResult.error) {
      return next(accessResult.error);
    }

    const { project, flags } = accessResult;

    if (!canViewProject(flags)) {
      return next(new AppError('Project not found', HTTP_STATUS.NOT_FOUND));
    }

    if (!canManageProject(flags)) {
      return next(
        new AppError(
          'You do not have permission to remove members from this project',
          HTTP_STATUS.FORBIDDEN
        )
      );
    }

    if (String(userId) === String(project.owner_id)) {
      return next(
        new AppError(
          'Project owner cannot be removed',
          HTTP_STATUS.BAD_REQUEST
        )
      );
    }

    const deleted = await projectMemberModel.deleteOne(projectId, userId);

    if (!deleted) {
      return next(new AppError('Member not found', HTTP_STATUS.NOT_FOUND));
    }

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Member removed successfully',
      data: null,
    });
  } catch (error) {
    return next(
      new AppError('Failed to remove member', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

module.exports = {
  addMembers,
  listMembers,
  removeMember,
};

'use strict';

/**
 * Admin: ishchilarga dostup berish / olish.
 */

const config = require('../config/default');
const User = require('../models/User');
const v = require('../utils/validate');
const { notFound, badRequest } = require('../utils/http');
const { notifyUser } = require('../services/notifier');
const { t } = require('../i18n');

const ROLE_MSG = { staff: 'role_granted_staff', admin: 'role_granted_admin', client: 'role_revoked' };

async function list(req, res) {
  const role = v.oneOf(req.query.role, 'role', ['client', 'staff', 'admin'], { optional: true });
  const search = v.str(req.query.q, 'q', { optional: true, max: 100 });
  res.json({ users: await User.list({ role, search, limit: 200 }) });
}

/** PATCH /api/users/:id/role { role } */
async function setRole(req, res) {
  const id = v.id(req.params.id);
  const role = v.oneOf(req.body.role, 'role', ['client', 'staff', 'admin']);
  const target = await User.findById(id);
  if (!target) throw notFound('user_not_found');
  if (target.id === req.user.id) throw badRequest('cannot_change_own_role');
  if (config.telegram.adminIds.includes(String(target.telegram_id)) && role !== 'admin') {
    throw badRequest('owner_role_locked');
  }
  const user = await User.setRole(id, role);
  notifyUser(user.telegram_id, t(user.lang || config.defaultLang, ROLE_MSG[role]));
  res.json({ user });
}

/** PATCH /api/users/:id/active { is_active } — bloklash */
async function setActive(req, res) {
  const id = v.id(req.params.id);
  if (id === req.user.id) throw badRequest('cannot_block_self');
  const user = await User.setActive(id, v.bool(req.body.is_active, true));
  if (!user) throw notFound('user_not_found');
  res.json({ user });
}

module.exports = { list, setRole, setActive };

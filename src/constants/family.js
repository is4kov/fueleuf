/** Member roles, as stored in `family_members.role`. */
export const MEMBER_ROLES = Object.freeze({
  ADMIN: 'admin',
  MEMBER: 'member',
});

/** Status of an invite link, as returned by `get_invite()`. */
export const INVITE_STATUS = Object.freeze({
  VALID: 'valid',
  USED: 'used',
  REVOKED: 'revoked',
  EXPIRED: 'expired',
});

/** Admin actions on a member in the family list; each is also the key prefix of its texts (`family`). */
export const MEMBER_ACTIONS = Object.freeze({ HAND_OVER: 'handOver', DEACTIVATE: 'deactivate' });

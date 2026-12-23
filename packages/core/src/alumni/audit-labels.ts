import type { AuditAction } from '../models/AuditLog';

/** What the alumni office's log covers, and how each reads. The rest of the college's log is its admins' business, and theirs shows these too. */
export const OFFICE_ACTION_LABELS = {
  'records.imported': 'Imported a list',
  'records.import_undone': 'Undid an import',
  'record.added': 'Added a record',
  'record.updated': 'Changed a record',
  'record.deleted': 'Deleted a record',
  'record.link_copied': 'Copied a join link',
  'alumni.joined': 'Joined',
  'alumni.vouched': 'Vouched for a batchmate',
  'request.approved': 'Approved a request',
  'request.declined': 'Declined a request',
  'email.sent': 'Sent an email',
  'email.stopped': 'Stopped an email',
  'office.settings': 'Changed settings',
  'chapter.created': 'Opened a chapter',
  'chapter.archived': 'Closed a chapter',
  'post.kept': 'Kept a reported post',
  'content.hidden': 'Hid a post',
} as const satisfies Partial<Record<AuditAction, string>>;
export const OFFICE_ACTIONS = Object.keys(OFFICE_ACTION_LABELS) as AuditAction[];

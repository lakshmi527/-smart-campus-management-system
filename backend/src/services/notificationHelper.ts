import type { PoolClient } from 'pg';
import { query } from '../config/database.js';

export type NotificationType =
  | 'TIMETABLE'
  | 'ELECTIVE'
  | 'EVENT'
  | 'CLUB'
  | 'ANNOUNCEMENT'
  | 'SYSTEM';

export async function createNotification(
  params: {
    userId: string;
    title: string;
    message: string;
    type: NotificationType;
    relatedUrl?: string;
  },
  client?: PoolClient,
): Promise<void> {
  const sql = `
    INSERT INTO notifications (user_id, title, message, notification_type, related_url)
    VALUES ($1, $2, $3, $4, $5)
  `;
  const values = [
    params.userId,
    params.title,
    params.message,
    params.type,
    params.relatedUrl ?? null,
  ];
  if (client) {
    await client.query(sql, values);
  } else {
    await query(sql, values);
  }
}

export async function notifyUsers(
  userIds: string[],
  params: {
    title: string;
    message: string;
    type: NotificationType;
    relatedUrl?: string;
  },
  client?: PoolClient,
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const sql = `
    INSERT INTO notifications (user_id, title, message, notification_type, related_url)
    SELECT uid, $2, $3, $4, $5
    FROM UNNEST($1::uuid[]) AS uid
  `;
  const values = [uniqueIds, params.title, params.message, params.type, params.relatedUrl ?? null];
  if (client) {
    await client.query(sql, values);
  } else {
    await query(sql, values);
  }
}

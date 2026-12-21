/**
 * Who may change what. One rule, used by the server actions and by the screens.
 *
 * You can edit anything you created, and anything that's yours to do or own.
 * You can't edit things other people created for themselves or for someone else.
 * Admins run the workspace (members, security, backups) but get no extra edit rights on work.
 *
 *   task          its creator and its assignee
 *   objective     its creator and its owner
 *   key result    its creator, its owner, and whoever can edit its objective
 *
 * Anyone can still comment, ask for an update, or create a task for someone else.
 */
type Me = { id: string };
type Obj = { ownerId: string; creatorId?: string | null };

export const canEditTask = (me: Me, t: { assigneeId: string | null; creatorId: string }) => t.creatorId === me.id || t.assigneeId === me.id;
export const canEditObjective = (me: Me, o: Obj) => o.ownerId === me.id || o.creatorId === me.id;
export const canEditKr = (me: Me, kr: { ownerId: string; creatorId?: string | null }, o?: Obj) =>
  kr.ownerId === me.id || kr.creatorId === me.id || (!!o && canEditObjective(me, o));

/** The people who can change a task, for the "only they can change it" note. */
export const taskEditors = (t: { assigneeId: string | null; creatorId: string }) => [...new Set([t.creatorId, t.assigneeId].filter(Boolean) as string[])];

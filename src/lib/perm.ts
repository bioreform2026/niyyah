/**
 * Who may change what. One rule, used by the server actions and by the screens.
 *
 * Everything has one owner, and only the owner changes it. Admins are no exception:
 * they run the workspace (members, security, backups) but don't edit other people's work.
 *
 *   task          its assignee; a task with no assignee belongs to whoever created it
 *   objective     its owner
 *   key result    its owner (check-ins too)
 *
 * Anyone can still comment on, ask for an update on, or create a task for someone else.
 */
type Me = { id: string };

export const taskOwner = (t: { assigneeId: string | null; creatorId: string }) => t.assigneeId ?? t.creatorId;
export const canEditTask = (me: Me, t: { assigneeId: string | null; creatorId: string }) => taskOwner(t) === me.id;
export const canEditObjective = (me: Me, o: { ownerId: string }) => o.ownerId === me.id;
export const canEditKr = (me: Me, kr: { ownerId: string }) => kr.ownerId === me.id;

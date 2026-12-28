import { formatDistanceToNow } from "date-fns";
import Avatar from "./Avatar";
import Difficulty from "./Difficulty";

function SessionRow({ session, userId, action }) {
  const names = [session.host, session.participant]
    .filter(Boolean)
    .sort((a, b) => (b._id === userId) - (a._id === userId))
    .map((person) => (person._id === userId ? "You" : person.name))
    .join(" and ");

  return (
    <li className="flex items-center gap-3 py-3 sm:gap-4">
      <div className="flex -space-x-2">
        <Avatar person={session.host} className="size-9 ring-2 ring-base-100" />
        {session.participant ? (
          <Avatar person={session.participant} className="size-9 ring-2 ring-base-100" />
        ) : (
          <span className="size-9 rounded-full border border-dashed border-base-content/40 bg-base-100" title="Free seat" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3">
          <h3 className="font-semibold">{session.problem}</h3>
          <Difficulty level={session.difficulty} />
        </div>
        <p className="text-sm text-base-content/70">
          {names || "Anonymous"}, {formatDistanceToNow(new Date(session.createdAt), { addSuffix: true })}
        </p>
      </div>
      {action?.(session)}
    </li>
  );
}

/** `query` loads { sessions, total }. `action` makes the end of a row. */
function SessionList({ title, query, emptyText, userId, action }) {
  const { data, isPending, isError, refetch } = query;
  const sessions = data?.sessions ?? [];
  const total = data?.total ?? sessions.length;

  return (
    <section className="mt-10">
      <h2 className="border-b border-base-300 pb-3 text-lg font-semibold">
        {title} {total > 0 && <span className="font-normal text-base-content/70">{total}</span>}
      </h2>
      {isPending && <div className="mt-3 skeleton h-28" />}
      {isError && (
        <p className="py-8 text-base-content/70">
          The sessions could not be loaded.{" "}
          <button onClick={() => refetch()} className="link">
            Try again
          </button>
        </p>
      )}
      {data && sessions.length === 0 && <p className="py-8 text-base-content/70">{emptyText}</p>}
      <ul className="divide-y divide-base-300">
        {sessions.map((session) => (
          <SessionRow key={session._id} session={session} userId={userId} action={action} />
        ))}
      </ul>
      {total > sessions.length && <p className="pt-3 text-sm text-base-content/70">Only the last {sessions.length} are shown.</p>}
    </section>
  );
}

export default SessionList;

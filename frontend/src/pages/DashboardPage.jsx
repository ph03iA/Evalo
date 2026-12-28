import { useRef } from "react";
import { Link } from "react-router";
import { Plus } from "lucide-react";
import Navbar from "../components/Navbar";
import NewSessionDialog from "../components/NewSessionDialog";
import SessionList from "../components/SessionList";
import { useActiveSessions, useMyRecentSessions } from "../hooks/useSessions";
import { useTitle } from "../hooks/useTitle";
import { useUser } from "../hooks/useUser";

function DashboardPage() {
  const { user } = useUser();
  const newSessionDialog = useRef(null);
  useTitle("Dashboard");

  const joinLink = (session) => {
    const isMine = [session.host?._id, session.participant?._id].includes(user._id);
    if (session.participant && !isMine) return <span className="px-3 text-sm text-base-content/70">Full</span>;
    return (
      <Link to={`/session/${session._id}`} className={`btn btn-sm text-sm ${isMine ? "btn-primary" : ""}`}>
        {isMine ? "Rejoin" : "Join"}
      </Link>
    );
  };

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight">Hello, {user.name.split(" ")[0]}</h1>
          <button onClick={() => newSessionDialog.current.showModal()} className="btn btn-primary">
            <Plus className="size-4" />
            New session
          </button>
        </div>
        <SessionList
          title="Open sessions"
          query={useActiveSessions()}
          emptyText="Nobody is in a session right now. Start one and send the link to your candidate."
          userId={user._id}
          action={joinLink}
        />
        <SessionList
          title="Finished sessions"
          query={useMyRecentSessions()}
          emptyText="Your sessions show up here when you have ended them."
          userId={user._id}
        />
      </main>
      <NewSessionDialog ref={newSessionDialog} />
    </>
  );
}

export default DashboardPage;

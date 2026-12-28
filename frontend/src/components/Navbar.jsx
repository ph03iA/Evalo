import { Link, NavLink } from "react-router";
import { LogOut } from "lucide-react";
import toast from "react-hot-toast";
import { authApi, signInUrl } from "../api/auth";
import { useUser } from "../hooks/useUser";
import Avatar from "./Avatar";

const LINKS = [
  ["/dashboard", "Dashboard"],
  ["/problems", "Problems"],
];

const handleSignOut = async () => {
  try {
    await authApi.signOut();
    window.location.assign("/"); // a full reload also ends a running call and forgets this person's data
  } catch {
    toast.error("Could not sign out. Please try again.");
  }
};

function UserLinks({ user }) {
  return (
    <>
      <nav className="flex gap-1">
        {LINKS.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            className="btn btn-ghost btn-sm px-2 text-sm font-medium text-base-content/70 aria-[current=page]:text-base-content sm:px-3"
          >
            {label}
          </NavLink>
        ))}
      </nav>

      <button
        popoverTarget="account"
        aria-label="Your account"
        className="btn btn-circle btn-ghost btn-sm ml-auto"
        style={{ anchorName: "--account" }}
      >
        <Avatar person={user} />
      </button>
      <div
        id="account"
        popover="auto"
        className="dropdown dropdown-end mt-1 w-64 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg"
        style={{ positionAnchor: "--account" }}
      >
        <p className="truncate px-3 pt-2 font-semibold">{user.name}</p>
        <p className="truncate px-3 pb-2 text-sm text-base-content/70">{user.email}</p>
        <button onClick={handleSignOut} className="btn btn-ghost btn-sm w-full justify-start text-sm font-medium">
          <LogOut className="size-4" />
          Sign out
        </button>
      </div>
    </>
  );
}

/** The bar on top of every page. `children` take the place of the usual links. */
function Navbar({ children }) {
  const { user } = useUser();

  return (
    <header className="sticky top-0 z-40 flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-base-300 bg-base-100 px-4 py-2 sm:gap-x-6">
      <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
        {/* the sign of public/logo.svg, in the colors of the page */}
        <svg aria-hidden="true" viewBox="7 7 18 18" strokeWidth="3" strokeLinecap="round" className="size-6 stroke-current">
          <path d="M9 8.5v15" className="stroke-accent" />
          <path d="M14.5 8.5h9m-9 15h9" />
          <path d="M14.5 16h5.5" className="stroke-secondary" />
        </svg>
        <span className="max-[22rem]:sr-only">Evalo</span>
      </Link>
      {children ??
        (user ? (
          <UserLinks user={user} />
        ) : (
          <a href={signInUrl()} className="btn btn-sm ml-auto text-sm">
            Sign in
          </a>
        ))}
    </header>
  );
}

export default Navbar;

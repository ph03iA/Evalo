import { Link, useLocation } from "react-router";
import { LogOut, Terminal } from "lucide-react";
import toast from "react-hot-toast";
import { authApi } from "../api/auth";
import { useUser } from "../hooks/useUser";

function Navbar() {
  const location = useLocation();
  const { user } = useUser();
  const isActive = (path) => location.pathname === path;

  const handleSignOut = async () => {
    try {
      await authApi.signOut();
      window.location.assign("/"); // a full reload also ends a running call and forgets this person's data
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  };

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-white/[0.06] bg-[#030303]/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex h-16 items-center justify-between">
          
          {/* LOGO */}
          <Link
            to="/"
            className="group flex items-center gap-3 hover:opacity-80 transition-opacity"
          >
             <div className="relative">
              <div className="absolute inset-0 bg-emerald-500 blur-lg opacity-0 group-hover:opacity-40 transition-opacity duration-500"></div>
              <div className="relative w-8 h-8 bg-zinc-900 border border-white/10 rounded-lg flex items-center justify-center group-hover:border-emerald-500/50 transition-colors">
                  <Terminal className="w-4 h-4 text-emerald-500" />
              </div>
            </div>
            <span className="font-bold text-sm text-zinc-100 tracking-wider">
              EVALO
            </span>
          </Link>

          {/* NAVIGATION ITEMS */}
          <div className="flex items-center gap-6">
            
            <Link
              to="/problems"
              className={`text-xs font-medium uppercase tracking-widest transition-colors duration-300
                ${
                  isActive("/problems")
                    ? "text-white"
                    : "text-zinc-500 hover:text-white"
                }
              `}
            >
              Problems
            </Link>

            <Link
              to="/dashboard"
              className={`text-xs font-medium uppercase tracking-widest transition-colors duration-300
                ${
                  isActive("/dashboard")
                    ? "text-white"
                    : "text-zinc-500 hover:text-white"
                }
              `}
            >
              Dashboard
            </Link>

            <div className="hidden sm:block h-4 w-px bg-white/10" />

            {user?.profilePicture && (
              <img
                src={user.profilePicture}
                alt=""
                title={user.email}
                referrerPolicy="no-referrer" // Google refuses its pictures to some pages that send one
                onError={(event) => (event.currentTarget.hidden = true)}
                className="hidden sm:block w-7 h-7 rounded-full"
              />
            )}
            <button
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 -m-2 text-zinc-500 hover:text-white transition-colors duration-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;

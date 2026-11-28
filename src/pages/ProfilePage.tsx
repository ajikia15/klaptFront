import { useAuth } from "../context/AuthContext";
import { Link, useNavigate } from "@tanstack/react-router";
import { Heart, LayoutList, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

// Google account: name + email, favorites, sign out. Admins also get their listings page.
export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null; // _authed guarantees a user

  const handleLogout = async () => {
    await logout();
    navigate({ to: "/" });
  };

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10 text-neutral-200">
      <div className="rounded-2xl border border-neutral-700/50 bg-neutral-800 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-700/40 to-secondary-600/30 text-2xl font-bold text-white">
            {user.username.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-white">{user.username}</h1>
            <p className="truncate text-sm text-neutral-400">{user.email}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link to="/favorites">
              <Heart size={18} /> Favorites
            </Link>
          </Button>
          {user.admin && (
            <Button asChild variant="outline">
              <Link to="/admin/listings">
                <LayoutList size={18} /> Manage listings
              </Link>
            </Button>
          )}
          <Button onClick={handleLogout} variant="ghost" className="text-red-400 hover:text-red-300">
            <LogOut size={18} /> Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

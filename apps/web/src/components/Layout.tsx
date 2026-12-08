import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { CalendarDays, ChartColumn, Compass, Layers, LogOut, Moon, UserRound } from "lucide-react";
import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSwitchItem,
  DropdownMenuTrigger,
  cn,
} from "@compasso/ui";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { ScrollToTop } from "./ScrollToTop";

const links = [
  { to: "/", label: "Compasso", icon: Compass, end: true },
  { to: "/habitos", label: "Hábitos", icon: Layers },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/analytics", label: "Analytics", icon: ChartColumn },
  { to: "/perfil", label: "Perfil", icon: UserRound },
];

// Ao recarregar, o navegador não devolve a rolagem antiga: toda tela abre no topo.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { pathname } = useLocation();
  // Trocar de aba abre a nova tela no topo, e não na altura em que a anterior estava.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2">
            <img src="/icon.svg" alt="" className="size-7" />
            <span className="font-serif text-xl">Compasso</span>
          </NavLink>
          <nav aria-label="Principal" className="hidden gap-1 md:flex">
            {links.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn("rounded-lg px-3 py-2 text-sm transition-colors duration-200 hover:bg-muted", isActive && "bg-muted font-medium")
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          {user && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                aria-label="Menu do usuário"
                className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring cursor-pointer"
              >
                <Avatar name={user.name} src={user.avatarUrl} className="size-8" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-52">
                <DropdownMenuItem asChild>
                  <Link to="/perfil">
                    <UserRound aria-hidden /> Perfil
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSwitchItem
                  checked={theme === "dark"}
                  onCheckedChange={(dark) => setTheme(dark ? "dark" : "light")}
                >
                  <Moon aria-hidden /> Modo escuro
                </DropdownMenuSwitchItem>
                <DropdownMenuItem onSelect={() => void logout()}>
                  <LogOut aria-hidden /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>

      <ScrollToTop />

      {/* Navegação inferior no celular */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn("flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground", isActive && "font-medium text-foreground")
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

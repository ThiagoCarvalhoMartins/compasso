import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@compasso/ui";
import { Layout } from "./components/Layout";
import { queryClient } from "./lib/api";
import { AuthProvider, hasSessionHint, useAuth } from "./lib/auth";
import { AgendaPage } from "./pages/Agenda";
import { AnalyticsPage } from "./pages/Analytics";
import { AtomicPage } from "./pages/Atomic";
import {
  ForgotPasswordPage,
  LoginPage,
  PrivacyPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from "./pages/Auth";
import { CompassPage } from "./pages/Compass";
import { LandingPage } from "./pages/Landing";
import { ProfilePage } from "./pages/Profile";
import { ReadingsPage } from "./pages/Readings";
import { TvPage } from "./pages/Tv";
import "./index.css";

function Protected({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === "loading") return <p className="p-6 text-muted-foreground">Carregando…</p>;
  return status === "authenticated" ? children : <Navigate to="/entrar" replace />;
}

/**
 * Área logada. Na raiz, quem não entrou vê a landing (SEO) em vez de ir para o login; enquanto a sessão é conferida,
 * a landing continua na tela, a não ser que o navegador já tenha tido uma sessão (aí o Compasso deve abrir em seguida).
 */
function AppArea() {
  const { status } = useAuth();
  const { pathname } = useLocation();
  const atRoot = pathname === "/";
  if (atRoot && (status === "anonymous" || (status === "loading" && !hasSessionHint()))) return <LandingPage />;
  return (
    <Protected>
      <Layout />
    </Protected>
  );
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === "loading") return null;
  return status === "authenticated" ? <Navigate to="/" replace /> : children;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/entrar" element={<PublicOnly><LoginPage /></PublicOnly>} />
            <Route path="/cadastro" element={<PublicOnly><RegisterPage /></PublicOnly>} />
            <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
            <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
            <Route path="/confirmar-email" element={<VerifyEmailPage />} />
            <Route path="/privacidade" element={<PrivacyPage />} />
            <Route path="/leituras" element={<ReadingsPage />} />
            {/* Painel para TV: tela cheia, sem o menu do app. */}
            <Route path="/tv" element={<Protected><TvPage /></Protected>} />
            <Route element={<AppArea />}>
              <Route index element={<CompassPage />} />
              <Route path="habitos" element={<AtomicPage />} />
              <Route path="atomic" element={<Navigate to="/habitos" replace />} />
              <Route path="agenda" element={<AgendaPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="qp" element={<Navigate to="/analytics" replace />} />
              <Route path="perfil" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);

// RNF02: PWA instalável
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}

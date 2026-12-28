import { Outlet, Route, Routes } from "react-router";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth, RequireOnboarding } from "./auth/RequireAuth";
import { Header } from "./components/Header";
import { t } from "./i18n";
import { HomePage } from "./pages/HomePage";
import { PrivacyPage, TermsPage } from "./pages/LegalPages";
import { LoginPage } from "./pages/LoginPage";
import { NotInvitedPage } from "./pages/NotInvitedPage";
import { WelcomePage } from "./pages/WelcomePage";

// 知らないパスで出す文言（詳細設計 auth.md §4.6・§4.7）。画面の ID はない
function NotFound() {
  return <h1>{t("notFound")}</h1>;
}

// ログインが必要な画面の共通の枠。門番（RequireAuth）を通ったあとにだけ、ヘッダーと中身を出す
function MemberLayout() {
  return (
    <RequireAuth>
      <Header />
      <main>
        <Outlet />
      </main>
    </RequireAuth>
  );
}

// ルーティング（詳細設計 auth.md §4.6）。BrowserRouter（main.tsx）の内側で描く
export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/not-invited" element={<NotInvitedPage />} />
        {/* SCR-12・13 は公開のページ（門番の外。§4.6） */}
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route element={<MemberLayout />}>
          <Route
            index
            element={
              <RequireOnboarding>
                <HomePage />
              </RequireOnboarding>
            }
          />
          {/* SCR-03。同意前の人が来る画面なので RequireOnboarding は付けない（同意済みなら / に移す） */}
          <Route path="/welcome" element={<WelcomePage />} />
          {/* 知らないパスも、同意前なら /welcome に移す（基本設計 SCR-03「済むまでほかの画面に進めない」。§4.6 のルートの表） */}
          <Route
            path="*"
            element={
              <RequireOnboarding>
                <NotFound />
              </RequireOnboarding>
            }
          />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

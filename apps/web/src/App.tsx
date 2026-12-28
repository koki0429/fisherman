import { lazy, Suspense } from "react";
import { Outlet, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAdmin, RequireAuth, RequireOnboarding } from "./auth/RequireAuth";
import { Header } from "./components/Header";
import { t } from "./i18n";
import { AdminReportsPage } from "./pages/AdminReportsPage";
import { CatchNewPage } from "./pages/CatchNewPage";
import { PrivacyPage, TermsPage } from "./pages/LegalPages";
import { LoginPage } from "./pages/LoginPage";
import { NotInvitedPage } from "./pages/NotInvitedPage";
import { SpotDetailPage } from "./pages/SpotDetailPage";
import { SpotEditPage } from "./pages/SpotEditPage";
import { SpotNewPage } from "./pages/SpotNewPage";
import { TimelinePage } from "./pages/TimelinePage";
import { WelcomePage } from "./pages/WelcomePage";

// SCR-05 地図は、開いたときに初めて読み込む（maplibre-gl を最初の画面のファイルに入れない。NFR-001・features.md §4.7.1）
const MapPage = lazy(() => import("./pages/MapPage"));

// 知らないパスで出す文言（詳細設計 auth.md §4.6・§4.7）。画面の ID はない
function NotFound() {
  return <h1>{t("notFound")}</h1>;
}

// SCR-06 は ?spotId= が変わったら作り直す（ヘッダーの「釣果を投稿」で ?spotId= のない /catches/new に
// 移ったとき、前に選んだ釣り場や入力が残らないように。features.md §4.7.1）
function CatchNewRoute() {
  const { search } = useLocation();
  return <CatchNewPage key={search} />;
}

// SCR-08 も ?lat=&lng= が変わったら作り直す（位置の初めの値は、開いたときの ?lat=&lng= から作るため）
function SpotNewRoute() {
  const { search } = useLocation();
  return <SpotNewPage key={search} />;
}

// 地図の画面を読み込んでいる間は「読み込み中…」を出す
function MapRoute() {
  return (
    <Suspense fallback={<p role="status">{t("loading")}</p>}>
      <MapPage />
    </Suspense>
  );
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

// ルーティング（詳細設計 auth.md §4.6、features.md §4.7.1）。BrowserRouter（main.tsx）の内側で描く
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
          {/* SCR-03。同意前の人が来る画面なので RequireOnboarding の枠の外に置く（同意済みなら / に移す） */}
          <Route path="/welcome" element={<WelcomePage />} />
          {/* 同意済みの人だけの画面の枠（features.md §4.7.1）。同意前は /welcome に移す。
              知らないパス（*）もこの下に置く（同意前なら /welcome。基本設計 SCR-03「済むまでほかの画面に進めない」） */}
          <Route
            element={
              <RequireOnboarding>
                <Outlet />
              </RequireOnboarding>
            }
          >
            {/* SCR-04 タイムライン（FR-001: ログインして同意したあとに出る） */}
            <Route index element={<TimelinePage />} />
            {/* SCR-06 釣果の投稿（?spotId= で釣り場を選んだ状態） */}
            <Route path="/catches/new" element={<CatchNewRoute />} />
            {/* SCR-05 地図（lazy。F7） */}
            <Route path="/map" element={<MapRoute />} />
            {/* SCR-08 釣り場の登録（?lat=&lng=）・SCR-07 釣り場の詳細・SCR-09 釣り場の情報の編集（F8） */}
            <Route path="/spots/new" element={<SpotNewRoute />} />
            <Route path="/spots/:id" element={<SpotDetailPage />} />
            <Route path="/spots/:id/edit" element={<SpotEditPage />} />
            {/* SCR-14 通報の一覧（F9）。運営者だけ。運営者でなければ知らないパスと同じ文言（RequireAdmin） */}
            <Route
              path="/admin/reports"
              element={
                <RequireAdmin>
                  <AdminReportsPage />
                </RequireAdmin>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
